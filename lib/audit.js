const fs = require('fs');
const path = require('path');

function auditDist(outDir, site = {}) {
  const issues = [];
  const htmlFiles = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) htmlFiles.push(p);
    }
  };
  if (!fs.existsSync(outDir)) return { issues: [{ level: 'error', file: outDir, message: 'dist not found' }] };
  walk(outDir);

  for (const f of htmlFiles) {
    const rel = path.relative(outDir, f).replace(/\\/g, '/');
    if (rel.startsWith('admin/')) continue; // third-party CMS
    const html = fs.readFileSync(f, 'utf8');
    if (!/<title>[^<]+<\/title>/i.test(html)) issues.push({ level: 'warn', file: rel, message: 'Missing <title>' });
    if (!/<meta\s+name=["']description["']/i.test(html)) issues.push({ level: 'warn', file: rel, message: 'Missing meta description' });
    if (!/<h1[\s>]/i.test(html)) issues.push({ level: 'warn', file: rel, message: 'Missing h1' });
    if (/<img(?![^>]*alt=)[^>]*>/i.test(html)) issues.push({ level: 'warn', file: rel, message: 'Image missing alt attribute' });
    if (!/<html[^>]*lang=/i.test(html)) issues.push({ level: 'warn', file: rel, message: 'Missing html lang attribute' });
  }

  for (const req of ['sitemap.xml', 'robots.txt', 'feed.xml']) {
    if (!fs.existsSync(path.join(outDir, req))) issues.push({ level: 'warn', file: req, message: `Missing ${req}` });
  }
  return { files: htmlFiles.length, issues };
}

module.exports = { auditDist };