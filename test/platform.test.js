const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { build } = require('../lib/builder');
const { validateSite } = require('../lib/validate');
const { tempDir, writeFile, read, cleanup } = require('./helpers');

test('content schemas flag missing/wrong-typed fields (warn loose, error strict)', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', [
    'schemas:',
    '  posts:',
    '    title: { type: string, required: true }',
    '    date: { type: date, required: true }',
    '    tags: { type: array }',
    '    rating: { type: number }',
    '',
  ].join('\n'));
  writeFile(dir, 'src/blog/bad.md', '---\ntitle: Bad\ndate: not-a-date\ntags: oops\nrating: high\ncollection: posts\n---\n\n# Bad\n');
  writeFile(dir, 'src/blog/good.md', '---\ntitle: Good\ndate: 2026-01-01\ncollection: posts\n---\n\n# Good\n');

  const loose = await validateSite(dir);
  const schemaIssues = loose.issues.filter((i) => i.message.startsWith('Schema'));
  assert.ok(schemaIssues.length >= 2);
  assert.ok(schemaIssues.every((i) => i.level === 'warn'));

  const strict = await validateSite(dir, { strict: true });
  assert.ok(strict.issues.filter((i) => i.message.startsWith('Schema')).every((i) => i.level === 'error'));
});

test('i18n routes language trees, links hreflang and emits per-language feeds', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'config.yaml', 'site:\n  title: Polyglot\n  baseUrl: https://example.com\n  languages: [en, es]\n');
  writeFile(dir, 'src/about.md', '---\ntitle: About\nslug: /about/\n---\n\n# About\n');
  writeFile(dir, 'src/es/about.md', '---\ntitle: Acerca\nslug: /about/\n---\n\n# Acerca\n');
  writeFile(dir, 'src/blog/post.md', '---\ntitle: Post\ndate: 2026-01-01\nslug: /blog/post/\ncollection: posts\n---\n\n# Post\n');
  writeFile(dir, 'src/es/blog/post.md', '---\ntitle: Publicación\ndate: 2026-01-01\nslug: /blog/post/\ncollection: posts\n---\n\n# Publicación\n');

  await build({ siteDir: dir });
  assert.ok(fs.existsSync(path.join(dir, 'dist/es/about/index.html')));
  assert.ok(fs.existsSync(path.join(dir, 'dist/es/blog/post/index.html')));
  assert.ok(fs.existsSync(path.join(dir, 'dist/es/feed.xml')));
  assert.match(read(dir, 'dist/es/feed.xml'), /Publicaci/);

  const en = read(dir, 'dist/about/index.html');
  assert.match(en, /hreflang="es" href="https:\/\/example\.com\/es\/about\/"/);
  assert.match(en, /<html lang="en"/);
  const es = read(dir, 'dist/es/about/index.html');
  assert.match(es, /<html lang="es"/);
  assert.match(es, /hreflang="en" href="https:\/\/example\.com\/about\/"/);
  assert.match(es, /class="lang-switch"/);
  assert.match(es, /href="https:\/\/example\.com\/about\/"[^>]*>EN</);
});

test('web component files are copied into dist and fingerprinted when referenced', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'static/components/pea-counter.js', 'class PeaCounter extends HTMLElement {}\n');
  writeFile(dir, 'src/index.md', '---\ntitle: Home\nslug: /\n---\n\n<pea-counter></pea-counter>\n\n<script type="module" src="/components/pea-counter.js"></script>\n');

  await build({ siteDir: dir });
  assert.ok(fs.existsSync(path.join(dir, 'dist/components/pea-counter.js')));
  assert.match(read(dir, 'dist/index.html'), /components\/pea-counter\.[a-f0-9]{8}\.js/);
});
