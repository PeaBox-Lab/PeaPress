const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { build } = require('../lib/builder');
const { scaffoldPlugin, listPlugins, initProject } = require('../lib/init');
const { checkTheme } = require('../lib/themes');
const { tempDir, writeFile, read, cleanup } = require('./helpers');

test('scheduled posts are hidden until their publishAt date', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/future.md', '---\ntitle: Future\nslug: /future/\npublishAt: 2999-01-01\n---\n\n# Future\n');
  writeFile(dir, 'src/now.md', '---\ntitle: Now\nslug: /now/\npublishAt: 2000-01-01\n---\n\n# Now\n');

  const built = await build({ siteDir: dir });
  assert.ok(!fs.existsSync(path.join(dir, 'dist/future/index.html')));
  assert.ok(fs.existsSync(path.join(dir, 'dist/now/index.html')));
  assert.ok(!built.pages.some((p) => p.url === '/future/'));

  await build({ siteDir: dir, includeDrafts: true });
  assert.ok(fs.existsSync(path.join(dir, 'dist/future/index.html')), '--drafts previews scheduled posts');
});

test('related posts surface in the post template', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/blog/a.md', '---\ntitle: Alpha\ndate: 2026-01-03\nslug: /blog/a/\ncollection: posts\ntags: [node]\n---\n\n# Alpha\n');
  writeFile(dir, 'src/blog/b.md', '---\ntitle: Beta\ndate: 2026-01-02\nslug: /blog/b/\ncollection: posts\ntags: [node, web]\n---\n\n# Beta\n');
  writeFile(dir, 'src/blog/c.md', '---\ntitle: Gamma\ndate: 2026-01-01\nslug: /blog/c/\ncollection: posts\ntags: [cooking]\n---\n\n# Gamma\n');

  await build({ siteDir: dir });
  const alpha = read(dir, 'dist/blog/a/index.html');
  assert.match(alpha, /Related posts/);
  assert.match(alpha, /href="\/blog\/b\/"/);
  const gamma = read(dir, 'dist/blog/c/index.html');
  assert.doesNotMatch(gamma, /Related posts/);
});

test('parse cache speeds rebuilds and reflects edits', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/index.md', '---\ntitle: One\nslug: /\n---\n\n# One\n');

  await build({ siteDir: dir });
  const cacheFile = path.join(dir, '.cache', 'parse-cache.json');
  assert.ok(fs.existsSync(cacheFile));
  assert.match(read(dir, 'dist/index.html'), /<h1>One<\/h1>/);

  await build({ siteDir: dir });
  assert.match(read(dir, 'dist/index.html'), /<h1>One<\/h1>/);

  writeFile(dir, 'src/index.md', '---\ntitle: Two\nslug: /\n---\n\n# Two\n');
  await build({ siteDir: dir });
  assert.match(read(dir, 'dist/index.html'), /<h1>Two<\/h1>/);
});

test('plugin scaffolding creates a loadable plugin file', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const file = scaffoldPlugin(dir, 'my-plugin');
  assert.ok(fs.existsSync(file));
  const plugin = require(file);
  assert.equal(plugin.name, 'my-plugin');
  assert.equal(typeof plugin.hooks['page:afterRender'], 'function');
  assert.deepEqual(listPlugins(dir).map((p) => p.name), ['my-plugin']);
  assert.throws(() => scaffoldPlugin(dir, 'my-plugin'), /already exists/);
});

test('theme check validates bundled themes', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  assert.equal(checkTheme(dir, 'midnight').ok, true);
  assert.equal(checkTheme(dir, 'no-such-theme').ok, false);
});

test('init writes editor presets', (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const result = initProject({ name: 'preset-site', parentDir: dir, install: false });
  assert.ok(fs.existsSync(path.join(result.dir, '.vscode', 'settings.json')));
  JSON.parse(read(result.dir, '.frontmatter.json'));
});

test('MCP server answers tools/list and paginates get_page', { timeout: 20000 }, async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/index.md', `---\ntitle: Home\nslug: /\n---\n\n${'word '.repeat(50)}\n`);
  await build({ siteDir: dir });

  const cli = path.join(__dirname, '..', 'peapress.js');
  const child = spawn(process.execPath, [cli, 'mcp', dir], { stdio: ['pipe', 'pipe', 'pipe'] });
  t.after(() => child.kill());

  const pending = new Map();
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString();
    let nl;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      } catch { /* ignore non-JSON noise */ }
    }
  });
  const send = (msg) => child.stdin.write(JSON.stringify(msg) + '\n');
  const waitFor = (id) => new Promise((resolve) => pending.set(id, resolve));

  const initWait = waitFor(1);
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'peapress-test', version: '1.0.0' } } });
  await initWait;
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });

  const listWait = waitFor(2);
  send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  const list = await listWait;
  const tools = (list.result && list.result.tools) || [];
  assert.ok(tools.some((tool) => tool.name === 'get_page'));

  const pageWait = waitFor(3);
  send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_page', arguments: { uri: '/', limit: 20 } } });
  const call = await pageWait;
  const text = call.result.content[0].text;
  const parsed = JSON.parse(text);
  assert.equal(parsed.offset, 0);
  assert.ok(parsed.totalChars > 20);
  assert.equal(parsed.nextOffset, 20);

  const infoWait = waitFor(4);
  send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'site_info', arguments: {} } });
  const info = JSON.parse((await infoWait).result.content[0].text);
  assert.equal(typeof info.title, 'string');
  assert.ok(Array.isArray(info.languages));

  const collWait = waitFor(5);
  send({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'list_collections', arguments: {} } });
  const colls = JSON.parse((await collWait).result.content[0].text).collections;
  assert.ok(Object.keys(colls).length >= 1);
});
