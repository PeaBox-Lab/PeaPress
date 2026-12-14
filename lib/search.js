/**
 * Site search over the built search index (dist/search.json).
 * Used by the `peapress search` CLI command and the programmatic API.
 */
const fs = require('fs');
const path = require('path');

function loadSearchIndex(siteDir) {
  const file = path.join(siteDir, 'dist', 'search.json');
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')).entries || [];
  } catch {
    return null;
  }
}

/** Rank-free multi-term substring search (same matching the web UI uses). */
function searchEntries(entries, query, limit = 20) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const max = Math.max(1, Math.min(100, Number(limit) || 20));
  return (entries || [])
    .filter((e) => {
      const hay = `${e.title || ''} ${e.excerpt || ''} ${e.content || ''}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    })
    .slice(0, max)
    .map((e) => ({
      title: e.title || e.url || '',
      url: e.url || '',
      type: e.type || 'pages',
      date: e.date || null,
      excerpt: e.excerpt || '',
    }));
}

function searchSite(siteDir, query, opts = {}) {
  const entries = loadSearchIndex(siteDir);
  if (!entries) return [];
  return searchEntries(entries, query, opts.limit);
}

module.exports = { loadSearchIndex, searchEntries, searchSite };
