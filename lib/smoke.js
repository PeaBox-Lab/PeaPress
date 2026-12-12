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
    const must = ['index.html', 'feed.xml', 'sitemap.xml', 'robots.txt', 'search.json', 'mcp.json', 'llms.txt', 'llms-full.txt', 'theme.css', 'theme-base.css'];
    const missing = must.filter((f) => !fs.existsSync(path.join(out, f)));
    missing.length ? bad('artifacts', 'missing ' + missing.join(', ')) : ok('artifacts');
  } catch (e) { bad('artifacts', e); }

  try {
    const out = path.join(siteDir, 'dist');
    const search = JSON.parse(fs.readFileSync(path.join(out, 'search.json'), 'utf8'));
    const urls = (search.entries || []).map((e) => e.url);
    urls.length && new Set(urls).size === urls.length ? ok('search index unique') : bad('search index unique', 'duplicate urls');
    const llms = fs.readFileSync(path.join(out, 'llms.txt'), 'utf8');
    const full = fs.readFileSync(path.join(out, 'llms-full.txt'), 'utf8');
    full.length > llms.length ? ok('llms-full content') : bad('llms-full content', 'llms-full.txt has no extra content');
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
    const nav = (html.match(/<nav[\s\S]*?<\/nav>/) || [''])[0];
    const hrefs = [...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    new Set(hrefs).size === hrefs.length ? ok('nav links unique') : bad('nav links unique', 'duplicate nav links');
  } catch (e) { bad('output checks', e); }

  try {
    // Binary assets in static/ must survive the copy byte-for-byte.
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'peapress-static-'));
    fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'static'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'src', 'index.md'), '---\ntitle: Home\nslug: /\n---\n\n# Hi\n');
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0x80]);
    fs.writeFileSync(path.join(tmp, 'static', 'logo.png'), bytes);
    await build({ siteDir: tmp });
    const copied = fs.readFileSync(path.join(tmp, 'dist', 'logo.png'));
    Buffer.compare(copied, bytes) === 0 ? ok('static binary copy') : bad('static binary copy', 'bytes changed during copy');
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch (e) { bad('static binary copy', e); }

  return results;
}

module.exports = { smoke };