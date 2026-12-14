const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { initProject } = require('../lib/init');
const { listTargets, writeTargetConfig } = require('../lib/deploy');
const { tempDir, writeFile, read, cleanup } = require('./helpers');

test('scaffolds a starter project with templates, config and readme', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const result = initProject({ name: 'My Site', parentDir: dir, template: 'starter', theme: 'midnight', install: false });
  assert.equal(result.installed, false);
  assert.ok(fs.existsSync(path.join(result.dir, 'package.json')));
  assert.ok(fs.existsSync(path.join(result.dir, 'config.yaml')));
  assert.ok(fs.existsSync(path.join(result.dir, 'templates', 'base.njk')));
  assert.ok(fs.existsSync(path.join(result.dir, 'templates', 'theme.css')));
  assert.ok(fs.existsSync(path.join(result.dir, 'src', 'index.md')));
  assert.ok(fs.existsSync(path.join(result.dir, 'src', '_data', 'site.json')));
  assert.match(read(result.dir, 'config.yaml'), /theme: midnight/);
  assert.ok(fs.existsSync(path.join(result.dir, 'static', 'components', 'pea-counter.js')));
  assert.ok(!fs.existsSync(path.join(result.dir, 'src', 'themes.md')), 'demo-only showcase page is not scaffolded');
  assert.match(read(result.dir, 'README.md'), /peapress publish/);
});

test('cli template stays minimal and refuses to overwrite non-empty dirs', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const result = initProject({ name: 'bare', parentDir: dir, template: 'cli', install: false });
  assert.ok(fs.existsSync(path.join(result.dir, 'templates', 'base.njk')));
  assert.ok(fs.existsSync(path.join(result.dir, 'templates', 'default.njk')));
  assert.throws(() => initProject({ name: 'bare', parentDir: dir, install: false }), /already exists/);
});

function fakeSite() {
  return { basePath: '/PeaPress', baseUrl: 'https://example.github.io/PeaPress' };
}

test('generates base-path-aware netlify config', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const result = writeTargetConfig(dir, 'netlify', fakeSite(), { redirects: [{ from: '/old', to: '/new' }] });
  assert.deepEqual(result.files, ['netlify.toml', '_redirects']);
  const redirects = read(dir, '_redirects');
  assert.match(redirects, /\/PeaPress\/old\/ \/PeaPress\/new\/ 301/);
  assert.match(redirects, /\/PeaPress\/\* \/PeaPress\/index\.html 200/);
  assert.match(read(dir, 'netlify.toml'), /publish = "dist"/);
});

test('generates vercel and cloudflare config', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeTargetConfig(dir, 'vercel', fakeSite(), {});
  JSON.parse(read(dir, 'vercel.json'));
  writeTargetConfig(dir, 'cloudflare-pages', fakeSite(), {});
  assert.match(read(dir, '_headers'), /Cache-Control: public, max-age=31536000, immutable/);
  assert.ok(listTargets().some((x) => x.name === 'github-pages'));
});

test('unknown targets throw a helpful error', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  assert.throws(() => writeTargetConfig(dir, 'nope', fakeSite(), {}), /Unknown deploy target/);
});

test('peapress publish refuses to ship a broken site', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n[Broken](/missing/)\n');
  const cli = path.join(__dirname, '..', 'peapress.js');
  let out = '';
  let code = 0;
  try {
    out = execFileSync(process.execPath, [cli, 'publish', 'netlify', dir], { stdio: 'pipe', encoding: 'utf8', timeout: 60000 });
  } catch (e) {
    code = e.status;
    out = (e.stdout || '') + (e.stderr || '');
  }
  assert.equal(code, 1, 'publish must fail on a broken link');
  assert.match(out, /Audit found broken links/);
  assert.ok(!fs.existsSync(path.join(dir, 'netlify.toml')));
});
