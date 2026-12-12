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
  permalinkStyle: 'path',
  images: { enabled: true },
  assets: { fingerprint: true },
  theme: 'default',
  budgets: { maxPages: 100, maxSizeKB: 25600 },
};

/** Normalize a deployment sub-path: '', '/', '/docs', 'https://x/docs/' → '' or '/docs'. */
function normalizeBasePath(value) {
  let p = String(value || '').trim();
  if (!p || p === '/') return '';
  if (/^https?:\/\//i.test(p)) {
    try { p = new URL(p).pathname; } catch { return ''; }
  }
  p = p.replace(/\/+$/, '');
  if (!p.startsWith('/')) p = '/' + p;
  return p;
}

/** Resolve the deployment sub-path from site.basePath, or from the path in site.baseUrl. */
function resolveBasePath(site = {}) {
  if (site.basePath !== undefined && site.basePath !== null) return normalizeBasePath(site.basePath);
  try { return normalizeBasePath(new URL(String(site.baseUrl || '')).pathname); } catch { return ''; }
}

function deepMerge(base, override) {
  const out = { ...base };
  for (const [k, v] of Object.entries(override || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      out[k] = deepMerge(base[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Apply the `environments:` overrides for the active deploy environment.
 * `PEAPRESS_ENV` (production/preview/development) selects the block; site
 * overrides in config.environments[env] win over top-level values.
 */
function applyEnvironment(config, env) {
  const name = String(env || 'production').toLowerCase();
  const block = config.environments && config.environments[name];
  if (!block || typeof block !== 'object') return config;
  const merged = deepMerge(config, block);
  for (const k of Object.keys(merged)) config[k] = merged[k];
  delete config.environments;
  return config;
}

function validateConfig(config) {
  const warnings = [];
  if (config.site && typeof config.site !== 'object') warnings.push('site should be an object');
  if (config.site && config.site.baseUrl && typeof config.site.baseUrl !== 'string') warnings.push('site.baseUrl should be a string');
  if (config.site && config.site.languages && !Array.isArray(config.site.languages)) warnings.push('site.languages should be an array');
  if (config.pagination && config.pagination.perPage !== undefined && (!Number.isInteger(config.pagination.perPage) || config.pagination.perPage < 1)) warnings.push('pagination.perPage should be a positive integer');
  if (config.permalinkStyle !== undefined && !['path', 'file'].includes(config.permalinkStyle)) warnings.push("permalinkStyle should be 'path' or 'file'");
  if (config.images && config.images.cacheMaxAgeDays !== undefined && (!Number.isFinite(config.images.cacheMaxAgeDays) || config.images.cacheMaxAgeDays < 0)) warnings.push('images.cacheMaxAgeDays should be a non-negative number');
  if (config.assets && config.assets.fingerprint !== undefined && typeof config.assets.fingerprint !== 'boolean') warnings.push('assets.fingerprint should be a boolean');
  if (config.environments && (typeof config.environments !== 'object' || Array.isArray(config.environments))) warnings.push('environments should be an object');
  if (config.schemas && (typeof config.schemas !== 'object' || Array.isArray(config.schemas))) warnings.push('schemas should be an object keyed by collection');
  if (config.plugins && !Array.isArray(config.plugins)) warnings.push('plugins should be an array');
  if (config.theme !== undefined && typeof config.theme !== 'string') warnings.push('theme should be a string');
  if (config.budgets && config.budgets.maxPages !== undefined && (!Number.isInteger(config.budgets.maxPages) || config.budgets.maxPages < 1)) warnings.push('budgets.maxPages should be a positive integer');
  if (config.redirects && !(Array.isArray(config.redirects) || typeof config.redirects === 'object')) warnings.push('redirects should be an array or object');
  return warnings;
}

async function loadConfig(siteDir, override) {
  const configPath = findConfigPath(siteDir);
  let config = { ...DEFAULTS };

  if (configPath) {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = configPath.endsWith('.json') ? JSON.parse(raw) : yaml.load(raw) || {};
    config = deepMerge(DEFAULTS, parsed);
  }
  if (override) config = deepMerge(config, override);
  config._warnings = validateConfig(config);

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

module.exports = { loadConfig, DEFAULTS, normalizeBasePath, resolveBasePath, applyEnvironment };
