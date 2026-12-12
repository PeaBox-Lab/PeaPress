const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const plugins = require('../lib/plugins');
const { build } = require('../lib/builder');
const { tempDir, writeFile, read, cleanup } = require('./helpers');

test('registers plugins once and chains hooks in order', async () => {
  plugins.resetPlugins();
  plugins.registerPlugin({ name: 'one', hooks: { 'build:before': (data) => ({ ...data, order: [...(data.order || []), 'one'] }) } });
  plugins.registerPlugin({ name: 'one', hooks: { 'build:before': () => { throw new Error('duplicate should not run'); } } });
  plugins.registerPlugin({ name: 'two', hooks: { 'build:before': (data) => ({ ...data, order: [...data.order, 'two'] }) } });

  const out = await plugins.runHook('build:before', { order: [] });
  assert.deepEqual(out.order, ['one', 'two']);
  plugins.resetPlugins();
  assert.equal(plugins.getPlugins().length, 0);
});

test('isolates failing plugins and keeps the chain going', async () => {
  plugins.resetPlugins();
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (msg) => warnings.push(String(msg));
  try {
    plugins.registerPlugin({ name: 'boom', hooks: { 'build:before': () => { throw new Error('kaboom'); } } });
    plugins.registerPlugin({ name: 'next', hooks: { 'build:before': (data) => ({ ...data, ran: true }) } });
    const out = await plugins.runHook('build:before', { ran: false });
    assert.equal(out.ran, true);
    assert.ok(warnings.some((w) => w.includes('boom') && w.includes('kaboom')));
  } finally {
    console.warn = originalWarn;
    plugins.resetPlugins();
  }
});

test('ignores invalid plugin definitions', () => {
  plugins.resetPlugins();
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(plugins.registerPlugin(null), false);
    assert.equal(plugins.registerPlugin({ hooks: {} }), false);
    assert.equal(plugins.registerPlugin({ name: 'bad', hooks: 'nope' }), false);
    assert.equal(plugins.getPlugins().length, 0);
  } finally {
    console.warn = originalWarn;
  }
});

test('documents every hook the builder uses', () => {
  for (const hook of ['build:before', 'content:afterParse', 'page:beforeRender', 'page:afterRender', 'build:after', 'build:done']) {
    assert.ok(plugins.HOOKS[hook], `missing documentation for ${hook}`);
  }
});

test('loads file plugins from config and applies page hooks', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'plugins:\n  - ./plugins/marker.js\n');
  writeFile(dir, 'plugins/marker.js', [
    "module.exports = {",
    "  name: 'marker',",
    "  hooks: {",
    "    'page:afterRender': (html) => html.replace('</body>', '<div id=\"plugin-marker\"></div></body>'),",
    "  },",
    "};",
  ].join('\n'));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');

  await build({ siteDir: dir });
  assert.match(read(dir, 'dist/index.html'), /id="plugin-marker"/);
});
