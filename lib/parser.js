/**
 * Markdown + Frontmatter parsing
 * Uses gray-matter (YAML frontmatter) + markdown-it for Markdown
 */
const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');
const MarkdownIt = require('markdown-it');

const md = new MarkdownIt({
  html: true, // allow raw HTML in markdown like Grav/Astro do
  linkify: true,
  typographer: true,
});

// Support image sizing via alt text: ![Alt text|width=800](image.jpg)
md.renderer.rules.image = function (tokens, idx, options, env, self) {
  const token = tokens[idx];
  const alt = token.content || '';
  const m = /\|width=(\d+)/.exec(alt);
  if (m) {
    token.content = alt.split('|')[0];
    token.attrSet('width', m[1]);
  }
  token.attrSet('loading', 'lazy');
  token.attrSet('decoding', 'async');
  return self.renderToken(tokens, idx, options);
};

const COLLECTION_SKIP = ['src', 'content', 'pages', 'posts', '_data', 'templates', 'static', 'assets', 'dist'];

/**
 * Parse a Markdown file with YAML frontmatter
 * @returns {Promise<{filePath, data, content, slug, url, collection}>}
 */
function slugifySegment(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/**
 * Derive a URL slug from the file's path inside the content directory.
 * `blog/my-post.md` → `blog/my-post`, `blog/index.md` → `blog`, `index.md` → `index`.
 * With permalinkStyle: 'file' only the basename is used (legacy behavior).
 */
/**
 * Detect the language of a content file: a leading `<contentRoot>/<lang>/`
 * segment (from `site.languages`) or an explicit `lang` frontmatter field.
 * Returns { lang, defaultLang, slugParts } where slugParts excludes the
 * language segment so translations share one slug identity.
 */
function detectLanguage(filePath, siteDir, fm, languages, defaultLanguage) {
  const langs = (languages || []).map((l) => String(l).toLowerCase());
  const fallback = String(defaultLanguage || langs[0] || 'en').toLowerCase();
  let lang = fm && fm.lang ? String(fm.lang).toLowerCase() : null;
  let slugParts = null;
  if (siteDir) {
    const rel = path.relative(siteDir, filePath).replace(/\\/g, '/');
    const parts = rel.split('/').filter(Boolean);
    if (parts.length && ['src', 'content', 'pages', 'posts'].includes(parts[0].toLowerCase())) parts.shift();
    if (parts.length > 1 && langs.includes(parts[0].toLowerCase())) {
      if (!lang) lang = parts[0].toLowerCase();
      slugParts = parts.slice(1);
    } else {
      slugParts = parts;
    }
  }
  return { lang: lang || fallback, defaultLang: fallback, slugParts, languages: langs };
}

function pathSlug(filePath, siteDir, style, slugParts) {
  let slugPath;
  if (slugParts) {
    slugPath = slugParts.join('/').replace(/\.(md|markdown|txt|html|mdown)$/i, '');
  } else {
    const rel = path.relative(siteDir, filePath).replace(/\\/g, '/');
    const parts = rel.split('/').filter(Boolean);
    if (parts.length && ['src', 'content', 'pages', 'posts'].includes(parts[0].toLowerCase())) parts.shift();
    slugPath = parts.join('/').replace(/\.(md|markdown|txt|html|mdown)$/i, '');
  }
  if (style === 'file') slugPath = slugPath.split('/').pop() || '';
  slugPath = slugPath.split('/').map(slugifySegment).filter(Boolean).join('/');
  if (/(^|\/)index$/.test(slugPath)) slugPath = slugPath.replace(/(^|\/)index$/, '');
  return slugPath || 'index';
}

async function parseMarkdownFile(filePath, siteDir, opts = {}) {
  const fileContent = await fs.promises.readFile(filePath, 'utf8');
  const parsed = matter(fileContent);
  // Templates own the page <h1> (from the frontmatter title). Demote the first
  // content <h1> to <h2> so pages never render two h1s — authors should start
  // content at ##, but this keeps legacy `# Title` content valid.
  const content = md.render(parsed.content).replace(/<h1([^>]*)>([\s\S]*?)<\/h1>/, '<h2$1>$2</h2>');

  const fm = parsed.data || {};
  if (fm.date instanceof Date) {
    fm.date = fm.date.toISOString().split('T')[0];
  }

  const draft = fm.draft === true || fm.status === 'draft';
  // Scheduled publishing: a future publishAt (or date) hides the page from
  // production builds until its time comes. Preview with --drafts.
  const publishAtRaw = fm.publishAt || fm.date || null;
  const publishTime = publishAtRaw ? new Date(publishAtRaw).getTime() : NaN;
  const scheduled = Number.isFinite(publishTime) && publishTime > Date.now();
  const excerptRaw = fm.excerpt || fm.summary || fm.description || '';
  const excerpt =
    excerptRaw ||
    (() => {
      const text = String(parsed.content || '')
        .replace(/<[^>]*>/g, '')
        .replace(/[#*_>`~\-\[\]()]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (text.length <= 160) return text;
      const cut = text.slice(0, 160);
      const lastSpace = cut.lastIndexOf(' ');
      return (lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim();
    })();
  const description = String(fm.description || fm.metaDescription || excerpt || '').replace(/\s+/g, ' ').trim();
  const categoryList = fm.categories
    ? (Array.isArray(fm.categories) ? fm.categories : [fm.categories])
    : fm.category
      ? [fm.category]
      : [];
  const categories = categoryList.map((c) => String(c));

  // i18n: src/<lang>/… files get /<lang>/… URLs (default language stays bare).
  const i18n = detectLanguage(filePath, siteDir, fm, opts.languages, opts.defaultLanguage);
  const lang = i18n.lang;
  const langPrefix = lang !== i18n.defaultLang ? `/${lang}` : '';

  const slug =
    fm.slug ||
    fm.url ||
    fm.permalink ||
    (siteDir
      ? pathSlug(filePath, siteDir, opts.permalinkStyle, i18n.slugParts)
      : filePath
          .replace(/\\/g, '/')
          .split('/')
          .pop()
          .replace(/\.(md|markdown|txt)$/i, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''));

  const cleanSlug = (slug || '').replace(/^\/+|\/+$/g, '');
  const finalSlug = cleanSlug || 'index';
  let url = fm.url || fm.permalink || (finalSlug === 'index' ? '/' : `/${finalSlug}/`);
  if (langPrefix && !url.startsWith(langPrefix + '/') && url !== langPrefix) {
    url = langPrefix + (url === '/' ? '/' : url);
  }
  const translationKey = i18n.slugParts
    ? i18n.slugParts.join('/').replace(/\.(md|markdown|txt|html|mdown)$/i, '').toLowerCase()
    : finalSlug;

  // Collection: explicit frontmatter wins, else nearest meaningful ancestor directory
  let collection = fm.collection;
  if (!collection) {
    const relParts = (siteDir ? filePath.replace(siteDir, '') : filePath).replace(/\\/g, '/').split('/').filter((p) => p && p !== '.');
    let coll = 'pages';
    for (let i = relParts.length - 2; i >= 0; i--) {
      const p = relParts[i].toLowerCase();
      if (!COLLECTION_SKIP.includes(p)) {
        coll = p;
        break;
      }
    }
    collection = coll;
  }

  if (fm.lang === undefined) fm.lang = lang;
  return {
    filePath,
    data: fm,
    content,
    rawContent: parsed.content,
    slug,
    url,
    lang,
    translationKey,
    collection,
    draft,
    scheduled,
    publishAt: publishAtRaw ? new Date(publishTime).toISOString() : null,
    excerpt,
    description,
    categories,
  };
}

module.exports = { parseMarkdownFile };
