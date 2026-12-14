/**
 * Core builder: scans content directories, parses pages, builds collections, renders, writes output
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PACKAGE_ROOT = path.resolve(__dirname, '..');
const CONTENT_DIRS = ['src', 'content', 'pages', 'posts'];
const EXCLUDE_DIRS = ['node_modules', '.git', 'dist', '.cache'];
const { findContentDir, loadSiteData, mergedSite } = require('./site');

function loadParseCache(siteDir) {
  const file = path.join(siteDir, '.cache', 'parse-cache.json');
  let entries = {};
  try { entries = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { entries = {}; }
  return { file, entries };
}

const BUILD_CONCURRENCY = 4;

/** Map with bounded concurrency, preserving input order in the output. */
async function mapConcurrent(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, () => worker());
  await Promise.all(workers);
  return out;
}

async function build({ siteDir = process.cwd(), outputDir = 'dist', changedFiles, plugins: pluginList, contentDir, configOverride, includeDrafts, skipImages }) {
  const pluginHook = require('./plugins');
  pluginHook.resetPlugins();
  const srcDir = contentDir || findContentDir(siteDir);
  const outDir = path.resolve(siteDir, outputDir);

  const deployEnv = (process.env.PEAPRESS_ENV || 'production').toLowerCase();
  const config = await require('./config').loadConfig(siteDir, { ...(configOverride || {}), includeDrafts: !!includeDrafts || !!(configOverride && configOverride.includeDrafts) });
  require('./config').applyEnvironment(config, deployEnv);
  if (skipImages) config.images = { ...(config.images || {}), enabled: false };
  const siteData = await loadSiteData(siteDir);
  const site = mergedSite(config, siteData, { env: deployEnv });
  // Shared across pages in this build: one image disk cache load/save and one
  // fingerprint hash cache instead of per-page reloads/rehashes.
  const sharedState = { imageDiskCache: null, fingerprintCache: new Map() };
  for (const w of config._warnings || []) console.warn(`⚠️  Config: ${w}`);
  for (const p of config.plugins || []) {
    if (typeof p === 'string') {
      try {
        // File paths resolve against the site; bare names resolve like npm
        // packages (site node_modules first), so `plugins: [my-plugin]` works.
        let pluginPath = path.resolve(siteDir, p);
        if (!fs.existsSync(pluginPath)) {
          try { pluginPath = require.resolve(p, { paths: [siteDir, PACKAGE_ROOT] }); } catch { /* keep path; require below reports it */ }
        }
        pluginHook.registerPlugin(require(pluginPath));
      } catch (e) { console.warn(`⚠️  Plugin failed to load: ${p} (${e.message})`); }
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
  copyStaticAssetsForFingerprint(siteDir, srcDir, outDir, config);

  const contentFiles = await collectContent(srcDir);
  const changedSet = new Set(changedList);
  const parsedPages = [];
  const errors = [];

  // Content-hash parse cache: reparsing Markdown is the expensive part of a
  // build, so cache parsed pages in .cache/ keyed by path + mtime/size + the
  // parser options that affect output. Plugins still run on cached results.
  const parseOpts = {
    permalinkStyle: config.permalinkStyle,
    languages: site.languages,
    defaultLanguage: site.defaultLanguage || (Array.isArray(site.languages) && site.languages[0]),
  };
  const parseCache = loadParseCache(siteDir);
  const parseCacheKey = JSON.stringify(parseOpts);
  const liveCacheKeys = new Set();

  for (const file of contentFiles) {
    try {
      let parsed = null;
      const stat = fs.statSync(file);
      const cached = parseCache.entries[file];
      if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size && cached.opts === parseCacheKey) {
        parsed = JSON.parse(JSON.stringify(cached.parsed));
      } else {
        parsed = await require('./parser').parseMarkdownFile(file, siteDir, parseOpts);
        parseCache.entries[file] = {
          mtimeMs: stat.mtimeMs,
          size: stat.size,
          opts: parseCacheKey,
          parsed: JSON.parse(JSON.stringify(parsed)),
        };
      }
      liveCacheKeys.add(file);
      parsed = await pluginHook.runHook('content:afterParse', parsed, { file, siteDir, config }) || parsed;
      if (parsed.draft && !config.includeDrafts) continue; // drafts are excluded from production builds
      if (parsed.scheduled && !config.includeDrafts) continue; // scheduled posts publish at their date
      parsedPages.push({ filePath: file, parsed });
    } catch (e) {
      errors.push({ file: file, error: e.message });
    }
  }
  // Prune cache entries for deleted files and persist.
  for (const key of Object.keys(parseCache.entries)) {
    if (!liveCacheKeys.has(key)) delete parseCache.entries[key];
  }
  try {
    fs.mkdirSync(path.dirname(parseCache.file), { recursive: true });
    fs.writeFileSync(parseCache.file, JSON.stringify(parseCache.entries, null, 0));
  } catch {}

  // Two files writing the same URL would silently overwrite each other in dist/.
  // Keep the first (content files are sorted) and report the rest.
  const seenUrls = new Map();
  const uniquePages = [];
  for (const page of parsedPages) {
    const existing = seenUrls.get(page.parsed.url);
    if (existing) {
      errors.push({ file: page.filePath, error: `Duplicate URL "${page.parsed.url}" (already produced by ${path.relative(siteDir, existing)})` });
      continue;
    }
    seenUrls.set(page.parsed.url, page.filePath);
    uniquePages.push(page);
  }
  parsedPages.length = 0;
  parsedPages.push(...uniquePages);

  // i18n: link translations that share a translationKey (same path in every
  // language tree). baseSite is needed for absolute alternate URLs.
  const baseForAlternates = (site.baseUrl || '').replace(/\/$/, '');
  const byKey = new Map();
  for (const { parsed } of parsedPages) {
    const key = parsed.translationKey || parsed.url;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(parsed);
  }
  for (const group of byKey.values()) {
    if (group.length < 2) continue;
    for (const parsed of group) {
      parsed.translations = {};
      for (const other of group) {
        if (other.lang && other.url) parsed.translations[other.lang] = baseForAlternates + other.url;
      }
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
      lang: parsed.lang,
      title: parsed.data.title || parsed.slug,
      date: parsed.data.date || null,
      tags: parsed.data.tags || [],
      content: parsed.content,
      excerpt: parsed.excerpt || parsed.data.excerpt || '',
      collection: coll,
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
  // Pages render independently (collections are already built), so run a
  // bounded pool: image work (sharp) overlaps instead of serializing.
  const rendered = await mapConcurrent(renderSet, BUILD_CONCURRENCY, ({ filePath, parsed }) =>
    renderAndWrite(filePath, { parsed, collections, siteDir, outDir, templatesDir, siteData, config, site, sharedState, srcDir, pluginHook }));
  results.push(...rendered);
  if (incremental) {
    for (const { filePath, parsed } of parsedPages) {
      if (renderedPaths.has(path.resolve(filePath))) continue;
      const outPath = outPathForUrl(outDir, parsed.url);
      let html = '';
      try { html = fs.readFileSync(outPath, 'utf8'); } catch {}
      results.push({
        filePath,
        outPath,
        html,
        slug: parsed.slug,
        url: parsed.url,
        title: parsed.data.title || parsed.slug,
        collection: parsed.collection,
        rawContent: parsed.rawContent || '',
        lastmod: parsed.data.date || fileLastmod(filePath),
        description: parsed.description || parsed.excerpt || '',
      });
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
  const renderedTags = await mapConcurrent(tagPages, BUILD_CONCURRENCY, (tp) =>
    renderAndWrite(tp.filePath, { parsed: tp.parsed, collections, siteDir, outDir, templatesDir, siteData, config, site, sharedState, srcDir, pluginHook }));
  results.push(...renderedTags);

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
      const result = await renderAndWrite(syntheticParsed.filePath, { parsed: syntheticParsed, items: subset, collections, siteDir, outDir, templatesDir, siteData, config, site, sharedState, srcDir, pluginHook });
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

  // Built-in 404 page if missing: render templates/404.njk when available,
  // otherwise a standalone hero page. Written to both 404/index.html (pretty
  // URLs) and 404.html (what most hosts expect at the root).
  if (!results.some((r) => r.url === '/404/')) {
    let notFound = null;
    try {
      const synthetic404 = {
        filePath: null,
        data: { title: 'Page not found', template: '404', description: 'Page not found' },
        content: '',
        rawContent: '',
        slug: '404',
        url: '/404/',
        collection: 'pages',
        draft: false,
        excerpt: '',
        description: 'Page not found',
        categories: [],
      };
      const rendered = await renderAndWrite(null, { parsed: synthetic404, collections, siteDir, outDir, templatesDir, siteData, config, site, sharedState, srcDir, pluginHook });
      notFound = fs.readFileSync(rendered.outPath, 'utf8');
      results.push(rendered);
    } catch {
      notFound = null;
    }
    if (!notFound) {
      notFound = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Page not found"><title>404 - Not Found</title><link rel="stylesheet" href="${site.basePath}/theme.css"></head><body><main class="site-content container"><section class="hero"><span class="eyebrow">Error 404</span><h1>Page not found</h1><p>That page does not exist or has moved.</p><div class="hero-actions"><a class="btn" href="${site.basePath}/">Go home</a><a class="btn btn-ghost" href="${site.basePath}/search/">Search the site</a></div></section></main></body></html>`;
    }
    fs.mkdirSync(path.join(outDir, '404'), { recursive: true });
    fs.writeFileSync(path.join(outDir, '404', 'index.html'), notFound);
    fs.writeFileSync(path.join(outDir, '404.html'), notFound);
  }

  // Generate SEO files: feed.xml, sitemap.xml, robots.txt
  const feedCollections = ['posts', 'blog', 'articles', 'news'];
  const feedPosts = feedCollections.flatMap((name) => collections[name] || []);
  generateFeed(outDir, feedPosts, site);
  // Per-language feeds for every non-default language that has posts.
  const knownLanguages = Array.isArray(site.languages) && site.languages.length ? site.languages : ['en'];
  const defaultLang = String(site.defaultLanguage || knownLanguages[0]).toLowerCase();
  for (const lang of knownLanguages) {
    const code = String(lang).toLowerCase();
    if (code === defaultLang) continue;
    const localized = feedPosts.filter((p) => String(p.lang || defaultLang).toLowerCase() === code);
    if (localized.length) generateFeed(outDir, localized, site, code);
  }
  generateSitemap(outDir, results, site);
  generateRobots(outDir, site);

  const redirectRules = require('./redirects').normalizeRedirects(config.redirects || []);
  for (const w of require('./redirects').validateRedirects(redirectRules, results.map((r) => r.url).filter(Boolean))) {
    console.warn(`⚠️  Redirect: ${w}`);
  }
  generateSearchIndex(outDir, results, collections);
  generateLlms(outDir, results, site);
  generateMcp(outDir, results, site);

  // In incremental mode, remove outputs that no longer correspond to a page (deleted or now-draft content).
  if (incremental && prevManifest && Array.isArray(prevManifest.pages)) {
    const currentOutputs = new Set(results.map((r) => path.resolve(r.outPath)));
    for (const page of prevManifest.pages) {
      if (!page.outPath) continue;
      const abs = path.resolve(outDir, page.outPath);
      if (!currentOutputs.has(abs) && fs.existsSync(abs)) fs.rmSync(abs, { force: true });
    }
  }

  generateRedirects(outDir, redirectRules, site.basePath);
  if (sharedState.imageDiskCache) {
    try { require('./image').saveImageCache(path.join(siteDir, '.cache'), sharedState.imageDiskCache); } catch {}
  }
  fingerprintAssets(outDir, results, site, config);
  writeBuildReport(outDir, { siteDir, outDir, config, results, errors, deployEnv, site });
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

  const buildResult = { outputDir: outDir, pages: results, contentFiles, collections, siteData, config, errors, budgets: buildBudgets(outDir, results.length, config.budgets), incremental };
  const finalResult = await pluginHook.runHook('build:after', buildResult) || buildResult;
  await pluginHook.runHook('build:done', finalResult);
  return finalResult;
}

/** Resolve theme templates from the site first, then from the bundled theme catalog. */
function resolveTemplatesDir(siteDir, config) {
  const siteTemplates = path.resolve(siteDir, 'templates');
  const packageTemplates = path.join(PACKAGE_ROOT, 'templates');
  const base = fs.existsSync(siteTemplates) ? siteTemplates : packageTemplates;
  // Sanitize before using the theme in a filesystem path: config values must
  // never be able to escape the themes/ directory.
  const theme = config.theme && config.theme !== 'default' ? require('./themes').safeThemeName(config.theme) : null;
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
    if (!fs.existsSync(src)) continue;
    if (file.endsWith('.css')) {
      // Themes live next to theme-base.css in dist/, so a root-absolute import
      // breaks when the site is deployed under a sub-path.
      const css = fs.readFileSync(src, 'utf8').replace(/url\(\s*(['"]?)\/theme-base\.css\1\s*\)/g, "url('theme-base.css')");
      fs.writeFileSync(path.join(outDir, file), css);
    } else {
      fs.copyFileSync(src, path.join(outDir, file));
    }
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

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (EXCLUDE_DIRS.includes(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(s, d);
    } else if (s.endsWith('.css')) {
      const content = fs.readFileSync(s, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      fs.writeFileSync(d, content);
    } else {
      // Copy bytes as-is: static/ can contain images, fonts, PDFs…
      fs.copyFileSync(s, d);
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

  const hadParsed = !!ctx.parsed;
  let parsed = ctx.parsed || (await parseMarkdownFile(filePath, ctx.siteDir, {
    permalinkStyle: ctx.config && ctx.config.permalinkStyle,
    languages: ctx.site && ctx.site.languages,
    defaultLanguage: ctx.site && (ctx.site.defaultLanguage || (Array.isArray(ctx.site.languages) && ctx.site.languages[0])),
  }));
  // content:afterParse already ran in the parse loop for real files; only run
  // it here for pages parsed on demand and synthetic (tag/pagination) pages.
  if (pluginHook && !hadParsed) parsed = await pluginHook.runHook('content:afterParse', parsed, ctx) || parsed;
  const fm = parsed.data || {};

  const resolvedSite = ctx.site || mergedSite(ctx.config, ctx.siteData);
  const siteContext = {
    ...ctx.siteData,
    site: resolvedSite,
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
    assetManifest: ctx.assetManifest || {},
  };
  if (pluginHook) pageCtx = await pluginHook.runHook('page:beforeRender', pageCtx, ctx) || pageCtx;

  let html = await renderPage(filePath, pageCtx);
  if (pluginHook) html = await pluginHook.runHook('page:afterRender', html, { ...ctx, parsed }) || html;

  const imageConfig = ctx.config.images || {};
  let optimizedHtml = html;
  if (filePath && imageConfig.enabled !== false) {
    const imageModule = require('./image');
    const shared = ctx.sharedState || (ctx.sharedState = {});
    if (!shared.imageDiskCache) {
      shared.imageDiskCache = imageModule.loadImageCache(path.join(ctx.siteDir, '.cache'), imageConfig.cacheMaxAgeDays);
    }
    optimizedHtml = await imageModule.optimizeContentImages(html, {
      outDir: ctx.outDir,
      srcDir: ctx.srcDir,
      cacheDir: path.join(ctx.siteDir, '.cache'),
      maxAgeDays: imageConfig.cacheMaxAgeDays,
      diskCache: shared.imageDiskCache,
      persistCache: false,
    });
  }

  // Images are already content-managed (responsive variants in assets/img);
  // fingerprint only CSS/JS so <img> references stay stable.
  const assetPass = fingerprintPageAssets(optimizedHtml, ctx);
  optimizedHtml = assetPass.html;

  const outPath = outPathForUrl(ctx.outDir, parsed.url);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const minified = minifyHtml(optimizedHtml);
  // Skip rewriting byte-identical pages: preserves mtimes for deploy sync
  // tools and avoids touching files nothing changed in.
  let existing = null;
  try { existing = fs.readFileSync(outPath, 'utf8'); } catch {}
  if (existing !== minified) fs.writeFileSync(outPath, minified);
  if (assetPass.assets && Object.keys(assetPass.assets).length) {
    if (!ctx.assetManifest) ctx.assetManifest = {};
    Object.assign(ctx.assetManifest, assetPass.assets);
  }

  return {
    filePath,
    outPath,
    html: optimizedHtml,
    assetManifest: assetPass.assets || {},
    slug: parsed.slug,
    url: parsed.url,
    title: fm.title || parsed.slug,
    collection: parsed.collection,
    rawContent: parsed.rawContent || '',
    lastmod: fm.date || fileLastmod(filePath),
    description: parsed.description || '',
  };
}

/** Rewrite local CSS/JS references to content-hashed filenames and record the mapping. */
function fingerprintPageAssets(html, ctx) {
  const config = ctx.config || {};
  if (config.assets && config.assets.fingerprint === false) return { html, assets: {} };
  const basePath = ctx.site ? ctx.site.basePath : mergedSite(config, ctx.siteData).basePath;
  const outDir = ctx.outDir;
  const assets = {};
  // Shared across pages in one build so each asset is hashed once, not per page.
  const seen = (ctx.sharedState && ctx.sharedState.fingerprintCache) || new Map();

  const hashedUrl = (url) => {
    const hit = seen.get(url);
    if (hit) {
      if (hit.rel) assets[hit.rel] = hit.hashedRel;
      return hit.result;
    }
    const miss = (result) => { seen.set(url, { result }); return result; };
    let clean = url.split('?')[0];
    if (basePath && clean.startsWith(basePath + '/')) clean = clean.slice(basePath.length);
    if (!clean.startsWith('/')) return miss(url);
    const rel = clean.replace(/^\/+/, '');
    const abs = path.join(outDir, rel);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return miss(url);
    if (/\.[a-f0-9]{8}\.(css|js)$/.test(rel)) return miss(url);
    const ext = path.extname(rel).toLowerCase();
    if (ext !== '.css' && ext !== '.js') {
      // Other local assets (images, fonts…): prefix the deployment base path
      // so root-absolute references in content work under a sub-path.
      if (basePath) return miss(`${basePath}/${rel}`);
      return miss(url);
    }
    const hash = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex').slice(0, 8);
    const dir = path.dirname(rel);
    const file = `${path.basename(rel, ext)}.${hash}${ext}`;
    const hashedRel = dir === '.' ? file : `${dir}/${file}`;
    const hashedAbs = path.join(outDir, hashedRel);
    if (!fs.existsSync(hashedAbs)) fs.copyFileSync(abs, hashedAbs);
    assets[rel] = hashedRel;
    const result = `${basePath}/${hashedRel}`;
    seen.set(url, { result, rel, hashedRel });
    return result;
  };

  const rewritten = String(html).replace(/\b(href|src)=(["'])([^"']+)\2/g, (m, attr, quote, url) => {
    if (/^(https?:|\/\/|#|data:|mailto:)/i.test(url)) return m;
    const next = hashedUrl(url);
    return next === url ? m : `${attr}=${quote}${next}${quote}`;
  });
  return { html: rewritten, assets };
}

function fingerprintAssets(outDir, results, site, config) {
  // Collect the mapping built during rendering. Result html is already
  // rewritten to hashed names, so an un-hashed reference here is a leftover
  // (e.g. from incremental reuse) and should be hashed now.
  const entries = {};
  for (const result of results || []) {
    const manifest = result.assetManifest || {};
    for (const [rel, hashedRel] of Object.entries(manifest)) {
      const hashedAbs = path.join(outDir, hashedRel);
      const sourceAbs = path.join(outDir, rel);
      if (!fs.existsSync(hashedAbs) && fs.existsSync(sourceAbs)) fs.copyFileSync(sourceAbs, hashedAbs);
      if (fs.existsSync(hashedAbs)) entries[rel] = hashedRel;
    }
  }
  if (Object.keys(entries).length) {
    fs.writeFileSync(path.join(outDir, 'assets.json'), JSON.stringify({ version: 1, assets: entries }, null, 2) + '\n');
  }
}

function minifyHtml(html) {
  // Conservative minification: strip comments and collapse only newline indentation
  // between tags. Single spaces are kept so inline elements (links, spans) don't
  // lose their word separation.
  return String(html)
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
    .replace(/>[ \t]*\r?\n[ \t]*</g, '><')
    .trim();
}

/**
 * Static assets referenced from content must exist in dist/ before pages
 * render, so fingerprinting (and base-path prefixing) can see them. Copies
 * every file; the later static copy pass is idempotent.
 */
function copyStaticAssetsForFingerprint(siteDir, srcDir, outDir, config) {
  if (config.assets && config.assets.fingerprint === false) return;
  const staticSrc = fs.existsSync(path.join(srcDir, 'assets'))
    ? path.join(srcDir, 'assets')
    : fs.existsSync(path.join(siteDir, 'static'))
      ? path.join(siteDir, 'static')
      : null;
  if (!staticSrc) return;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (EXCLUDE_DIRS.includes(entry.name) || entry.name.startsWith('.')) continue;
      const src = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(src); continue; }
      const rel = path.relative(staticSrc, src);
      const dest = path.join(outDir, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);
    }
  };
  walk(staticSrc);
}

function fileLastmod(filePath) {
  if (!filePath) return null;
  try { return fs.statSync(filePath).mtime.toISOString().split('T')[0]; } catch { return null; }
}

function generateFeed(outDir, posts, site, langOverride) {
  const baseUrl = site.baseUrl || 'http://localhost:8080';
  const language = langOverride || site.lang || (Array.isArray(site.languages) && site.languages[0]) || 'en';
  const feedPath = langOverride ? `${String(langOverride).toLowerCase()}/feed.xml` : 'feed.xml';
  const feedUrl = `${baseUrl}/${feedPath}`;
  const seen = new Set();
  const items = posts
    .filter((p) => p && p.url && !seen.has(p.url) && seen.add(p.url))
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
    <language>${escapeXml(language)}</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
  const dest = path.join(outDir, feedPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, xml);
}

function generateSitemap(outDir, results, site) {
  const baseUrl = site.baseUrl || 'http://localhost:8080';
  const urls = results
    .filter((r) => r.url && r.url !== '/' && r.url !== '/404/')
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
  // Preview and development builds must stay out of search indexes.
  const noindex = site.env && site.env !== 'production';
  const lines = noindex
    ? ['User-agent: *', 'Disallow: /', '']
    : ['User-agent: *', 'Allow: /', '', `Sitemap: ${baseUrl}/sitemap.xml`, ''];
  fs.writeFileSync(path.join(outDir, 'robots.txt'), lines.join('\n'));
}

function writeBuildReport(outDir, { siteDir, config, results, errors, deployEnv, site }) {
  try {
    const budgets = buildBudgets(outDir, results.length, config.budgets);
    let imageBytes = 0;
    const imgDir = path.join(outDir, 'assets', 'img');
    if (fs.existsSync(imgDir)) {
      for (const f of collectFilesRecursive(imgDir)) imageBytes += fs.statSync(f).size;
    }
    const report = {
      version: 1,
      builtAt: new Date().toISOString(),
      env: deployEnv || 'production',
      basePath: site.basePath || '',
      pages: results.length,
      files: budgets.fileCount,
      totalBytes: budgets.totalBytes,
      imageBytes,
      errors: (errors || []).length,
      budgets,
      redirectWarnings: [],
    };
    fs.writeFileSync(path.join(outDir, '.peapress-report.json'), JSON.stringify(report, null, 2) + '\n');
  } catch {}
}

function generateRedirects(outDir, redirects, basePath = '') {
  const rules = Array.isArray(redirects) ? redirects : require('./redirects').normalizeRedirects(redirects);
  if (!rules.length) return;
  const lines = require('./redirects').toRedirectLines(rules, basePath);
  fs.writeFileSync(path.join(outDir, '_redirects'), lines.join('\n') + '\n');
}

function generateSearchIndex(outDir, results, collections) {
  const entries = [];
  const seen = new Set();
  const addEntry = (item) => {
    if (!item || !item.url || seen.has(item.url)) return;
    if (item.url.includes('/tag/') || item.url.includes('/page/') || item.url === '/404/') return; // navigational duplicates
    seen.add(item.url);
    entries.push({
      title: item.title || item.slug || '',
      url: item.url,
      type: item.collection || 'pages',
      date: item.date || null,
      tags: Array.isArray(item.tags) ? item.tags : [],
      excerpt: item.excerpt || item.description || '',
      content: plainText(item.content || '').slice(0, 4000),
    });
  };
  for (const collName of Object.keys(collections || {})) {
    const items = collections[collName];
    if (!Array.isArray(items)) continue;
    for (const item of items) addEntry(item);
  }
  for (const r of results) {
    if (r.url) addEntry({ ...r, content: r.rawContent || '' });
  }
  fs.writeFileSync(path.join(outDir, 'search.json'), JSON.stringify({ version: 1, entries }, null, 2));
}

/** Reduce HTML/Markdown to compact plain text for search + agent indexes. */
function plainText(value) {
  return String(value || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[#*_>`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function generateLlms(outDir, results, site) {
  const baseUrl = site.baseUrl || 'http://localhost:8080';
  const pages = results.filter((r) => r.url && r.collection !== 'tags' && !r.url.includes('/page/') && r.url !== '/404/');
  const lines = [`# ${site.title || 'PeaPress'}`, '', `> ${site.tagline || ''}`, '', `Site: ${baseUrl}`, ''];
  lines.push('## Pages');
  for (const r of pages) {
    lines.push(`- [${r.title || r.slug || r.url}](${baseUrl}${r.url}): ${r.description || ''}`);
  }
  fs.writeFileSync(path.join(outDir, 'llms.txt'), lines.join('\n') + '\n');

  const full = [`# ${site.title || 'PeaPress'}`, '', `> ${site.tagline || ''}`, '', `Full content export of ${baseUrl}`, ''];
  const seen = new Set();
  for (const r of pages) {
    if (!r.url || seen.has(r.url)) continue;
    seen.add(r.url);
    const body = String(r.rawContent || '').trim();
    if (!body) continue;
    full.push(`## ${r.title || r.slug || r.url}`, '', `URL: ${baseUrl}${r.url}`, '', body, '', '---', '');
  }
  fs.writeFileSync(path.join(outDir, 'llms-full.txt'), full.join('\n'));
}

function generateMcp(outDir, results, site) {
  const baseUrl = site.baseUrl || 'http://localhost:8080';
  const pages = results
    .filter((r) => r.url && !r.url.includes('/tag/') && !r.url.includes('/page/') && r.url !== '/404/')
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
        version: '2.0.0',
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

function buildBudgets(outDir, pageCount, configured) {
  const files = collectFilesRecursive(outDir);
  let totalBytes = 0;
  for (const f of files) totalBytes += fs.statSync(f).size;
  const budgets = { maxPages: 100, maxSizeKB: 25600, ...(configured || {}) };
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
