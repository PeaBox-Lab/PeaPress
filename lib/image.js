/**
 * Image optimization pipeline for PeaPress.
 * Finds  tags in HTML, generates responsive WebP variants + fallback,
 * and replaces them with a <picture> element using srcset.
 *
 * Usage:
 *   const { optimizeContentImages } = require('./lib/image');
 *   const html = optimizeContentImages(renderedHtml, { outDir, srcDir });
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const DEFAULT_WIDTHS = [400, 800, 1200, 1600];
const QUALITY = 82;
const cache = new Map();

function loadDiskCache(outDir) {
  try { return JSON.parse(fs.readFileSync(path.join(outDir, '.peapress-image-cache.json'), 'utf8')); } catch { return { version: 1, entries: {} }; }
}
function saveDiskCache(outDir, data) {
  try {
    const entries = {};
    for (const [k, v] of Object.entries(data.entries || {})) {
      const ok = Array.isArray(v) && v.every((r) => r && r.path && fs.existsSync(r.path));
      if (ok) entries[k] = v;
    }
    fs.writeFileSync(path.join(outDir, '.peapress-image-cache.json'), JSON.stringify({ version: 1, entries }, null, 2));
  } catch {}
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function imageFileName(src, width, ext) {
  const base = path.basename(src, path.extname(src)).replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
  return `${base}-${width}w.${ext}`;
}

async function generateVariants(srcFile, outDir, widths, diskCache) {
  const stat = fs.statSync(srcFile);
  const cacheKey = `${srcFile}:${stat.mtimeMs}:${stat.size}:${widths.join(',')}:${outDir}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  if (diskCache && diskCache.entries[cacheKey]) {
    const cached = diskCache.entries[cacheKey].filter((r) => fs.existsSync(r.path));
    if (cached.length) { cache.set(cacheKey, cached); return cached; }
  }

  const results = [];
  for (const w of widths) {
    const webpOut = path.join(outDir, imageFileName(srcFile, w, 'webp'));
    const avifOut = path.join(outDir, imageFileName(srcFile, w, 'avif'));
    if (!fs.existsSync(webpOut)) {
      await sharp(srcFile).resize({ width: w, withoutEnlargement: true }).webp({ quality: QUALITY }).toFile(webpOut);
    }
    if (!fs.existsSync(avifOut)) {
      try { await sharp(srcFile).resize({ width: w, withoutEnlargement: true }).avif({ quality: 55 }).toFile(avifOut); } catch {}
    }
    if (fs.existsSync(avifOut)) results.push({ width: w, path: avifOut, type: 'image/avif' });
    results.push({ width: w, path: webpOut, type: 'image/webp' });
  }
  const ext = path.extname(srcFile).slice(1) || 'jpg';
  const fallback = path.join(outDir, imageFileName(srcFile, widths[widths.length - 1], ext));
  if (!fs.existsSync(fallback)) {
    await sharp(srcFile).resize({ width: widths[widths.length - 1], withoutEnlargement: true }).toFile(fallback);
  }
  results.push({ width: widths[widths.length - 1], path: fallback, type: `image/${ext === 'jpg' ? 'jpeg' : ext}` });
  cache.set(cacheKey, results);
  if (diskCache) { diskCache.entries[cacheKey] = results; }
  return results;
}

function relativeFromOut(outDir, absPath) {
  return path.relative(outDir, absPath).split(path.sep).join('/');
}

/**
 * Replace  tags with <picture> + WebP srcset.
 * img src is resolved relative to srcDir; variants written to outDir/assets/img/.
 */
async function optimizeContentImages(html, opts = {}) {
  const { outDir, srcDir = '.', widths = DEFAULT_WIDTHS, imgOutDir = 'assets/img' } = opts;
  const absImgDir = path.join(outDir, imgOutDir);
  ensureDir(absImgDir);
  const diskCache = loadDiskCache(outDir);

  const imgRe = /<img\s+([^>]*?)\/?>/gi;
  let result = html;
  let match;
  while ((match = imgRe.exec(html)) !== null) {
    const attrs = match[1];
    const srcMatch = attrs.match(/src=["']([^"']+)["']/);
    const altMatch = attrs.match(/alt=["']([^"']*)["']/);
    const widthOverride = attrs.match(/width=(\d+)/)?.[1];
    if (!srcMatch) continue;

    const alt = altMatch ? altMatch[1] : '';
    const rawSrc = srcMatch[1];

    // skip data URIs and absolute URLs
    if (/^(data:|https?:|\/\/)/.test(rawSrc)) continue;

    const srcFile = path.resolve(srcDir, rawSrc);
    if (!fs.existsSync(srcFile)) continue;

    const variantWidths = widthOverride ? [parseInt(widthOverride, 10)] : widths;
    const variants = await generateVariants(srcFile, absImgDir, variantWidths, diskCache);

    const fallback = variants.find((v) => !v.path.endsWith('.webp') && !v.path.endsWith('.avif')) || variants[variants.length - 1];
    const webps = variants.filter((v) => v.type === 'image/webp');
    const avifs = variants.filter((v) => v.type === 'image/avif');

    const webpSrcset = webps.map((v) => `${relativeFromOut(outDir, v.path)} ${v.width}w`).join(', ');
    const avifSrcset = avifs.map((v) => `${relativeFromOut(outDir, v.path)} ${v.width}w`).join(', ');
    const fallbackSrc = relativeFromOut(outDir, fallback.path);
    const sizes = '(max-width: 768px) 100vw, 800px';

    const picture = [
      `<picture>`,
      avifSrcset ? `  <source srcset="${avifSrcset}" sizes="${sizes}" type="image/avif">` : '',
      webpSrcset ? `  <source srcset="${webpSrcset}" sizes="${sizes}" type="image/webp">` : '',
      `  <img src="${fallbackSrc}" srcset="${webpSrcset}" sizes="${sizes}" alt="${alt}" loading="lazy" decoding="async">`,
      `</picture>`,
    ].filter(Boolean).join('\n');

    result = result.replace(match[0], picture);
  }
  saveDiskCache(outDir, diskCache);
  return result;
}

module.exports = { optimizeContentImages, DEFAULT_WIDTHS, generateVariants };
