/**
 * Dev server: watch content/templates and rebuild + serve
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');
const { build } = require('./builder');

async function startDevServer({ siteDir = process.cwd(), port = 8080 } = {}) {
  const outputDir = path.resolve(siteDir, 'dist');

  const serve = (req, res) => {
    let urlPath = req.url.split('?')[0];
    if (urlPath === '/') urlPath = '/index.html';
    const filePath = path.join(outputDir, urlPath);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath);
      const mime = ext === '.html' ? 'text/html' : ext === '.css' ? 'text/css' : ext === '.js' ? 'application/javascript' : 'text/plain';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  };

  const mimeTypes = { '.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.xml':'application/xml','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2' };
  const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split('?')[0]);
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    let filePath = path.join(outputDir, urlPath);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      const fallback = path.join(outputDir, urlPath.replace(/\/index\.html$/, ''), 'index.html');
      if (fs.existsSync(fallback)) filePath = fallback;
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } else {
      const notFound = path.join(outputDir, '404', 'index.html');
      if (fs.existsSync(notFound)) { res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); fs.createReadStream(notFound).pipe(res); }
      else { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); }
    }
  });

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

  await build({ siteDir });
  await new Promise((resolve) => server.listen(port, resolve));
  console.log(`\n  PeaPress dev server: http://localhost:${port}`);
  console.log(`  Watching: ${siteDir}\n`);

  return { close: () => { watcher.close(); server.close(); }, rebuild };
}

module.exports = { startDevServer };
