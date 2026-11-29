const fs = require('fs');
const path = require('path');

async function doctor(siteDir) {
  const checks = [];
  const ok = (name, detail) => checks.push({ level: 'ok', name, detail });
  const warn = (name, detail) => checks.push({ level: 'warn', name, detail });
  const err = (name, detail) => checks.push({ level: 'error', name, detail });

  ok('Node', process.version);
  const pkg = path.join(siteDir, 'package.json');
  if (fs.existsSync(pkg)) ok('package.json', 'found'); else warn('package.json', 'missing');
  const src = ['src', 'content', 'pages', 'posts'].find((d) => fs.existsSync(path.join(siteDir, d)));
  if (src) ok('Content dir', src); else err('Content dir', 'no src/content/pages/posts directory found');
  const tpl = ['templates', 'themes'].find((d) => fs.existsSync(path.join(siteDir, d)));
  if (tpl) ok('Templates', tpl); else warn('Templates', 'no templates/ or themes/ directory found');
  const cfg = ['config.yaml','config.yml','peapress.config.json','site.yaml'].find((f) => fs.existsSync(path.join(siteDir, f)));
  if (cfg) ok('Config', cfg); else warn('Config', 'using defaults (no config file found)');
  try { const { loadConfig } = require('./config'); const c = await loadConfig(siteDir); for (const w of c._warnings || []) warn('Config schema', w); } catch (e) { err('Config schema', e.message); }
  try { require.resolve('sharp'); ok('sharp', 'installed (image optimization enabled)'); } catch { warn('sharp', 'not installed (image optimization disabled)'); }
  try { require.resolve('@modelcontextprotocol/sdk'); ok('MCP SDK', 'installed'); } catch { warn('MCP SDK', 'not installed'); }
  const dist = path.join(siteDir, 'dist');
  if (fs.existsSync(dist)) ok('dist/', 'present (built)'); else warn('dist/', 'not built yet');

  return checks;
}

module.exports = { doctor };