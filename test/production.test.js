const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { build } = require('../lib/builder');
const { applyEnvironment } = require('../lib/config');
const { normalizeRedirects, validateRedirects, toRedirectLines } = require('../lib/redirects');
const { tempDir, writeFile, read, cleanup } = require('./helpers');

test('fingerprints CSS/JS references and writes an assets manifest', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'static/app.js', 'console.log("hello");\n');
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n\n<script src="/app.js"></script>\n');

  await build({ siteDir: dir });
  const hash = crypto.createHash('sha256').update('console.log("hello");\n').digest('hex').slice(0, 8);
  assert.match(read(dir, 'dist/index.html'), new RegExp(`src="/app\\.${hash}\\.js"`));
  assert.ok(fs.existsSync(path.join(dir, 'dist', `app.${hash}.js`)));

  const manifest = JSON.parse(read(dir, 'dist/assets.json'));
  assert.equal(manifest.assets['app.js'], `app.${hash}.js`);
  assert.ok(fs.existsSync(path.join(dir, 'dist/.peapress-report.json')));
});

test('root-absolute asset references get the deployment base path', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'site:\n  baseUrl: https://example.com/sub\n');
  writeFile(dir, 'static/pic.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n\n![Pic](/pic.jpg)\n');

  await build({ siteDir: dir });
  assert.match(read(dir, 'dist/index.html'), /src="\/sub\/pic\.jpg"/);
});

test('assets.fingerprint: false keeps plain references', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'assets:\n  fingerprint: false\n');
  writeFile(dir, 'static/app.js', 'console.log("hello");\n');
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n\n<script src="/app.js"></script>\n');

  await build({ siteDir: dir });
  assert.match(read(dir, 'dist/index.html'), /src="\/app\.js"/);
  assert.ok(!fs.existsSync(path.join(dir, 'dist/assets.json')));
});

test('preview environments disallow crawling in robots.txt', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');
  const prev = process.env.PEAPRESS_ENV;
  process.env.PEAPRESS_ENV = 'preview';
  t.after(() => { if (prev === undefined) delete process.env.PEAPRESS_ENV; else process.env.PEAPRESS_ENV = prev; });

  await build({ siteDir: dir });
  assert.match(read(dir, 'dist/robots.txt'), /Disallow: \//);
  const report = JSON.parse(read(dir, 'dist/.peapress-report.json'));
  assert.equal(report.env, 'preview');
});

test('applyEnvironment merges the matching environment block', () => {
  const config = { site: { title: 'Prod' }, pagination: { perPage: 5 }, environments: { preview: { site: { title: 'Preview' }, pagination: { perPage: 1 } } } };
  applyEnvironment(config, 'preview');
  assert.equal(config.site.title, 'Preview');
  assert.equal(config.pagination.perPage, 1);
  assert.equal(config.environments, undefined);
});

test('normalizes and validates redirects', () => {
  const rules = normalizeRedirects([{ from: '/old', to: '/new' }, { from: '/loop-a', to: '/loop-b' }, { from: '/loop-b', to: '/loop-a' }]);
  assert.deepEqual(rules[0], { from: '/old/', to: '/new/', status: 301 });
  assert.deepEqual(toRedirectLines(rules, '/docs'), ['/docs/old/ /docs/new/ 301', '/docs/loop-a/ /docs/loop-b/ 301', '/docs/loop-b/ /docs/loop-a/ 301']);

  const warnings = validateRedirects(rules, new Set(['/new/']));
  assert.ok(warnings.some((w) => w.includes('Redirect chain/loop')));
  assert.ok(!warnings.some((w) => w.includes('no matching page') && w.includes('/new/')));

  const missing = validateRedirects(normalizeRedirects({ '/gone': '/missing' }), new Set(['/']));
  assert.ok(missing.some((w) => w.includes('no matching page')));
});
