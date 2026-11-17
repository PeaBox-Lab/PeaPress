/**
 * Core builder: scans content directories, parses pages, builds collections, renders, writes output
 */
const fs = require('fs');
const path = require('path');

const CONTENT_DIRS = ['src', 'content', 'pages', 'posts'];
const EXCLUDE_DIRS = ['node_modules', '.git', 'dist', '.cache'];
const COLLECTION_SKIP = ['src', 'content', 'pages', 'posts', '_data', 'templates', 'static', 'assets', 'dist'];

async function build({ siteDir = process.cwd(), outputDir = 'dist', changedFiles, plugins: pluginList, contentDir }) {
  const pluginHook = require('./plugins');
  pluginHook.runHook('build:before', { siteDir, outputDir, changedFiles });

  const srcDir = contentDir || findContentDir(siteDir);
  const outDir = path.resolve(siteDir, outputDir);

  const config = await require('./config').loadConfig(siteDir);
  const siteData = await loadSiteData(siteDir);
  const pluginRegistry = require('./plugins');
  for (const p of config.plugins || []) {
    pluginRegistry.registerPlugin(p);
  }

  const templatesDir = config.theme && config.theme !== 'default'
    ? [path.join(siteDir, 'themes', config.theme, 'templates'), path.resolve(siteDir, 'templates')]
    : [path.resolve(siteDir, 'templates')];

  if (!changedFiles || !changedFiles.length) {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
  fs.mkdirSync(outDir, { recursive: true });

  let contentFiles = await collectContent(srcDir);
  // Incremental mode: only re-process changed files
  if (changedFiles && changedFiles.length) {
    const changedSet = new Set(changedFiles);
    contentFiles = contentFiles.filter((f) => changedSet.has(f));
  }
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
      excerpt: parsed.excerpt || parsed.data.excerpt || '',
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
    const result = await renderAndWrite(filePath, { parsed, collections, siteDir, outDir, templatesDir, siteData, config, srcDir });
    results.push(result);
  }

  // Build tag index and generate tag pages
  const tagsIndex = {};
  for (const collName of Object.keys(collections)) {
    const items = collections[collName];
    for (const item of items) {
      for (const t of item.tags || []) {
        const tag = String(t).toLowerCase();
        if (!tagsIndex[tag]) tagsIndex[tag] = [];
        tagsIndex[tag].push(item);
      }
    }
  }
  collections.tags = tagsIndex;

  const tagPages = [];
  for (const tag of Object.keys(tagsIndex)) {
    tagPages.push({
      filePath: null,
      parsed: {
        filePath: null,
        data: { title: tag, slug: `tag-${tag}`, url: `/tag/${tag}/`, collection: 'tags', template: 'list', tags: [tag] },
        content: '',
        rawContent: '',
        slug: `tag-${tag}`,
        url: `/tag/${tag}/`,
        collection: 'tags',
        draft: false,
        excerpt: '',
        description: tag,
        categories: [],
        tag: tag,
      },
    });
  }
  for (const tp of tagPages) {
    const result = await renderAndWrite(tp.filePath, { parsed: tp.parsed, collections, siteDir, outDir, templatesDir, siteData, config });
    results.push(result);
  }

  // Generate paginated collection pages
  const perPage = (config.pagination && config.pagination.perPage) || 10;
  for (const collName of Object.keys(collections)) {
    const items = collections[collName];
    if (!Array.isArray(items) || items.length <= perPage) continue;
    const listEntry = parsedPages.find(
      (p) => p.parsed.data && p.parsed.data.template === 'list' && String(p.parsed.collection || '').toLowerCase() === collName
    );
    if (!listEntry) continue;
    const listUrl = listEntry.parsed.url;
    const totalPages = Math.ceil(items.length / perPage);
    for (let n = 2; n <= totalPages; n++) {
      const start = (n - 1) * perPage;
      const subset = items.slice(start, start + perPage);
      const syntheticParsed = {
        filePath: null,
        data: { ...listEntry.parsed.data, title: `${listEntry.parsed.data.title || collName} — Page ${n}`, pagination: { page: n, perPage, total: items.length, totalPages } },
        content: '',
        rawContent: '',
        slug: `page-${n}`,
        url: listUrl.replace(/\/$/, '') + `/page/${n}/`,
        collection: listEntry.parsed.collection,
        draft: false,
        excerpt: '',
        description: '',
        categories: [],
      };
      const result = await renderAndWrite(syntheticParsed.filePath, { parsed: syntheticParsed, items: subset, collections, siteDir, outDir, templatesDir, siteData, config });
      results.push(result);
    }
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
  generateSearchIndex(outDir, results, collections);
  generateLlms(outDir, results, site);
  generateMcp(outDir, results, site);

  const buildResult = { outputDir: outDir, pages: results, contentFiles, collections, siteData, config, errors, budgets: buildBudgets(outDir, results.length) };
  return pluginHook.runHook('build:after', buildResult);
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
    else {
      let content = fs.readFileSync(s, 'utf8');
      if (s.endsWith('.css')) content = content.replace(/\/\*[\s\S]*?\*\//g, '');
      fs.writeFileSync(d, content);
    }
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
    items: ctx.items,
  });

  // Image optimization: responsive WebP variants + <picture> srcset (skip when no source file)
  let optimizedHtml = html;
  if (filePath) {
    optimizedHtml = await require('./image').optimizeContentImages(html, {
      outDir: ctx.outDir,
      srcDir: ctx.srcDir,
    });
  }

  const outPath = parsed.url === '/' ? path.join(ctx.outDir, 'index.html') : path.join(ctx.outDir, parsed.url.replace(/^\/+/, '').replace(/\/+$/, '') + '/index.html');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, minifyHtml(optimizedHtml));

  return { filePath, outPath, html, slug: parsed.slug, url: parsed.url, lastmod: fm.date || null, description: parsed.description || '' };
}

function minifyHtml(html) {
  // Conservative minification: strip comments and collapse inter-tag whitespace
  return String(html)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .trim();
}

function generateFeed(outDir, posts, site) {
  const baseUrl = site.baseUrl || 'http://localhost:8080';
  const items = posts
    .slice()
    .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
    .map((p) => `    <item>
      <title>${escapeXml(p.title || p.slug)}</title>
      <link>${escapeXml(baseUrl + p.url)}</link>
      <guid isPermaLink="true">${escapeXml(baseUrl + p.url)}</guid>
      <description>${escapeXml(p.excerpt || p.title || '')}</description>
      <pubDate>${new Date(p.date || Date.now()).toUTCString()}</pubDate>
    </item>`)
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(site.title || 'Site')}</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>${escapeXml(site.tagline || '')}</description>
    <language>en-us</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${escapeXml(baseUrl)}/feed.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
  fs.writeFileSync(path.join(outDir, 'feed.xml'), xml);
}

function generateSitemap(outDir, results, site) {
  const baseUrl = site.baseUrl || 'http://localhost:8080';
  const urls = results
    .filter((r) => r.url && r.url !== '/')
    .map((r) => `  <url>
    <loc>${escapeXml(baseUrl + r.url)}</loc>
    ${r.lastmod ? `<lastmod>${escapeXml(r.lastmod)}</lastmod>` : ''}
  </url>`)
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
  <url>
    <loc>${escapeXml(baseUrl)}/</loc>
  </url>
</urlset>
`;
  fs.writeFileSync(path.join(outDir, 'sitemap.xml'), xml);
}

function generateRobots(outDir, site) {
  const baseUrl = site.baseUrl || 'http://localhost:8080';
  const txt = `User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml
`;
  fs.writeFileSync(path.join(outDir, 'robots.txt'), txt);
}

function generateSearchIndex(outDir, results, collections) {
  const entries = [];
  const addEntry = (item) => {
    if (!item || !item.url) return;
    entries.push({
      title: item.title || item.slug || '',
      url: item.url,
      type: collections && item.collection ? item.collection : 'pages',
      date: item.date || null,
      tags: item.tags || [],
      excerpt: item.excerpt || item.description || '',
      content: item.content || '',
    });
  };
  for (const collName of Object.keys(collections || {})) {
    const items = collections[collName];
    if (!Array.isArray(items)) continue;
    for (const item of items) addEntry(item);
  }
  for (const r of results) {
    if (r.url) addEntry({ ...r, content: r.html || '' });
  }
  fs.writeFileSync(path.join(outDir, 'search.json'), JSON.stringify({ version: 1, entries }, null, 2));
}

function generateLlms(outDir, results, site) {
  const baseUrl = site.baseUrl || 'http://localhost:8080';
  const lines = [`# ${site.title || 'PeaPress'}`, '', `Site: ${site.title || 'PeaPress'}`, `Description: ${site.tagline || ''}`, ''];
  lines.push('## Pages');
  for (const r of results) {
    if (!r.url || r.url.includes('/tag/') || r.url.includes('/page/')) continue;
    lines.push(`- [${r.slug || r.url}](${baseUrl}${r.url}): ${r.description || ''}`);
  }
  lines.push('', '## Posts');
  const posts = results.filter((r) => r.url && r.url.includes('/blog/') && !r.url.includes('/page/') && !r.url.includes('/tag/'));
  for (const p of posts) {
    lines.push(`- [${p.slug || p.url}](${baseUrl}${p.url}): ${p.description || p.excerpt || ''}`);
  }
  fs.writeFileSync(path.join(outDir, 'llms.txt'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(outDir, 'llms-full.txt'), lines.join('\n') + '\n');
}

function generateMcp(outDir, results, site) {
  const baseUrl = site.baseUrl || 'http://localhost:8080';
  const pages = results
    .filter((r) => r.url && !r.url.includes('/tag/') && !r.url.includes('/page/'))
    .map((r) => ({
      uri: `site://page/${r.url.replace(/^\/+|\/+$/g, '') || 'home'}`,
      name: r.slug || r.url,
      mimeType: 'text/markdown',
      description: r.description || r.excerpt || '',
    }));
  const mcp = {
    servers: [
      {
        name: 'peapress-site',
        version: '1.0.0',
        description: `Content server for ${site.title || 'PeaPress'}`,
        resources: pages,
        tools: [
          { name: 'search', description: 'Search site content' },
          { name: 'list_pages', description: 'List all pages' },
        ],
      },
    ],
  };
  fs.writeFileSync(path.join(outDir, 'mcp.json'), JSON.stringify(mcp, null, 2) + '\n');
}

function collectFilesRecursive(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFilesRecursive(full, acc);
    else acc.push(full);
  }
  return acc;
}

function buildBudgets(outDir, pageCount) {
  const files = collectFilesRecursive(outDir);
  let totalBytes = 0;
  const fileDetails = [];
  for (const f of files) {
    const stat = fs.statSync(f);
    totalBytes += stat.size;
    fileDetails.push({ path: path.relative(outDir, f), size: stat.size });
  }
  const budgets = { maxPages: 100, maxSizeKB: 25600 };
  const warnings = [];
  if (pageCount > budgets.maxPages) {
    warnings.push(`Page count ${pageCount} exceeds budget of ${budgets.maxPages}`);
  }
  const maxSizeBytes = budgets.maxSizeKB * 1024;
  if (totalBytes > maxSizeBytes) {
    warnings.push(`Total size ${(totalBytes / 1024).toFixed(1)}KB exceeds budget of ${budgets.maxSizeKB}KB`);
  }
  return { pageCount, fileCount: files.length, totalBytes, warnings };
}

function escapeXml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

module.exports = { build, collectContent, copyDir, loadSiteData, findContentDir };
