const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateSite } = require('../lib/validate');
const { tempDir, writeFile, cleanup } = require('./helpers');

test('nested index.md files are not reported as duplicate slugs', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/blog/index.md', '---\ntitle: Blog\n---\n\n# Blog\n');
  writeFile(dir, 'src/about/index.md', '---\ntitle: About\n---\n\n# About\n');

  const report = await validateSite(dir);
  assert.ok(!report.issues.some((issue) => issue.message.includes('Duplicate slug')));
});

test('reports duplicate explicit slugs and broken local links', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/one.md', '---\ntitle: One\nslug: /same/\n---\n\n[Missing](../nope.md)\n');
  writeFile(dir, 'src/two.md', '---\ntitle: Two\nslug: /same/\n---\n\n# Two\n');

  const report = await validateSite(dir);
  assert.ok(report.issues.some((issue) => issue.message.includes('Duplicate slug')));
  assert.ok(report.issues.some((issue) => issue.message.includes('Broken local link')));
});

test('ignores example links inside code and resolves .md targets', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/guide.md', '---\ntitle: Guide\n---\n\n```md\n[Example](assets/photo.jpg)\n```\n\n[Real](/other/)\n');
  writeFile(dir, 'src/other.md', '---\ntitle: Other\n---\n\n# Other\n');

  const report = await validateSite(dir);
  assert.ok(!report.issues.some((i) => i.message.includes('Broken local link')));
});

test('strict mode upgrades missing titles to errors', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  writeFile(dir, 'src/untitled.md', '---\nslug: /untitled/\n---\n\n# No title\n');

  const loose = await validateSite(dir);
  assert.ok(loose.issues.some((issue) => issue.field === 'title' && issue.level === 'warn'));

  const strict = await validateSite(dir, { strict: true });
  assert.ok(strict.issues.some((issue) => issue.field === 'title' && issue.level === 'error'));
});
