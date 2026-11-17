/**
 * Multi-site support for PeaPress.
 * Builds multiple site configurations from a single sites.yaml file.
 * Each site can define its own theme, output dir, and optional content dir.
 * Sites share the same content root but have independent configs and outputs.
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

async function buildSingleSite(siteDir, siteName, siteCfg, opts = {}) {
  const { build } = require('./builder');

  // Determine output directory (relative to repo root)
  const outDir = path.isAbsolute(siteCfg.outputDir)
    ? siteCfg.outputDir
    : path.join(siteDir, siteCfg.outputDir || `dist/${siteName}`);

  // Determine theme (per-site)
  const theme = siteCfg.theme || 'default';

  // Write a per-site config so builder picks up the right theme etc.
  const configData = {
    site: siteCfg.site || { title: siteName },
    pagination: siteCfg.pagination || { perPage: 5 },
    theme: theme,
    plugins: siteCfg.plugins || [],
    budgets: siteCfg.budgets || { maxPages: 100, maxSizeKB: 25600 },
  };

  const configPath = path.join(siteDir, 'peapress.config.json');
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(configData, null, 2));

  // Build using shared content root but site-specific config
  const result = await build({ siteDir: siteDir, outputDir: outDir });

  return { ...result, siteName: siteCfg.name || siteName, outputDir: outDir, theme };
}

function loadMultiSiteConfig(siteDir) {
  const candidates = [
    path.join(siteDir, 'sites.yaml'),
    path.join(siteDir, 'sites.yml'),
    path.join(siteDir, 'peapress.sites.json'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      const raw = fs.readFileSync(c, 'utf8');
      return c.endsWith('.json') ? JSON.parse(raw) : yaml.load(raw) || {};
    }
  }
  return null;
}

function normalizeSites(cfg) {
  if (!cfg) return [];
  const sites = cfg.sites || cfg;
  if (Array.isArray(sites)) return sites;
  if (typeof sites === 'object') {
    return Object.entries(sites).map(([name, cfg]) => ({ ...cfg, name }));
  }
  return [];
}

async function buildMultiSite(siteDir, sites = [], opts = {}) {
  if (!sites.length) {
    const cfg = loadMultiSiteConfig(siteDir);
    sites = normalizeSites(cfg);
  }
  if (!sites.length) {
    throw new Error('No sites defined. Create sites.yaml with a list of site configurations.');
  }

  const results = [];
  for (const site of sites) {
    try {
      const result = await buildSingleSite(siteDir, site.name || 'site', site, opts);
      results.push({ site: result.siteName, outputDir: result.outputDir, pages: result.pages.length, errors: result.errors.length || 0, theme: result.theme });
    } catch (e) {
      results.push({ site: site.name || 'site', error: e.message, pages: 0, errors: 1 });
    }
  }
  return results;
}

module.exports = { buildMultiSite, buildSingleSite, loadMultiSiteConfig, normalizeSites };