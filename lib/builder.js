/**
 * Core builder: scans content directories, parses pages, builds collections, renders, writes output
 */
const fs = require('fs');
const path = require('path');

const PACKAGE_ROOT = path.resolve(__dirname, '..');
const CONTENT_DIRS = ['src', 'content', 'pages', 'posts'];
const EXCLUDE_DIRS = ['node_modules', '.git', 'dist', '.cache'];
const COLLECTION_SKIP = ['src', 'content', 'pages', 'posts', '_data', 'templates', 'static', 'assets', 'dist'];

async function build({ siteDir = process.cwd(), outputDir = 'dist', changedFiles, plugins: pluginList, contentDir, configOverride, includeDrafts }) {
  const pluginHook = require('./plugins');
  pluginHook.resetPlugins();
  const srcDir = contentDir || findContentDir(siteDir);
  const outDir = path.resolve(siteDir, outputDir);

  const config = await require('./config').loadConfig(siteDir, { ...(configOverride || {}), includeDrafts: !!includeDrafts || !!(configOverride && configOverride.includeDrafts) });
  const siteData = await loadSiteData(siteDir);
  for (const w of config._warnings || []) console.warn(`⚠️  Config: ${w}`);
  for (const p of config.plugins || []) {
    if (typeof p === 'string') {
      try { pluginHook.registerPlugin(require(path.resolve(siteDir, p))); } catch (e) { console.warn(`⚠️  Plugin failed to load: ${p}`); }
    } else {
      pluginHook.registerPlugin(p);
    }
  }
  await pluginHook.runHook('build:before', { siteDir, outputDir, changedFiles, config });

  const templatesDir = resolveTemplatesDir(siteDir, config);

  const { computeInputHash, readManifest } = require('./manifest');
  const inputHash = computeInputHash(siteDir, config);
  const prevManifest = readManifest(outDir);
  const changedList = Array.isArray(changedFiles) ? changedFiles.map((f) => path.resolve(f)) : [];
  const hasDeleted = changedList.some((f) => !fs.existsSync(f));
  const contentOnlyChange = changedList.length > 0 && !hasDeleted && changedList.every((f) => f.startsWith(path.resolve(srcDir) + path.sep) && /\.(md|markdown|txt|html|mdown)$/i.test(f));
  const inputChanged = !prevManifest || prevManifest.inputHash !== inputHash;
  const fullRebuild = !changedList.length || !contentOnlyChange || inputChanged;

  if (fullRebuild) {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
  fs.mkdirSync(outDir, { recursive: true });
  copyThemeAssets(templatesDir, outDir);

  const contentFiles = await collectContent(srcDir);
  const changedSet = new Set(changedList);
  const parsedPages = [];
  const errors = [];

  for (const file of contentFiles) {
    try {
      let parsed = await require('./parser').parseMarkdownFile(file, siteDir);
      parsed = await pluginHook.runHook('content:afterParse', parsed, { file, siteDir, config }) || parsed;
      if (parsed.draft && !config.includeDrafts) continue; // drafts are excluded from production builds
      parsedPages.push({ filePath: file, parsed });
    } catch (e) {
      errors.push({ file: file, error: e.message });
    }
  }

  const incremental = !fullRebuild && changedSet.size > 0;
  const toRender = incremental
    ? parsedPages.filter((p) => changedSet.has(path.resolve(p.filePath)) || p.parsed.data.template === 'list' || p.parsed.data.list)
    : parsedPages;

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
  const renderSet = incremental ? toRender : parsedPages;
  const renderedPaths = new Set(renderSet.map((p) => path.resolve(p.filePath)));
  for (const { filePath, parsed } of renderSet) {
    const result = await renderAndWrite(filePath, { parsed, collections, siteDir, outDir, templatesDir, siteData, config, srcDir, pluginHook });
    results.push(result);
  }
  if (incremental) {
    for (const { filePath, parsed } of parsedPages) {
      if (renderedPaths.has(path.resolve(filePath))) continue;
      const outPath = outPathForUrl(outDir, parsed.url);
      let html = '';
      try { html = fs.readFileSync(outPath, 'utf8'); } catch {}
      results.push({ filePath, outPath, html, slug: parsed.slug, url: parsed.url, lastmod: parsed.data.date || null, description: parsed.description || parsed.excerpt || '' });
    }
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
    const result = await renderAndWrite(tp.filePath, { parsed: tp.parsed, collections, siteDir, outDir, templatesDir, siteData, config, srcDir, pluginHook });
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
        data: { ...listEntry.parsed.data, title: `${listEntry.parsed.data.title || collName} — Page ${n}`, description: `${listEntry.parsed.data.title || collName} page ${n}`, pagination: { page: n, perPage, total: items.length, totalPages } },
        content: '',
        rawContent: '',
        slug: `page-${n}`,
        url: listUrl.replace(/\/$/, '') + `/page/${n}/`,
        collection: listEntry.parsed.collection,
        draft: false,
        excerpt: '',
        description: `${listEntry.parsed.data.title || collName} page ${n}`,
        categories: [],
      };
      const result = await renderAndWrite(syntheticParsed.filePath, { parsed: syntheticParsed, items: subset, collections, siteDir, outDir, templatesDir, siteData, config, srcDir, pluginHook });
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

  // Built-in 404 page if missing
  if (!results.some((r) => r.url === '/404/')) {
    const notFound = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Page not found"><title>404 - Not Found</title><link rel="stylesheet" href="/theme.css"></head><body><main class="site-content container"><section class="hero"><span class="eyebrow">Error 404</span><h1>Page not found</h1><p>That page does not exist or has moved.</p><div class="hero-actions"><a class="btn" href="/">Go home</a><a class="btn btn-ghost" href="/search/">Search the site</a></div></section></main></body></html>`;
    fs.mkdirSync(path.join(outDir, '404'), { recursive: true });
    fs.writeFileSync(path.join(outDir, '404', 'index.html'), notFound);
  }

  // Generate SEO files: feed.xml, sitemap.xml, robots.txt
  const site = { ...(config.site || {}), ...(siteData.site || {}) };
  generateFeed(outDir, collections.posts || [], site);
  generateSitemap(outDir, results, site);
  generateRobots(outDir, site);
  generateSearchIndex(outDir, results, collections);
  generateLlms(outDir, results, site);
  generateMcp(outDir, results, site);

  generateRedirects(outDir, config.redirects || []);
  require('./manifest').writeManifest(outDir, {
    version: 1,
    builtAt: new Date().toISOString(),
    siteDir,
    theme: config.theme,
    inputHash: inputHash || null,
    incremental: !!incremental,
    pageCount: results.length,
    pages: results.map((p) => ({ url: p.url, outPath: path.relative(outDir, p.outPath), source: p.filePath ? path.relative(siteDir, p.filePath) : null })),
  });

  const buildResult = { outputDir: outDir, pages: results, contentFiles, collections, siteData, config, errors, budgets: buildBudgets(outDir, results.length), incremental };
  const finalResult = await pluginHook.runHook('build:after', buildResult) || buildResult;
  await pluginHook.runHook('build:done', finalResult);
  return finalResult;
}

function findContentDir(siteDir) {
  for (const d of CONTENT_DIRS) {
    const p = path.join(siteDir, d);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
  }
  return path.join(siteDir, 'src');
}

/** Resolve theme templates from the site first, then from the bundled theme catalog. */
function resolveTemplatesDir(siteDir, config) {
  const siteTemplates = path.resolve(siteDir, 'templates');
  const packageTemplates = path.join(PACKAGE_ROOT, 'templates');
  const base = fs.existsSync(siteTemplates) ? siteTemplates : packageTemplates;
  const theme = config.theme && config.theme !== 'default' ? config.theme : null;
  if (!theme) return [base];

  const candidates = [
    path.resolve(siteDir, 'themes', theme, 'templates'),
    path.join(PACKAGE_ROOT, 'themes', theme, 'templates'),
  ].filter((p) => fs.existsSync(p));
  return [...candidates, base];
}

/** Copy the active theme's stylesheet and the shared design-system base into dist/. */
function copyThemeAssets(templatesDir, outDir) {
  const active = Array.isArray(templatesDir) ? templatesDir[0] : templatesDir;
  const baseCss = path.join(PACKAGE_ROOT, 'templates', 'theme.css');
  if (fs.existsSync(baseCss)) fs.copyFileSync(baseCss, path.join(outDir, 'theme-base.css'));
  for (const file of ['theme.css', 'theme.js']) {
    const src = path.join(active, file);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(outDir, file));
  }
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

function outPathForUrl(outDir, url) {
  return url === '/' ? path.join(outDir, 'index.html') : path.join(outDir, String(url).replace(/^\/+/, '').replace(/\/+$/, '') + '/index.html');
}

async function renderAndWrite(filePath, ctx) {
  const { renderPage } = require('./renderer');
  const { parseMarkdownFile } = require('./parser');
  const pluginHook = ctx.pluginHook;

  let parsed = ctx.parsed || (await parseMarkdownFile(filePath));
  if (pluginHook) parsed = await pluginHook.runHook('content:afterParse', parsed, ctx) || parsed;
  const fm = parsed.data || {};

  const siteContext = {
    ...ctx.siteData,
    site: { ...(ctx.config.site || {}), ...(ctx.siteData.site || {}) },
    ...fm,
  };

  let pageCtx = {
    ...ctx,
    ...siteContext,
    parsed,
    collections: ctx.collections,
    template: fm.template,
    templatesDir: ctx.templatesDir,
    items: ctx.items,
  };
  if (pluginHook) pageCtx = await pluginHook.runHook('page:beforeRender', pageCtx, ctx) || pageCtx;

  let html = await renderPage(filePath, pageCtx);
  if (pluginHook) html = await pluginHook.runHook('page:afterRender', html, { ...ctx, parsed }) || html;

  let optimizedHtml = html;
  if (filePath) {
    optimizedHtml = await require('./image').optimizeContentImages(html, {
      outDir: ctx.outDir,
      srcDir: ctx.srcDir,
    });
  }

  const outPath = outPathForUrl(ctx.outDir, parsed.url);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, minifyHtml(optimizedHtml));

  return { filePath, outPath, html: optimizedHtml, slug: parsed.slug, url: parsed.url, lastmod: fm.date || null, description: parsed.description || '' };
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

function generateRedirects(outDir, redirects) {
  if (!redirects) return;
  let lines = [];
  if (Array.isArray(redirects)) {
    for (const r of redirects) {
      if (r && r.from && r.to) lines.push(`${r.from} ${r.to} ${r.status || 301}`);
    }
  } else if (typeof redirects === 'object') {
    for (const [from, to] of Object.entries(redirects)) lines.push(`${from} ${to} 301`);
  }
  if (lines.length) fs.writeFileSync(path.join(outDir, '_redirects'), lines.join('\n') + '\n');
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
  for (const f of files) totalBytes += fs.statSync(f).size;
  const budgets = { maxPages: 100, maxSizeKB: 25600 };
  const warnings = [];
  if (pageCount > budgets.maxPages) warnings.push(`Page count ${pageCount} exceeds budget of ${budgets.maxPages}`);
  const maxSizeBytes = budgets.maxSizeKB * 1024;
  if (totalBytes > maxSizeBytes) warnings.push(`Total size ${(totalBytes / 1024).toFixed(1)}KB exceeds budget of ${budgets.maxSizeKB}KB`);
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
