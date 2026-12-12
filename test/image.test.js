const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { build } = require('../lib/builder');
const { optimizeContentImages } = require('../lib/image');
const { tempDir, writeFile, read, cleanup } = require('./helpers');

async function makePng(file, width = 32, height = 20) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width, height, channels: 3, background: { r: 20, g: 120, b: 200 } } })
    .png()
    .toFile(file);
}

test('renders responsive <picture> markup and keeps the cache across rebuilds', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  await makePng(path.join(dir, 'src', 'assets', 'pic.png'));
  writeFile(dir, 'src/index.md', [
    '---',
    'title: Home',
    'slug: /',
    '---',
    '',
    '![Pic|width=32](assets/pic.png)',
    '',
    '![Pic|width=32](assets/pic.png)',
  ].join('\n'));

  await build({ siteDir: dir });
  const html = read(dir, 'dist/index.html');
  assert.equal((html.match(/<picture>/g) || []).length, 2, 'each identical <img> must become a <picture>');
  assert.equal((html.match(/<img /g) || []).length, 2);
  assert.match(html, /width="32" height="20"/, 'images should carry intrinsic dimensions to avoid CLS');

  const cacheFile = path.join(dir, '.cache', '.peapress-image-cache.json');
  assert.ok(fs.existsSync(cacheFile));
  const variantCount = fs.readdirSync(path.join(dir, '.cache', 'images')).length;
  assert.ok(variantCount > 0);
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'assets', 'img')));

  await build({ siteDir: dir });
  assert.equal(fs.readdirSync(path.join(dir, '.cache', 'images')).length, variantCount, 'rebuild must reuse cached variants');
});

test('expires old cache entries and regenerates variants', async (t) => {
  const dir = tempDir();
  t.after(() => cleanup(dir));
  const srcDir = path.join(dir, 'src');
  const outDir = path.join(dir, 'dist');
  const cacheDir = path.join(dir, '.cache');
  await makePng(path.join(srcDir, 'pic.png'), 32, 20);
  const html = '<img src="pic.png" alt="Pic">';

  await optimizeContentImages(html, { outDir, srcDir, cacheDir, widths: [32] });
  const cacheFile = path.join(cacheDir, '.peapress-image-cache.json');
  const data = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  for (const entry of Object.values(data.entries)) entry.at = Date.now() - 10 * 86400000;
  fs.writeFileSync(cacheFile, JSON.stringify(data));

  await optimizeContentImages(html, { outDir, srcDir, cacheDir, widths: [32], maxAgeDays: 1 });
  const refreshed = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  const entries = Object.values(refreshed.entries);
  assert.ok(entries.length > 0);
  assert.ok(entries.every((entry) => Date.now() - entry.at < 60000), 'expired entries should be regenerated with a fresh timestamp');
  assert.ok(fs.readdirSync(path.join(cacheDir, 'images')).length > 0);
});
