/**
 * Single source of truth for resolving a site: config file candidates,
 * content directory, `_data` loading, and the merged `site` object
 * (config.site ← _data/site, plus derived basePath).
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { resolveBasePath } = require('./config');

const CONFIG_FILES = ['config.yaml', 'config.yml', 'peapress.config.json', 'site.yaml'];
const CONTENT_DIRS = ['src', 'content', 'pages', 'posts'];

function findContentDir(siteDir) {
  for (const d of CONTENT_DIRS) {
    const p = path.join(siteDir, d);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
  }
  return path.join(siteDir, 'src');
}

function dataDirFor(siteDir) {
  return fs.existsSync(path.join(siteDir, 'src', '_data'))
    ? path.join(siteDir, 'src', '_data')
    : path.join(siteDir, '_data');
}

async function loadSiteData(siteDir) {
  const dataDir = dataDirFor(siteDir);
  let data = {};
  if (fs.existsSync(dataDir)) {
    const files = fs.readdirSync(dataDir).filter((f) => /\.(json|ya?ml|txt)$/i.test(f));
    for (const f of files) {
      const p = path.join(dataDir, f);
      const raw = fs.readFileSync(p, 'utf8');
      const key = f.replace(/\.(json|ya?ml|txt)$/i, '');
      if (f.endsWith('.json')) {
        const obj = JSON.parse(raw);
        data[key] = obj && typeof obj === 'object' && Object.keys(obj).length === 1 && obj[key] !== undefined ? obj[key] : obj;
      } else if (/\.ya?ml$/i.test(f)) {
        data[key] = yaml.load(raw) || {};
      } else {
        data[key] = require('gray-matter')(raw).data || {};
      }
    }
  }
  return data;
}

/** Merge config.site with _data/site and derive basePath (and env when given). */
function mergedSite(config, siteData, opts = {}) {
  const site = { ...(config.site || {}), ...(siteData && siteData.site || {}) };
  site.basePath = resolveBasePath(site);
  if (opts.env) site.env = opts.env;
  return site;
}

/** Load the full site context: config + data + merged site. */
async function loadSite(siteDir, config) {
  const cfg = config || (await require('./config').loadConfig(siteDir));
  const siteData = await loadSiteData(siteDir);
  return { config: cfg, siteData, site: mergedSite(cfg, siteData) };
}

module.exports = { CONFIG_FILES, CONTENT_DIRS, findContentDir, dataDirFor, loadSiteData, mergedSite, loadSite };
