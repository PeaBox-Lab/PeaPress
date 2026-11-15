/**
 * Configuration loader for PeaPress
 * Reads site config from config.yaml (or config.yml) or peapress.config.json
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const DEFAULTS = {
  site: {
    title: 'My PeaPress Site',
    tagline: 'Just a simple static site generator',
    author: 'PeaPress',
    baseUrl: 'http://localhost:8080',
    languages: ['en'],
  },
  plugins: [],
  collections: {},
  pagination: { perPage: 5 },
  theme: 'default',
  budgets: { maxPages: 100, maxSizeKB: 25600 },
};

async function loadConfig(siteDir) {
  const configPath = findConfigPath(siteDir);
  let config = { ...DEFAULTS };

  if (configPath) {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = configPath.endsWith('.json') ? JSON.parse(raw) : yaml.load(raw) || {};
    config = { ...DEFAULTS, ...parsed, site: { ...DEFAULTS.site, ...(parsed.site || {}) } };
  }

  return {
    ...config,
    configPath,
  };
}

function findConfigPath(siteDir) {
  const candidates = [
    path.join(siteDir, 'config.yaml'),
    path.join(siteDir, 'config.yml'),
    path.join(siteDir, 'peapress.config.json'),
    path.join(siteDir, 'site.yaml'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

module.exports = { loadConfig, DEFAULTS };
