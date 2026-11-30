const fs = require('fs');
const path = require('path');
const os = require('os');
const { build } = require('./builder');
const { validateSite } = require('./validate');
const { scaffoldTheme } = require('./theme');

async function smoke(siteDir) {
  const results = [];
  const ok = (name) => results.push({ name, ok: true });
  const bad = (name, err) => results.push({ name, ok: false, err: String(err.message || err) });

  try {
    const r = await build({ siteDir });
    r.pages.length > 0 ? ok('build') : bad('build', 'no pages');
    const manifest = path.join(r.outputDir, '.peapress-manifest.json');
    fs.existsSync(manifest) ? ok('manifest') : bad('manifest', 'missing .peapress-manifest.json');
  } catch (e) { bad('build', e); }
  try { const r = await validateSite(siteDir); ok(`validate(${r.files})`); } catch (e) { bad('validate', e); }
  try {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'peapress-theme-'));
    const out = scaffoldTheme(tmp, 'smoke-test');
    const hasMeta = fs.existsSync(path.join(out, 'theme.json'));
    const hasCss = fs.existsSync(path.join(out, 'templates', 'theme.css'));
    hasMeta && hasCss ? ok('theme scaffold') : bad('theme scaffold', 'missing theme.json or theme.css');
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch (e) { bad('theme scaffold', e); }
  try {
    const out = path.join(siteDir, 'dist');
    const must = ['index.html', 'feed.xml', 'sitemap.xml', 'robots.txt', 'search.json', 'mcp.json', 'llms.txt', 'theme.css', 'theme-base.css'];
    const missing = must.filter((f) => !fs.existsSync(path.join(out, f)));
    missing.length ? bad('artifacts', 'missing ' + missing.join(', ')) : ok('artifacts');
  } catch (e) { bad('artifacts', e); }

  return results;
}

module.exports = { smoke };