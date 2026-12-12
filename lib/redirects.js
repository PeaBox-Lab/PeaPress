/**
 * Redirect normalization and validation.
 *
 * Config formats:
 *   redirects: [{ from, to, status? }]        → array form
 *   redirects: { '/old': '/new' }              → object form (301)
 *
 * Internal targets (`/...`) are validated against the built pages when
 * possible; external targets pass through. Chains and loops are reported.
 */

const MAX_CHAIN = 10;

function isExternal(url) {
  return /^(https?:|\/\/)/i.test(String(url || ''));
}

function normalizeRedirects(input) {
  const rules = [];
  if (!input) return rules;
  if (Array.isArray(input)) {
    for (const r of input) {
      if (!r || !r.from || !r.to) continue;
      rules.push({ from: withSlash(String(r.from)), to: withSlash(String(r.to)), status: Number(r.status) || 301 });
    }
  } else if (typeof input === 'object') {
    for (const [from, to] of Object.entries(input)) {
      rules.push({ from: withSlash(from), to: withSlash(String(to)), status: 301 });
    }
  }
  return rules;
}

function withSlash(p) {
  if (isExternal(p) || p.startsWith('#')) return p;
  let out = String(p);
  if (!out.startsWith('/')) out = '/' + out;
  if (out !== '/' && !out.endsWith('/')) out += '/';
  return out;
}

/**
 * Validate redirect rules.
 * @param {Array<{from,to,status}>} rules
 * @param {Set<string>|Array<string>} knownUrls  internal URLs that exist in the build
 * @returns {string[]} human-readable warnings
 */
function validateRedirects(rules, knownUrls) {
  const warnings = [];
  const known = new Set(knownUrls || []);
  const byFrom = new Map(rules.map((r) => [r.from, r.to]));

  for (const rule of rules) {
    if (rule.from === rule.to) warnings.push(`Redirect from "${rule.from}" points to itself`);
    if (!isExternal(rule.to) && known.size && !known.has(rule.to) && !byFrom.has(rule.to)) {
      warnings.push(`Redirect to "${rule.to}" has no matching page`);
    }
    // Chain / loop detection.
    let current = rule.to;
    const seen = new Set([rule.from]);
    let hops = 0;
    while (byFrom.has(current)) {
      if (seen.has(current) || hops > MAX_CHAIN) {
        warnings.push(`Redirect chain/loop involving "${rule.from}" → "${current}"`);
        break;
      }
      seen.add(current);
      current = byFrom.get(current);
      hops++;
    }
  }
  return warnings;
}

/** Host-friendly lines: `<from> <to> <status>` with the deployment base path. */
function toRedirectLines(rules, basePath = '') {
  return rules.map((r) => `${basePath}${r.from} ${basePath}${r.to} ${r.status || 301}`);
}

module.exports = { normalizeRedirects, validateRedirects, toRedirectLines, withSlash, isExternal };
