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
  const externalLinks = [];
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

    // Accessibility basics (dependency-free axe-style heuristics).
    const headingLevels = [...html.matchAll(/<h([1-6])[\s>]/gi)].map((m) => Number(m[1]));
    for (let i = 1; i < headingLevels.length; i++) {
      if (headingLevels[i] - headingLevels[i - 1] > 1) {
        push('warn', rel, `Heading level skips from h${headingLevels[i - 1]} to h${headingLevels[i]}`);
        break;
      }
    }
    const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map((m) => m[1]);
    const dupIds = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dupIds.length) push('warn', rel, `Duplicate id attribute(s): ${[...new Set(dupIds)].join(', ')}`);
    const labelFors = new Set([...html.matchAll(/<label[^>]+for=["']([^"']+)["']/gi)].map((m) => m[1]));
    for (const input of html.matchAll(/<(input|textarea|select)\b[^>]*>/gi)) {
      const tag = input[0];
      if (/type=["']hidden["']/i.test(tag)) continue;
      const idMatch = tag.match(/\bid=["']([^"']+)["']/i);
      const labelled = /aria-label=|aria-labelledby=/.test(tag) || (idMatch && labelFors.has(idMatch[1]));
      if (!labelled) push('warn', rel, `${input[1].toLowerCase()} control without an associated label`);
    }
    for (const btn of html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/gi)) {
      const text = btn[1].replace(/<[^>]+>/g, '').trim();
      if (!text && !/aria-label=|aria-labelledby=/.test(btn[0])) push('warn', rel, 'Button without accessible name');
    }
    for (const link of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      if (!/\bhref=/.test(link[1])) continue; // named anchors are not links
      const text = link[2].replace(/<[^>]+>/g, '').trim();
      const generic = /^(click here|here|link)$/i.test(text);
      if ((!text || generic) && !/aria-label=/.test(link[1])) push('warn', rel, `Non-descriptive link text: "${text || '(empty)'}"`);
    }

    for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try { JSON.parse(match[1]); } catch { push('warn', rel, 'Invalid JSON-LD block'); }
    }

    const attrRe = /\b(href|src)=["']([^"']+)["']/gi;
    let attr;
    while ((attr = attrRe.exec(html)) !== null) {
      const value = attr[2];
      if (/^https?:\/\//i.test(value)) {
        externalLinks.push({ url: value, file: rel });
        continue;
      }
      const resolved = resolveTarget(outDir, file, value, basePath);
      if (!resolved.skip && !resolved.file) push('error', rel, `Broken internal link: ${value}`);
    }
  }

  for (const req of REQUIRED_ROOT_FILES) {
    if (!fs.existsSync(path.join(outDir, req))) push('warn', req, `Missing ${req}`);
  }
  return { files: htmlFiles.length, issues, externalLinks };
}

/**
 * Opt-in external link check (`peapress audit --external`).
 * Fetches each unique external URL once (4-way pool, 8s timeout) and
 * returns warnings for HTTP failures/unreachable hosts. Network-caused
 * failures stay warnings — external uptime is not your build's fault.
 */
async function checkExternalLinks(links, opts = {}) {
  const timeoutMs = opts.timeoutMs || 8000;
  const byUrl = new Map();
  for (const link of links || []) {
    if (!byUrl.has(link.url)) byUrl.set(link.url, link.file);
  }
  const urls = Array.from(byUrl.keys());
  const issues = [];
  async function check(url) {
    const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined;
    try {
      const res = await fetch(url, { method: 'GET', redirect: 'follow', signal });
      if (res.body && res.body.cancel) { try { await res.body.cancel(); } catch {} }
      if (res.status >= 400) issues.push({ level: 'warn', file: byUrl.get(url), message: `External link HTTP ${res.status}: ${url}` });
    } catch (e) {
      issues.push({ level: 'warn', file: byUrl.get(url), message: `External link unreachable: ${url} (${e.name === 'TimeoutError' ? 'timed out' : (e.cause ? e.cause.message || e.message : e.message)})` });
    }
  }
  for (let i = 0; i < urls.length; i += 4) {
    await Promise.all(urls.slice(i, i + 4).map(check));
  }
  return issues;
}

module.exports = { auditDist, resolveTarget, checkExternalLinks };
