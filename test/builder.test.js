const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { build } = require('../lib/builder');
const { tempDir, writeFile, read, cleanup } = require('./helpers');

function seedSite(dir) {
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\ndescription: Welcome\n---\n\n# Home\n');
  writeFile(dir, 'src/blog/post.md', [
    '---',
    'title: Post',
    'date: 2026-01-02',
    'slug: /blog/post/',
    'collection: posts',
    'tags: [demo]',
    '---',
    '',
    '# Post',
    '',
    'Hello **world**.',
  ].join('\n'));
}

test('builds pages, tags and SEO/agent artifacts', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  seedSite(dir);

  const result = await build({ siteDir: dir });
  assert.equal(result.errors.length, 0);
  assert.ok(fs.existsSync(path.join(dir, 'dist/index.html')));
  assert.ok(fs.existsSync(path.join(dir, 'dist/blog/post/index.html')));
  assert.ok(fs.existsSync(path.join(dir, 'dist/tag/demo/index.html')));
  assert.ok(fs.existsSync(path.join(dir, 'dist/404/index.html')));
  assert.ok(fs.existsSync(path.join(dir, 'dist/.peapress-manifest.json')));

  assert.match(read(dir, 'dist/feed.xml'), /<title>Post<\/title>/);
  assert.match(read(dir, 'dist/sitemap.xml'), /\/blog\/post\//);
  assert.match(read(dir, 'dist/robots.txt'), /Sitemap:/);

  const search = JSON.parse(read(dir, 'dist/search.json'));
  const urls = search.entries.map((entry) => entry.url);
  assert.equal(new Set(urls).size, urls.length, 'search entries must be unique per URL');
  assert.ok(!search.entries.some((entry) => entry.content.includes('<p>')), 'search content should be plain text');

  const llms = read(dir, 'dist/llms.txt');
  const llmsFull = read(dir, 'dist/llms-full.txt');
  assert.ok(llmsFull.length > llms.length, 'llms-full.txt should contain full page content');
  assert.match(llmsFull, /Hello \*\*world\*\*/);
});

test('excludes drafts unless includeDrafts is set', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  seedSite(dir);
  writeFile(dir, 'src/secret.md', '---\ntitle: Secret\nslug: /secret/\ndraft: true\n---\n\n# Secret\n');

  await build({ siteDir: dir });
  assert.ok(!fs.existsSync(path.join(dir, 'dist/secret/index.html')));

  await build({ siteDir: dir, includeDrafts: true });
  assert.ok(fs.existsSync(path.join(dir, 'dist/secret/index.html')));
});

test('copies binary static assets byte-for-byte', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  seedSite(dir);
  const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0x80]);
  writeFile(dir, 'static/logo.png', bytes);

  await build({ siteDir: dir });
  const copied = fs.readFileSync(path.join(dir, 'dist/logo.png'));
  assert.equal(Buffer.compare(copied, bytes), 0);
});

test('paginates collections when a list page exists', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'pagination:\n  perPage: 2\n');
  writeFile(dir, 'src/blog.md', '---\ntitle: Blog\nslug: /blog/\ntemplate: list\ncollection: posts\n---\n');
  for (let i = 1; i <= 3; i++) {
    writeFile(dir, `src/blog/post-${i}.md`, `---\ntitle: Post ${i}\ndate: 2026-01-0${i}\nslug: /blog/post-${i}/\ncollection: posts\n---\n\n# Post ${i}\n`);
  }

  await build({ siteDir: dir });
  assert.ok(fs.existsSync(path.join(dir, 'dist/blog/page/2/index.html')));
});

test('uses path-based URLs when no slug is set', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/blog/hello.md', '---\ntitle: Hello\n---\n\n# Hello\n');

  await build({ siteDir: dir });
  assert.ok(fs.existsSync(path.join(dir, 'dist/blog/hello/index.html')));
});

test('reports duplicate URLs instead of silently overwriting', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/a.md', '---\ntitle: A\n---\n\n# A\n');
  writeFile(dir, 'src/a/index.md', '---\ntitle: A Index\n---\n\n# A Index\n');

  const result = await build({ siteDir: dir });
  assert.ok(result.errors.some((e) => e.error.includes('Duplicate URL "/a/"')));
  assert.ok(fs.existsSync(path.join(dir, 'dist/a/index.html')));
});

test('prefixes internal links with the deployment base path', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'theme: midnight\nsite:\n  baseUrl: https://example.github.io/PeaPress\n');
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');
  writeFile(dir, 'src/about.md', '---\ntitle: About\nslug: /about/\n---\n\n# About\n');
  writeFile(dir, 'src/search.md', '---\ntitle: Search\nslug: /search/\ntemplate: search\n---\n');

  await build({ siteDir: dir });
  const home = read(dir, 'dist/index.html');
  assert.match(home, /href="\/PeaPress\/theme\.[a-f0-9]{8}\.css"/); // fingerprinted by default
  assert.match(home, /href="\/PeaPress\/about\/"/);
  assert.match(home, /href="\/PeaPress\/search\/"/);
  const searchHtml = read(dir, 'dist/search/index.html');
  assert.match(searchHtml, /var BASE = '\/PeaPress';/);
  assert.match(searchHtml, /fetch\(BASE \+ '\/search\.json'\)/);
  assert.match(read(dir, 'dist/404/index.html'), /href="\/PeaPress\/theme\.[a-f0-9]{8}\.css"/);
  assert.ok(fs.existsSync(path.join(dir, 'dist/404.html')));

  const themeCss = read(dir, 'dist/theme.css');
  assert.match(themeCss, /url\('theme-base\.css'\)/);
  assert.doesNotMatch(themeCss, /url\('\/theme-base\.css'\)/);
});

test('--no-images keeps plain img tags and skips the image pipeline', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/assets/pic.png', 'not really a png');
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n![Pic](assets/pic.png)\n');

  await build({ siteDir: dir, skipImages: true });
  const html = read(dir, 'dist/index.html');
  assert.match(html, /<img [^>]*src="assets\/pic\.png"/);
  assert.doesNotMatch(html, /<picture>/);
  assert.ok(!fs.existsSync(path.join(dir, 'dist', 'assets', 'img')));
});

test('configOverride can switch the active theme per build', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'theme: midnight\n');
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');

  await build({ siteDir: dir, outputDir: path.join(dir, 'out-midnight'), configOverride: { theme: 'midnight' } });
  assert.match(read(dir, 'out-midnight/index.html'), /class="theme-midnight"/);

  await build({ siteDir: dir, outputDir: path.join(dir, 'out-clean'), configOverride: { theme: 'clean' } });
  assert.match(read(dir, 'out-clean/index.html'), /class="theme-clean"/);
});

test('plugins can load by package name from node_modules', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'plugins:\n  - my-marker-plugin\n');
  writeFile(dir, 'node_modules/my-marker-plugin/index.js', [
    'module.exports = {',
    "  name: 'my-marker-plugin',",
    "  hooks: { 'page:afterRender': (html) => html.replace('</body>', '<div id=\"pkg-marker\"></div></body>') },",
    '};',
  ].join('\n'));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');

  await build({ siteDir: dir });
  assert.match(read(dir, 'dist/index.html'), /id="pkg-marker"/);
});

test('unchanged pages are not rewritten on incremental rebuild', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const srcFile = writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');
  writeFile(dir, 'src/other.md', '---\ntitle: Other\nslug: /other/\n---\n\n# Other\n');

  await build({ siteDir: dir });
  const file = path.join(dir, 'dist', 'index.html');
  const first = fs.statSync(file).mtimeMs;

  // Touch the source (mtime changes, content identical) and rebuild
  // incrementally: the page re-renders but its output is byte-identical,
  // so the file must not be rewritten.
  await new Promise((r) => setTimeout(r, 30));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');
  const result = await build({ siteDir: dir, changedFiles: [srcFile] });
  assert.equal(result.incremental, true);
  assert.equal(fs.statSync(file).mtimeMs, first, 'identical output must not be rewritten');
});

test('parallel rendering still produces every page once, in order', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  for (let i = 0; i < 12; i++) {
    writeFile(dir, `src/blog/post-${String(i).padStart(2, '0')}.md`, `---\ntitle: Post ${i}\ndate: 2026-01-${String(i + 1).padStart(2, '0')}\nslug: /blog/post-${i}/\ncollection: posts\n---\n\n# Post ${i}\n`);
  }
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');

  const result = await build({ siteDir: dir });
  const postUrls = result.pages.map((p) => p.url).filter((u) => u && u.startsWith('/blog/post-'));
  assert.equal(postUrls.length, 12);
  assert.equal(new Set(postUrls).size, 12);
  for (let i = 0; i < 12; i++) assert.ok(fs.existsSync(path.join(dir, 'dist', 'blog', `post-${i}`, 'index.html')));
});

test('site.nav children render as a dropdown menu', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/_data/site.json', JSON.stringify({
    site: {
      title: 'NavSite',
      baseUrl: 'https://example.com/sub',
      nav: [
        { label: 'Home', url: '/' },
        { label: 'Extend', url: '/developers/', children: [{ label: 'Themes', url: '/themes/' }, { label: 'Islands', url: '/islands/' }] },
      ],
    },
  }));
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n# Home\n');

  await build({ siteDir: dir });
  const html = read(dir, 'dist/index.html');
  assert.match(html, /class="nav-dropdown"/);
  assert.match(html, /class="dropdown-menu"/);
  assert.match(html, /href="\/sub\/themes\/"/);
  assert.match(html, /href="\/sub\/islands\/"/);
});

test('incremental build removes output for a newly drafted page', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const a = writeFile(dir, 'src/a.md', '---\ntitle: A\nslug: /a/\n---\n\n# A\n');
  writeFile(dir, 'src/b.md', '---\ntitle: B\nslug: /b/\n---\n\n# B\n');

  await build({ siteDir: dir });
  assert.ok(fs.existsSync(path.join(dir, 'dist/a/index.html')));

  writeFile(dir, 'src/a.md', '---\ntitle: A\nslug: /a/\ndraft: true\n---\n\n# A\n');
  const result = await build({ siteDir: dir, changedFiles: [a] });
  assert.equal(result.incremental, true);
  assert.ok(!fs.existsSync(path.join(dir, 'dist/a/index.html')));
  assert.ok(fs.existsSync(path.join(dir, 'dist/b/index.html')));
});
