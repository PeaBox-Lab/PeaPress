const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function hashFile(p) {
  try { return crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex'); } catch { return null; }
}

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'dist') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

function computeInputHash(siteDir, config) {
  const files = [];
  const addDir = (d) => walkFiles(path.join(siteDir, d), files);
  addDir('templates');
  addDir('themes');
  addDir('src/_data');
  addDir('_data');
  addDir('plugins');
  for (const f of ['config.yaml', 'config.yml', 'peapress.config.json', 'site.yaml', 'sites.yaml']) {
    const p = path.join(siteDir, f);
    if (fs.existsSync(p)) files.push(p);
  }
  files.sort();
  const h = crypto.createHash('sha1');
  h.update(JSON.stringify({ theme: config.theme, plugins: config.plugins || [], site: config.site || {}, pagination: config.pagination || {} }));
  for (const f of files) h.update(f).update(hashFile(f) || '');
  return h.digest('hex');
}

function readManifest(outDir) {
  try { return JSON.parse(fs.readFileSync(path.join(outDir, '.peapress-manifest.json'), 'utf8')); } catch { return null; }
}

function writeManifest(outDir, manifest) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, '.peapress-manifest.json'), JSON.stringify(manifest, null, 2));
}

module.exports = { computeInputHash, readManifest, writeManifest };