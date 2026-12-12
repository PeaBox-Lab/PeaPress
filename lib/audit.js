const fs = require('fs');
const path = require('path');

const SKIP_LINK = /^(https?:|mailto:|tel:|data:|javascript:|\/\/|#)/i;
const REQUIRED_ROOT_FILES = ['sitemap.xml', 'robots.txt', 'feed.xml'];

function walkHtml(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(p, acc);
    else if (entry.name.endsWith('.html')) acc.push(p);
  }
  return acc;
}

function stripBasePath(target, basePath) {
  if (!basePath) return target;
  if (target === basePath) return '/';
  if (target.startsWith(basePath + '/')) return target.slice(basePath.length);
  return target;
}

/**
 * Resolve an href/src to a file inside dist/.
 * Returns { skip: true } for external/anchor URLs, { file: null } for a broken internal link,
 * or { file } when the target exists.
 */
function resolveTarget(outDir, fromFile, href, basePath) {
  let target = String(href || '').split('#')[0].split('?')[0];
  if (!target || SKIP_LINK.test(target)) return { skip: true };
  try { target = decodeURIComponent(target); } catch { /* keep raw */ }
  target = stripBasePath(target, basePath);

  const root = path.resolve(outDir);
  const absolute = target.startsWith('/')
    ? path.resolve(root, '.' + target)
    : path.resolve(path.dirname(fromFile), target);
  if (absolute !== root && !absolute.startsWith(root + path.sep)) return { skip: true };

  if (fs.existsSync(absolute) && fs.statSync(absolute).isFile()) return { file: absolute };
  const candidates = path.extname(absolute)
    ? []
    : [path.join(absolute, 'index.html'), absolute + '.html'];
  const found = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
  return { file: found || null };
}

function auditDist(outDir, site = {}) {
  const issues = [];
  const push = (level, file, message) => issues.push({ level, file, message });
  const basePath = site.basePath || '';

  if (!fs.existsSync(outDir)) return { files: 0, issues: [{ level: 'error', file: outDir, message: 'dist not found' }] };

  const relative = (f) => path.relative(outDir, f).replace(/\\/g, '/');
  const htmlFiles = walkHtml(outDir).filter((f) => !relative(f).startsWith('admin/'));

  for (const file of htmlFiles) {
    const rel = relative(file);
    const html = fs.readFileSync(file, 'utf8');

    const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
    if (!titleMatch || !titleMatch[1].trim()) push('warn', rel, 'Missing <title>');
    else if (titleMatch[1].length > 70) push('warn', rel, `Title is ${titleMatch[1].length} characters (over 70, may be truncated)`);

    const descMatch = html.match(/<meta\s+name=["']description["'][^>]*content=["']([^"']*)["']/i);
    if (!descMatch) push('warn', rel, 'Missing meta description');
    else if (descMatch[1].length > 200) push('warn', rel, `Meta description is ${descMatch[1].length} characters (over 200)`);

    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    if (!h1Count) push('warn', rel, 'Missing h1');
    else if (h1Count > 1) push('warn', rel, `${h1Count} h1 elements on the page`);

    if (/<img(?![^>]*alt=)[^>]*>/i.test(html)) push('warn', rel, 'Image missing alt attribute');
    if (!/<html[^>]*lang=/i.test(html)) push('warn', rel, 'Missing html lang attribute');
    if (rel !== '404/index.html' && !/<link[^>]+rel=["']canonical["']/i.test(html)) push('warn', rel, 'Missing canonical link');

    for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try { JSON.parse(match[1]); } catch { push('warn', rel, 'Invalid JSON-LD block'); }
    }

    const attrRe = /\b(href|src)=["']([^"']+)["']/gi;
    let attr;
    while ((attr = attrRe.exec(html)) !== null) {
      const value = attr[2];
      const resolved = resolveTarget(outDir, file, value, basePath);
      if (!resolved.skip && !resolved.file) push('error', rel, `Broken internal link: ${value}`);
    }
  }

  for (const req of REQUIRED_ROOT_FILES) {
    if (!fs.existsSync(path.join(outDir, req))) push('warn', req, `Missing ${req}`);
  }
  return { files: htmlFiles.length, issues };
}

module.exports = { auditDist, resolveTarget };
