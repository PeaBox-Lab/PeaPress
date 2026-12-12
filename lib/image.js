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
const crypto = require('crypto');
const sharp = require('sharp');

const DEFAULT_WIDTHS = [400, 800, 1200, 1600];
const QUALITY = 82;
const cache = new Map();

/** Read and normalize the disk cache, dropping (and deleting) entries older than maxAgeDays. */
function loadDiskCache(cacheDir, maxAgeDays) {
  let data;
  try { data = JSON.parse(fs.readFileSync(path.join(cacheDir, '.peapress-image-cache.json'), 'utf8')); } catch { return { version: 2, entries: {} }; }
  const maxAgeMs = Number(maxAgeDays) > 0 ? Number(maxAgeDays) * 86400000 : 0;
  const entries = {};
  for (const [key, value] of Object.entries((data && data.entries) || {})) {
    const entry = Array.isArray(value) ? { at: null, variants: value } : value;
    if (!entry || !Array.isArray(entry.variants)) continue;
    const alive = entry.variants.filter((v) => v && v.path && fs.existsSync(v.path));
    if (!alive.length) continue;
    if (maxAgeMs && entry.at && Date.now() - entry.at > maxAgeMs) {
      for (const v of alive) { try { fs.rmSync(v.path, { force: true }); } catch {} }
      continue;
    }
    entries[key] = { at: entry.at || null, variants: alive };
  }
  return { version: 2, entries };
}
function saveDiskCache(cacheDir, data) {
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
    const entries = {};
    for (const [k, v] of Object.entries(data.entries || {})) {
      const entry = Array.isArray(v) ? { at: null, variants: v } : v;
      const ok = entry && Array.isArray(entry.variants) && entry.variants.every((r) => r && r.path && fs.existsSync(r.path));
      if (ok) entries[k] = { at: entry.at || Date.now(), variants: entry.variants };
    }
    fs.writeFileSync(path.join(cacheDir, '.peapress-image-cache.json'), JSON.stringify({ version: 2, entries }, null, 2));
  } catch {}
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function imageFileName(src, width, ext) {
  const base = path.basename(src, path.extname(src)).replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
  // Include a short path hash so same-named images in different folders don't collide.
  const hash = crypto.createHash('sha1').update(path.resolve(src)).digest('hex').slice(0, 8);
  return `${base}-${hash}-${width}w.${ext}`;
}

async function generateVariants(srcFile, outDir, widths, diskCache) {
  const stat = fs.statSync(srcFile);
  const cacheKey = `${srcFile}:${stat.mtimeMs}:${stat.size}:${widths.join(',')}:${outDir}`;
  if (cache.has(cacheKey)) {
    const mem = cache.get(cacheKey);
    // Files can be pruned by cache expiry between calls in a long-lived process.
    if (mem.every((r) => fs.existsSync(r.path))) return mem;
    cache.delete(cacheKey);
  }
  if (diskCache && diskCache.entries[cacheKey]) {
    const entry = diskCache.entries[cacheKey];
    const variants = Array.isArray(entry) ? entry : entry.variants;
    const cached = (variants || []).filter((r) => fs.existsSync(r.path));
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
  if (diskCache) { diskCache.entries[cacheKey] = { at: Date.now(), variants: results }; }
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
  const { outDir, srcDir = '.', widths = DEFAULT_WIDTHS, imgOutDir = 'assets/img', cacheDir = outDir, maxAgeDays, diskCache: sharedCache, persistCache = true } = opts;
  const absImgDir = path.join(outDir, imgOutDir);
  ensureDir(absImgDir);
  // Variants live in the cache dir so a full rebuild (which wipes dist/) doesn't
  // throw away the expensive sharp work.
  const cacheRoot = path.join(cacheDir, 'images');
  ensureDir(cacheRoot);
  // Builds pass one shared cache for all pages; standalone calls load their own.
  const diskCache = sharedCache || loadDiskCache(cacheDir, maxAgeDays);

  const imgRe = /<img\s+([^>]*?)\/?>/gi;
  let result = html;
  let match;
  let searchFrom = 0;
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
    const variants = await generateVariants(srcFile, cacheRoot, variantWidths, diskCache);

    // Publish the cached variants into the build output.
    for (const v of variants) {
      const dest = path.join(absImgDir, path.basename(v.path));
      if (!fs.existsSync(dest)) fs.copyFileSync(v.path, dest);
    }
    const destFor = (v) => path.join(absImgDir, path.basename(v.path));

    const fallback = variants.find((v) => !v.path.endsWith('.webp') && !v.path.endsWith('.avif')) || variants[variants.length - 1];
    const webps = variants.filter((v) => v.type === 'image/webp');
    const avifs = variants.filter((v) => v.type === 'image/avif');

    const webpSrcset = webps.map((v) => `${relativeFromOut(outDir, destFor(v))} ${v.width}w`).join(', ');
    const avifSrcset = avifs.map((v) => `${relativeFromOut(outDir, destFor(v))} ${v.width}w`).join(', ');
    const fallbackSrc = relativeFromOut(outDir, destFor(fallback));
    const sizes = '(max-width: 768px) 100vw, 800px';

    // Intrinsic dimensions give the browser an aspect ratio before the image
    // loads, which prevents layout shift (CLS).
    let dimensions = '';
    try {
      const meta = await sharp(destFor(fallback)).metadata();
      if (meta.width && meta.height) dimensions = ` width="${meta.width}" height="${meta.height}"`;
    } catch {}

    const picture = [
      `<picture>`,
      avifSrcset ? `  <source srcset="${avifSrcset}" sizes="${sizes}" type="image/avif">` : '',
      webpSrcset ? `  <source srcset="${webpSrcset}" sizes="${sizes}" type="image/webp">` : '',
      `  <img src="${fallbackSrc}" srcset="${webpSrcset}" sizes="${sizes}"${dimensions} alt="${alt}" loading="lazy" decoding="async">`,
      `</picture>`,
    ].filter(Boolean).join('\n');

    // Replace by position, not by string: identical <img> tags must each be handled.
    const idx = result.indexOf(match[0], searchFrom);
    if (idx === -1) continue;
    result = result.slice(0, idx) + picture + result.slice(idx + match[0].length);
    searchFrom = idx + picture.length;
  }
  if (persistCache) saveDiskCache(cacheDir, diskCache);
  return result;
}

module.exports = { optimizeContentImages, DEFAULT_WIDTHS, generateVariants, loadImageCache: loadDiskCache, saveImageCache: saveDiskCache };
