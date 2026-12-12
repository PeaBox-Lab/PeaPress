const { test } = require('node:test');
const assert = require('node:assert/strict');
const { build } = require('../lib/builder');
const { startStaticServer } = require('../lib/dev-server');
const { tempDir, writeFile, cleanup } = require('./helpers');

test('static server mounts dist at the configured base path', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'site:\n  baseUrl: https://example.github.io/PeaPress\n');
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');
  writeFile(dir, 'src/about.md', '---\ntitle: About\nslug: /about/\n---\n\n# About\n');
  await build({ siteDir: dir });

  const server = await startStaticServer({ siteDir: dir, port: 0 });
  t.after(() => server.close());
  assert.equal(server.basePath, '/PeaPress');

  const home = await fetch(`${server.url}/PeaPress/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /<h1>Home<\/h1>/);

  const about = await fetch(`${server.url}/PeaPress/about/`);
  assert.equal(about.status, 200);
  assert.match(await about.text(), /<h1>About<\/h1>/);

  const asset = await fetch(`${server.url}/PeaPress/theme.css`);
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /text\/css/);

  const missing = await fetch(`${server.url}/PeaPress/nope/`);
  assert.equal(missing.status, 404);
});
