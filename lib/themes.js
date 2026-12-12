/**
 * Theme catalog + one-command theme installation.
 * Bundled themes live in themes/<name>/; the always-available starter lives in templates/.
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const PACKAGE_ROOT = path.resolve(__dirname, '..');
const CATALOG_DIR = path.join(PACKAGE_ROOT, 'themes');
const CONFIG_FILES = ['config.yaml', 'config.yml', 'peapress.config.json', 'site.yaml'];

function safeName(name) {
  const value = String(name || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '');
  return /^[a-z0-9]/.test(value) ? value : '';
}

/** Check a theme.json manifest; returns a list of human-readable warnings. */
function validateThemeMeta(meta, dirName) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return ['theme.json must contain an object'];
  const warnings = [];
  if (meta.name !== undefined) {
    if (typeof meta.name !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(meta.name)) warnings.push('name should be lowercase letters, numbers and dashes');
    else if (meta.name !== dirName) warnings.push(`name "${meta.name}" does not match folder "${dirName}"`);
  }
  if (meta.label !== undefined && typeof meta.label !== 'string') warnings.push('label should be a string');
  if (meta.description !== undefined && typeof meta.description !== 'string') warnings.push('description should be a string');
  if (meta.version !== undefined && !/^\d+\.\d+\.\d+/.test(String(meta.version))) warnings.push('version should look like 1.0.0');
  if (meta.accent !== undefined && !/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(meta.accent))) warnings.push('accent should be a hex color');
  return warnings;
}

function readMeta(dir, name) {
  let meta = {};
  const warnings = [];
  const metaPath = path.join(dir, 'theme.json');
  if (fs.existsSync(metaPath)) {
    try {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch (e) {
      warnings.push(`invalid theme.json: ${e.message}`);
      meta = {};
    }
    warnings.push(...validateThemeMeta(meta, name));
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) meta = {};
  }
  return {
    name: meta.name || name,
    label: meta.label || name.replace(/(^|-)(\w)/g, (_, __, c) => ' ' + c.toUpperCase()).trim(),
    description: meta.description || 'A PeaPress theme.',
    accent: meta.accent || '#4f46e5',
    version: meta.version || '1.0.0',
    source: dir,
    warnings,
  };
}

function bundledThemes() {
  if (!fs.existsSync(CATALOG_DIR)) return [];
  return fs.readdirSync(CATALOG_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(CATALOG_DIR, e.name, 'templates')))
    .map((e) => readMeta(path.join(CATALOG_DIR, e.name), e.name));
}

function starterTheme() {
  return { ...readMeta(path.join(PACKAGE_ROOT, 'templates'), 'default'), builtIn: true };
}

function localThemes(siteDir) {
  const dir = path.join(siteDir, 'themes');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'templates')))
    .map((e) => readMeta(path.join(dir, e.name), e.name));
}

/** All themes available to this site, with install status. */
function listThemes(siteDir = process.cwd()) {
  const projectThemesDir = path.resolve(siteDir, 'themes');
  const seen = new Map();
  for (const theme of [starterTheme(), ...bundledThemes()]) {
    seen.set(theme.name, {
      ...theme,
      installed: theme.builtIn || path.resolve(theme.source) === projectThemesDir,
      source: 'bundled',
    });
  }
  for (const theme of localThemes(siteDir)) {
    const existing = seen.get(theme.name);
    if (existing) {
      existing.installed = true;
      existing.localSource = theme.source;
    } else {
      seen.set(theme.name, { ...theme, installed: true, source: 'local' });
    }
  }
  return Array.from(seen.values()).sort((a, b) => {
    if (a.name === 'default') return -1;
    if (b.name === 'default') return 1;
    return a.name.localeCompare(b.name);
  });
}

function findConfigPath(siteDir) {
  for (const file of CONFIG_FILES) {
    const p = path.join(siteDir, file);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function getActiveTheme(siteDir = process.cwd()) {
  const configPath = findConfigPath(siteDir);
  if (!configPath) return 'default';
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    if (configPath.endsWith('.json')) return JSON.parse(raw).theme || 'default';
    const parsed = yaml.load(raw) || {};
    return parsed.theme || 'default';
  } catch { return 'default'; }
}

/** Switch the site's active theme, preserving the rest of the config file. */
function setTheme(siteDir = process.cwd(), name) {
  const theme = safeName(name);
  if (!theme) throw new Error('Invalid theme name');
  const configPath = findConfigPath(siteDir);
  if (!configPath) {
    fs.writeFileSync(path.join(siteDir, 'config.yaml'), `theme: ${theme}\n`);
    return path.join(siteDir, 'config.yaml');
  }
  if (configPath.endsWith('.json')) {
    const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    data.theme = theme;
    fs.writeFileSync(configPath, JSON.stringify(data, null, 2) + '\n');
    return configPath;
  }
  let raw = fs.readFileSync(configPath, 'utf8');
  if (/^theme:\s*.*$/m.test(raw)) raw = raw.replace(/^theme:\s*.*$/m, `theme: ${theme}`);
  else raw = raw.trimEnd() + `\ntheme: ${theme}\n`;
  fs.writeFileSync(configPath, raw);
  return configPath;
}

/** Copy a bundled theme into the site and optionally activate it. */
function installTheme(siteDir = process.cwd(), name, { use = false, force = false } = {}) {
  const theme = safeName(name);
  if (!theme) throw new Error('Invalid theme name. Use: peapress theme list');

  if (theme === 'default') {
    if (use) setTheme(siteDir, 'default');
    return { name: theme, action: use ? 'activated' : 'builtIn', installed: true };
  }

  const source = path.join(CATALOG_DIR, theme);
  if (!fs.existsSync(source)) {
    const available = listThemes(siteDir).map((t) => t.name).join(', ');
    throw new Error(`Unknown theme "${theme}". Available: ${available}`);
  }
  if (path.resolve(source) === path.resolve(siteDir, 'themes', theme)) {
    if (use) setTheme(siteDir, theme);
    return { name: theme, action: use ? 'activated' : 'alreadyInstalled', installed: true };
  }

  const destination = path.join(siteDir, 'themes', theme);
  if (fs.existsSync(destination) && !force) {
    if (use) setTheme(siteDir, theme);
    return { name: theme, action: 'alreadyInstalled', installed: true };
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true, force: true });
  if (use) setTheme(siteDir, theme);
  const warnings = readMeta(source, theme).warnings;
  return { name: theme, action: 'installed', installed: true, destination, warnings };
}

function formatThemeList(themes, active) {
  const lines = ['', 'Available themes', '----------------'];
  for (const t of themes) {
    const flags = [t.name === active ? 'active' : null, t.builtIn ? 'built-in' : t.installed ? 'installed' : 'available'].filter(Boolean).join(', ');
    lines.push(`  ${t.name.padEnd(12)} ${t.label.padEnd(14)} [${flags}]`);
    lines.push(`    ${t.description}`);
    if (t.warnings && t.warnings.length) lines.push(`    ⚠ ${t.warnings.join('; ')}`);
  }
  lines.push('', 'Install: peapress theme install <name> --use', 'Create your own: peapress theme new <name>', '');
  return lines.join('\n');
}

module.exports = { listThemes, installTheme, setTheme, getActiveTheme, formatThemeList, bundledThemes, starterTheme, validateThemeMeta, safeThemeName: safeName };
