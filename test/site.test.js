const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { mergedSite, findContentDir, loadSiteData, loadSite } = require('../lib/site');
const { tempDir, writeFile, cleanup } = require('./helpers');

test('mergedSite prefers _data/site over config.site and derives basePath', () => {
  const config = { site: { title: 'Config', baseUrl: 'https://example.github.io/PeaPress' } };
  const siteData = { site: { title: 'Data' } };
  const site = mergedSite(config, siteData);
  assert.equal(site.title, 'Data');
  assert.equal(site.baseUrl, 'https://example.github.io/PeaPress');
  assert.equal(site.basePath, '/PeaPress');
});

test('mergedSite attaches the deploy environment when given', () => {
  const site = mergedSite({ site: {} }, {}, { env: 'preview' });
  assert.equal(site.env, 'preview');
  assert.equal(site.basePath, '');
});

test('findContentDir picks the first existing content directory', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  assert.equal(findContentDir(dir), path.join(dir, 'src'));
  writeFile(dir, 'content/page.md', '# Hi\n');
  assert.equal(findContentDir(dir), path.join(dir, 'content'));
});

test('loadSiteData parses YAML _data files properly', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/_data/site.yaml', 'title: YAML Site\nbaseUrl: https://example.com\n');
  writeFile(dir, 'src/_data/menu.json', JSON.stringify({ menu: [{ label: 'Home', url: '/' }] }));

  const data = await loadSiteData(dir);
  assert.equal(data.site.title, 'YAML Site');
  assert.deepEqual(data.menu, [{ label: 'Home', url: '/' }]);
});

test('loadSite returns config, data and merged site', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'site:\n  title: From Config\n');
  writeFile(dir, 'src/index.md', '---\ntitle: Home\n---\n\n# Home\n');

  const { config, site } = await loadSite(dir);
  assert.equal(config.site.title, 'From Config');
  assert.equal(site.title, 'From Config');
  assert.equal(site.basePath, '');
});
