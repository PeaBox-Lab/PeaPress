/**
 * Markdown + Frontmatter parsing
 * Uses gray-matter (YAML frontmatter) + markdown-it for Markdown
 */
const fs = require('fs');
const matter = require('gray-matter');
const MarkdownIt = require('markdown-it');

const md = new MarkdownIt({
  html: true, // allow raw HTML in markdown like Grav/Astro do
  linkify: true,
  typographer: true,
});

const COLLECTION_SKIP = ['src', 'content', 'pages', 'posts', '_data', 'templates', 'static', 'assets', 'dist'];

/**
 * Parse a Markdown file with YAML frontmatter
 * @returns {Promise<{filePath, data, content, slug, url, collection}>}
 */
async function parseMarkdownFile(filePath, siteDir) {
  const fileContent = await fs.promises.readFile(filePath, 'utf8');
  const parsed = matter(fileContent);
  const content = md.render(parsed.content);

  const fm = parsed.data || {};
  if (fm.date instanceof Date) {
    fm.date = fm.date.toISOString().split('T')[0];
  }

  const draft = fm.draft === true || fm.status === 'draft';
  const excerptRaw = fm.excerpt || fm.summary || fm.description || '';
  const excerpt =
    excerptRaw ||
    String(parsed.content || '')
      .replace(/<[^>]*>/g, '')
      .replace(/[#*_>`~\-\[\]()]/g, '')
      .trim()
      .slice(0, 160);
  const description = fm.description || fm.metaDescription || excerpt;
  const categoryList = fm.categories
    ? (Array.isArray(fm.categories) ? fm.categories : [fm.categories])
    : fm.category
      ? [fm.category]
      : [];
  const categories = categoryList.map((c) => String(c));
  const slug =
    fm.slug ||
    fm.url ||
    fm.permalink ||
    filePath
      .replace(/\\/g, '/')
      .split('/')
      .pop()
      .replace(/\.(md|markdown|txt)$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

  const cleanSlug = (slug || '').replace(/^\/+|\/+$/g, '');
  const finalSlug = cleanSlug || 'index';
  const url = fm.url || fm.permalink || (finalSlug === 'index' ? '/' : `/${finalSlug}/`);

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

  return {
    filePath,
    data: fm,
    content,
    rawContent: parsed.content,
    slug,
    url,
    collection,
    draft,
    excerpt,
    description,
    categories,
  };
}

module.exports = { parseMarkdownFile };
