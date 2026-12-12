/**
 * Local servers: fast static preview + watch-mode dev server
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const net = require('net');
const chokidar = require('chokidar');
const { build, loadSiteData } = require('./builder');
const { loadConfig, resolveBasePath } = require('./config');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function defaultPort() {
  const value = Number(process.env.PEAPRESS_PORT || process.env.PORT || 8080);
  return Number.isInteger(value) && value > 0 && value < 65536 ? value : 8080;
}

/** Use the requested port, or the next free one, so launch never fails on EADDRINUSE. */
function findAvailablePort(startPort = defaultPort()) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', (err) => {
      if (err.code === 'EADDRINUSE' && startPort < 65535) resolve(findAvailablePort(startPort + 1));
      else reject(err);
    });
    probe.listen(startPort, () => probe.close(() => resolve(startPort)));
  });
}

/** The deployment sub-path configured for this site ('' when served from the root). */
async function resolveSiteBasePath(siteDir) {
  try {
    const config = await loadConfig(siteDir);
    const siteData = await loadSiteData(siteDir);
    return resolveBasePath({ ...(config.site || {}), ...(siteData.site || {}) });
  } catch {
    return '';
  }
}

function createStaticHandler(outputDir, basePath = '') {
  return (req, res) => {
    let urlPath;
    try { urlPath = decodeURIComponent(req.url.split('?')[0]); } catch { urlPath = req.url.split('?')[0]; }
    // Mount at the deployment sub-path as well as the root, so previews match production links.
    if (basePath && (urlPath === basePath || urlPath.startsWith(basePath + '/'))) {
      urlPath = urlPath.slice(basePath.length) || '/';
    }
    if (urlPath === '/') urlPath = '/index.html';
    if (urlPath.endsWith('/')) urlPath += 'index.html';

    let filePath = path.join(outputDir, urlPath);
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(outputDir) + path.sep) && resolved !== path.resolve(outputDir)) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      const fallback = path.join(outputDir, urlPath.replace(/\/index\.html$/, ''), 'index.html');
      if (fs.existsSync(fallback) && fs.statSync(fallback).isFile()) filePath = fallback;
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    const notFound = path.join(outputDir, '404', 'index.html');
    if (fs.existsSync(notFound) && fs.statSync(notFound).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      fs.createReadStream(notFound).pipe(res);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  };
}

/** Instant preview server: serves dist/ with no watching and no rebuilding. */
async function startStaticServer({ siteDir = process.cwd(), port } = {}) {
  const outputDir = path.resolve(siteDir, 'dist');
  const basePath = await resolveSiteBasePath(siteDir);
  const requestedPort = port === undefined || port === null ? await findAvailablePort() : Number(port);
  const server = http.createServer(createStaticHandler(outputDir, basePath));
  const actualPort = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, () => resolve(server.address().port));
  });
  return {
    port: actualPort,
    url: `http://localhost:${actualPort}`,
    basePath,
    close: () => server.close(),
  };
}

/** Watch mode: rebuild on changes and serve. */
async function startDevServer({ siteDir = process.cwd(), port, skipInitialBuild = false } = {}) {
  const outputDir = path.resolve(siteDir, 'dist');
  const basePath = await resolveSiteBasePath(siteDir);
  const requestedPort = port === undefined || port === null ? await findAvailablePort() : Number(port);
  const server = http.createServer(createStaticHandler(outputDir, basePath));

  const watchPaths = [
    path.join(siteDir, 'src'),
    path.join(siteDir, 'templates'),
    path.join(siteDir, 'themes'),
    path.join(siteDir, 'config.yaml'),
    path.join(siteDir, 'config.yml'),
    path.join(siteDir, 'peapress.config.json'),
    path.join(siteDir, 'src', '_data'),
    path.join(siteDir, '_data'),
  ].filter((p) => fs.existsSync(p));

  const watcher = chokidar.watch(watchPaths, { ignoreInitial: true, ignored: [/node_modules/, /dist/, /\.git/] });

  const pendingChanges = new Set();
  let timer = null;
  const rebuild = async () => {
    const changed = Array.from(pendingChanges);
    pendingChanges.clear();
    const contentOnly = changed.length > 0 && changed.every((p) => p.includes(`${path.sep}src${path.sep}`) && /\.(md|markdown|txt|html|mdown)$/i.test(p));
    try {
      const result = await build({ siteDir, changedFiles: contentOnly ? changed : undefined });
      console.log(`\x1b[36m→ rebuilt ${result.pages.length} page(s)\x1b[0m`);
    } catch (e) {
      console.error('Rebuild error:', e.message || e);
    }
  };

  watcher.on('all', (_event, p) => {
    if (typeof p === 'string') pendingChanges.add(p);
    clearTimeout(timer);
    timer = setTimeout(rebuild, 150);
  });

  if (!skipInitialBuild) await build({ siteDir });
  const actualPort = await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, () => resolve(server.address().port));
  });
  console.log(`\n  PeaPress dev server: http://localhost:${actualPort}${basePath}/`);
  console.log(`  Watching: ${siteDir}\n`);

  return {
    port: actualPort,
    url: `http://localhost:${actualPort}${basePath}/`,
    basePath,
    close: () => { watcher.close(); server.close(); },
    rebuild,
  };
}

module.exports = { startDevServer, startStaticServer, findAvailablePort, defaultPort, resolveSiteBasePath };
