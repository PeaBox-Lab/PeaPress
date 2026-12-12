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
