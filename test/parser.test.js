const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { parseMarkdownFile } = require('../lib/parser');
const { tempDir, writeFile, cleanup } = require('./helpers');

test('parses frontmatter, slug, collection, date and excerpt', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const file = writeFile(dir, 'src/blog/my-post.md', [
    '---',
    'title: My Post',
    'date: 2026-01-02',
    'tags: [demo, test]',
    '---',
    '',
    '# Hello **world**',
  ].join('\n'));

  const parsed = await parseMarkdownFile(file, dir);
  assert.equal(parsed.data.title, 'My Post');
  assert.equal(parsed.data.date, '2026-01-02');
  assert.equal(parsed.slug, 'blog/my-post');
  assert.equal(parsed.url, '/blog/my-post/');
  assert.equal(parsed.collection, 'blog');
  assert.equal(parsed.draft, false);
  assert.equal(parsed.excerpt, 'Hello world');
  assert.match(parsed.content, /<strong>world<\/strong>/);
});

test('demotes the first content h1 so pages have a single h1 from the template', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const file = writeFile(dir, 'src/page.md', '---\ntitle: Page\n---\n\n# Big Heading\n\n## Sub\n\n# Second H1\n');
  const parsed = await parseMarkdownFile(file, dir);
  assert.match(parsed.content, /<h2>Big Heading<\/h2>/);
  assert.match(parsed.content, /<h1>Second H1<\/h1>/);
  assert.equal((parsed.content.match(/<h1/g) || []).length, 1);
});

test('honours explicit slug and draft status', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const file = writeFile(dir, 'src/secret.md', [
    '---',
    'title: Secret',
    'slug: /hidden/secret/',
    'status: draft',
    'description: A hidden page',
    '---',
    '',
    'Nothing to see.',
  ].join('\n'));

  const parsed = await parseMarkdownFile(file, dir);
  assert.equal(parsed.url, '/hidden/secret/');
  assert.equal(parsed.slug, '/hidden/secret/');
  assert.equal(parsed.draft, true);
  assert.equal(parsed.description, 'A hidden page');
});

test('index files map to their directory URL and file style is opt-in', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const file = writeFile(dir, 'src/docs/guide/index.md', '---\ntitle: Guide\n---\n\n# Guide\n');

  const pathStyle = await parseMarkdownFile(file, dir);
  assert.equal(pathStyle.url, '/docs/guide/');

  const rootIndex = writeFile(dir, 'src/index.md', '---\ntitle: Home\n---\n\n# Home\n');
  assert.equal((await parseMarkdownFile(rootIndex, dir)).url, '/');

  const fileStyle = await parseMarkdownFile(file, dir, { permalinkStyle: 'file' });
  assert.equal(fileStyle.url, '/'); // legacy basename mode collapses index.md to the root URL
});

test('caps the generated excerpt at 160 characters', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const file = writeFile(dir, 'src/long.md', '---\ntitle: Long\n---\n\n' + 'word '.repeat(100));
  const parsed = await parseMarkdownFile(file, dir);
  assert.ok(parsed.excerpt.length <= 160);
  assert.ok(parsed.excerpt.endsWith('word'), 'excerpt should end at a word boundary, not mid-word');
});
