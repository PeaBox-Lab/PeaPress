const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig, DEFAULTS, normalizeBasePath, resolveBasePath } = require('../lib/config');
const { tempDir, writeFile, cleanup } = require('./helpers');

test('normalizes and resolves deployment base paths', () => {
  assert.equal(normalizeBasePath(''), '');
  assert.equal(normalizeBasePath('/'), '');
  assert.equal(normalizeBasePath('docs/'), '/docs');
  assert.equal(normalizeBasePath('/docs/'), '/docs');
  assert.equal(normalizeBasePath('https://example.com/docs/'), '/docs');
  assert.equal(resolveBasePath({ baseUrl: 'https://user.github.io/PeaPress' }), '/PeaPress');
  assert.equal(resolveBasePath({ baseUrl: 'http://localhost:8080' }), '');
  assert.equal(resolveBasePath({ baseUrl: 'https://x/y', basePath: '/custom' }), '/custom');
});

test('merges config.yaml over defaults and applies overrides', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'site:\n  title: Custom\npagination:\n  perPage: 2\n');

  const config = await loadConfig(dir, { site: { tagline: 'Override' } });
  assert.equal(config.site.title, 'Custom');
  assert.equal(config.site.tagline, 'Override');
  assert.equal(config.site.baseUrl, DEFAULTS.site.baseUrl);
  assert.equal(config.pagination.perPage, 2);
  assert.deepEqual(config._warnings, []);
});

test('warns about invalid config values instead of crashing', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'pagination:\n  perPage: -3\nplugins: nope\nimages:\n  cacheMaxAgeDays: -1\n');

  const config = await loadConfig(dir);
  assert.ok(config._warnings.some((w) => w.includes('pagination.perPage')));
  assert.ok(config._warnings.some((w) => w.includes('plugins')));
  assert.ok(config._warnings.some((w) => w.includes('images.cacheMaxAgeDays')));
});
