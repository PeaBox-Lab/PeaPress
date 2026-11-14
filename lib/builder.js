/**
 * Core builder: scans content directories, parses pages, builds collections, renders, writes output
 */
const fs = require('fs');
const path = require('path');

const CONTENT_DIRS = ['src', 'content', 'pages', 'posts'];
const EXCLUDE_DIRS = ['node_modules', '.git', 'dist', '.cache'];
const COLLECTION_SKIP = ['src', 'content', 'pages', 'posts', '_data', 'templates', 'static', 'assets', 'dist'];

async function build({ siteDir = process.cwd(), outputDir = 'dist' } = {}) {
  const srcDir = findContentDir(siteDir);
  const outDir = path.resolve(siteDir, outputDir);
  const templatesDir = path.resolve(siteDir, 'templates');

  const config = await require('./config').loadConfig(siteDir);
  const siteData = await loadSiteData(siteDir);

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const contentFiles = await collectContent(srcDir);
  const parsedPages = [];
  const errors = [];

  for (const file of contentFiles) {
    try {
      const parsed = await require('./parser').parseMarkdownFile(file, siteDir);
      if (parsed.draft) continue; // drafts are excluded from production builds
      parsedPages.push({ filePath: file, parsed });
    } catch (e) {
      errors.push({ file: file, error: e.message });
    }
  }

  // Build collections: group by collection name, sorted
  const collections = {};
  const collectionOrder = [];
  for (const { parsed } of parsedPages) {
    const coll = (parsed.collection || 'pages').toLowerCase();
    if (parsed.data.template === 'list' || parsed.data.list) continue; // listing pages aren't listed in themselves
    if (!collections[coll]) {
      collections[coll] = [];
      collectionOrder.push(coll);
    }
    collections[coll].push({
      source: parsed.filePath,
      slug: parsed.slug,
      url: parsed.url,
      title: parsed.data.title || parsed.slug,
      date: parsed.data.date || null,
      tags: parsed.data.tags || [],
      content: parsed.content,
      excerpt: parsed.data.excerpt || '',
      ...parsed.data,
    });
  }
  for (const coll of Object.keys(collections)) {
    const items = collections[coll];
    items.sort((a, b) => {
      const da = new Date(a.date || 0).getTime() || 0;
      const db = new Date(b.date || 0).getTime() || 0;
      return db - da;
    });
  }

  const results = [];
  for (const { filePath, parsed } of parsedPages) {
    const result = await renderAndWrite(filePath, { parsed, collections, siteDir, outDir, templatesDir, siteData, config });
    results.push(result);
  }

  // Copy static assets: src/assets or static/
  const staticSrc = fs.existsSync(path.join(srcDir, 'assets'))
    ? path.join(srcDir, 'assets')
    : fs.existsSync(path.join(siteDir, 'static'))
      ? path.join(siteDir, 'static')
      : null;
  if (staticSrc) copyDir(staticSrc, outDir);

  // Generate SEO files: feed.xml, sitemap.xml, robots.txt
  const site = { ...(config.site || {}), ...(siteData.site || {}) };
  generateFeed(outDir, collections.posts || [], site);
  generateSitemap(outDir, results, site);
  generateRobots(outDir, site);

  return { outputDir: outDir, pages: results, contentFiles, collections, siteData, config, errors };
}

function findContentDir(siteDir) {
  for (const d of CONTENT_DIRS) {
    const p = path.join(siteDir, d);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
  }
  return path.join(siteDir, 'src');
}

async function collectContent(contentDir) {
  const pages = [];
  const walkDir = async (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (EXCLUDE_DIRS.includes(entry.name)) continue;
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walkDir(fullPath);
      } else if (/\.(md|markdown|txt|html|mdown)$/i.test(entry.name)) {
        pages.push(fullPath);
      }
    }
  };
  await walkDir(contentDir);
  return pages.sort((a, b) => a.localeCompare(b));
}

async function loadSiteData(siteDir) {
  const dataDir = fs.existsSync(path.join(siteDir, 'src', '_data'))
    ? path.join(siteDir, 'src', '_data')
    : path.join(siteDir, '_data');
  let data = {};
  if (fs.existsSync(dataDir)) {
    const files = fs.readdirSync(dataDir).filter((f) => /\.(json|ya?ml|txt)$/i.test(f));
    for (const f of files) {
      const p = path.join(dataDir, f);
      const raw = fs.readFileSync(p, 'utf8');
      if (f.endsWith('.json')) {
        const obj = JSON.parse(raw);
        const key = f.replace(/\.json$/i, '');
        data[key] = obj && typeof obj === 'object' && Object.keys(obj).length === 1 && obj[key] !== undefined ? obj[key] : obj;
      } else {
        const matter = require('gray-matter');
        data[f.replace(/\.(json|ya?ml|txt)$/i, '')] = matter(raw).data || {};
      }
    }
  }
  return data;
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (EXCLUDE_DIRS.includes(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

async function renderAndWrite(filePath, ctx) {
  const { renderPage } = require('./renderer');
  const { parseMarkdownFile } = require('./parser');

  const parsed = ctx.parsed || (await parseMarkdownFile(filePath));
  const fm = parsed.data || {};

  const siteContext = {
    ...ctx.siteData,
    site: { ...(ctx.config.site || {}), ...(ctx.siteData.site || {}) },
    ...fm,
  };

  const html = await renderPage(filePath, {
    ...ctx,
    ...siteContext,
    parsed,
    collections: ctx.collections,
    template: fm.template,
    templatesDir: ctx.templatesDir,
  });

  const outPath = parsed.url === '/' ? path.join(ctx.outDir, 'index.html') : path.join(ctx.outDir, parsed.url.replace(/^\/+/, '').replace(/\/+$/, '') + '/index.html');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html);

  return { filePath, outPath, html, slug: parsed.slug, url: parsed.url, lastmod: fm.date || null, description: parsed.description || '' };
}

module.exports = { build, collectContent, copyDir, loadSiteData, findContentDir };
