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

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function imageFileName(src, width, ext) {
  const base = path.basename(src, path.extname(src));
  return `${base}-${width}w.${ext}`;
}

async function generateVariants(srcFile, outDir, widths) {
  const results = [];
  for (const w of widths) {
    const out = path.join(outDir, imageFileName(srcFile, w, 'webp'));
    await sharp(srcFile)
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toFile(out);
    results.push({ width: w, path: out });
  }
  // fallback in original format at max width
  const ext = path.extname(srcFile).slice(1) || 'jpg';
  const fallback = path.join(outDir, imageFileName(srcFile, widths[widths.length - 1], ext));
  await sharp(srcFile)
    .resize({ width: widths[widths.length - 1], withoutEnlargement: true })
    .toFile(fallback);
  results.push({ width: widths[widths.length - 1], path: fallback });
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
    const variants = await generateVariants(srcFile, absImgDir, variantWidths);

    const fallback = variants.find((v) => !v.path.endsWith('.webp')) || variants[variants.length - 1];
    const webps = variants.filter((v) => v.path.endsWith('.webp'));

    const srcset = webps.map((v) => `${relativeFromOut(outDir, v.path)} ${v.width}w`).join(', ');
    const fallbackSrc = relativeFromOut(outDir, fallback.path);
    const sizes = '(max-width: 768px) 100vw, 800px';

    const picture = [
      `<picture>`,
      `  <source srcset="${srcset}" sizes="${sizes}" type="image/webp">`,
      `  <img src="${fallbackSrc}" srcset="${srcset}" sizes="${sizes}" alt="${alt}" loading="lazy" decoding="async">`,
      `</picture>`,
    ].join('\n');

    result = result.replace(match[0], picture);
  }
  return result;
}

module.exports = { optimizeContentImages, DEFAULT_WIDTHS, generateVariants };
