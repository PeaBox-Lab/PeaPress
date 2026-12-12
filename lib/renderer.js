/**
 * Template engine using Nunjucks
 * Template names are resolved relative to the templates directory, e.g. "default", "post", "base".
 */
const path = require('path');
const nunjucks = require('nunjucks');

const envCache = new Map();

function getEnv(dir) {
  const key = Array.isArray(dir) ? dir.join('|') : String(dir);
  if (!envCache.has(key)) {
    const loader = new nunjucks.FileSystemLoader(dir, { noCache: true });
    const env = new nunjucks.Environment(loader, {
      autoescape: true,
      noCache: true,
      trimBlocks: true,
      lstripBlocks: true,
    });
    envCache.set(key, env);
  }
  return envCache.get(key);
}

/**
 * Resolve a template name to a Nunjucks template.
 * Accepts names like "default", "post", "posts/post", "layouts/post".
 */
function resolveTemplate(envInstance, name) {
  const candidates = [name + '.njk', name + '.html', name + '.liquid', name];
  if (name.startsWith('layouts/')) candidates.push(name.replace(/^layouts\//, '') + '.njk');
  for (const c of candidates) {
    try {
      const t = envInstance.getTemplate(c);
      if (t) return t;
    } catch (e) {}
  }
  throw new Error(`Template not found: ${name}`);
}

/**
 * Render a content file through its template.
 * Context: { parsed, collections, site, ...data }
 */
async function renderPage(filePath, context) {
  const { parseMarkdownFile } = require('./parser');
  const parsed = context.parsed || (await parseMarkdownFile(filePath, context.siteDir));
  const fm = parsed.data || {};

  const envInstance = getEnv(context.templatesDir || path.resolve(context.siteDir || process.cwd(), 'templates'));

  const templateName = context.template || fm.layout || fm.template || (isPostish(parsed) ? 'post' : 'default');
  const template = resolveTemplate(envInstance, templateName);

  // Prev/next within the same collection (collections are newest-first).
  const coll = String(parsed.collection || '').toLowerCase();
  const collItems = context.collections && context.collections[coll];
  const items = Array.isArray(collItems) ? collItems : [];
  const idx = items.findIndex((item) => item.url === parsed.url);
  const newerPost = idx > 0 ? items[idx - 1] : null;
  const olderPost = idx >= 0 && idx < items.length - 1 ? items[idx + 1] : null;

  // Related posts: same collection, shared tags first, then newest.
  const ownTags = new Set((parsed.data.tags || []).map((t) => String(t).toLowerCase()));
  const related = items
    .filter((item) => item.url !== parsed.url)
    .map((item) => ({
      item,
      shared: (item.tags || []).filter((t) => ownTags.has(String(t).toLowerCase())).length,
    }))
    .filter((r) => r.shared > 0)
    .sort((a, b) => b.shared - a.shared || new Date(b.item.date || 0) - new Date(a.item.date || 0))
    .slice(0, 3)
    .map((r) => r.item);

  const pageData = {
    ...context,
    ...parsed,
    content: parsed.content,
    frontmatter: fm,
    data: parsed.data,
    slug: parsed.slug,
    url: parsed.url,
    page: { ...parsed.data, ...parsed, content: parsed.content, slug: parsed.slug, url: parsed.url, data: parsed.data },
    collection: parsed.collection,
    jsonLd: buildJsonLd(fm, parsed, context.site),
    items: context.items,
    readingTime: Math.max(1, Math.ceil(String(parsed.content || '').split(/\s+/).filter(Boolean).length / 200)),
    form: parsed.data.form || null,
    newerPost,
    olderPost,
    related,
  };

  const html = template.render(pageData);

  return html;
}

function isPostish(parsed) {
  const coll = String(parsed.collection || '').toLowerCase();
  return ['posts', 'blog', 'articles', 'news', 'post', 'projects'].includes(coll);
}

function buildJsonLd(fm, parsed, site) {
  const authorName = (site && (site.author || site.title)) || 'Author';
  const pageUrl = site && site.baseUrl ? String(site.baseUrl).replace(/\/$/, '') + (parsed.url || '') : undefined;
  const json = isPostish(parsed)
    ? {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: fm.title || parsed.slug,
        description: parsed.description || '',
        datePublished: fm.date || undefined,
        dateModified: fm.updated || fm.date || undefined,
        author: { '@type': 'Person', name: authorName },
        mainEntityOfPage: pageUrl || undefined,
        url: pageUrl || undefined,
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: fm.title || parsed.slug,
        description: parsed.description || '',
        url: pageUrl || undefined,
      };
  // Escape "<" so content can never close the surrounding <script> tag.
  return JSON.stringify(json).replace(/</g, '\\u003c');
}

module.exports = { renderPage, getEnv, resolveTemplate, buildJsonLd };
