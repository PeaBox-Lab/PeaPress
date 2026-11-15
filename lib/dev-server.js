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

  const server = http.createServer((req, res) => {
    // support clean urls like /blog/hello-world -> /blog/hello-world/index.html
    let urlPath = req.url.split('?')[0];
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    if (fs.existsSync(path.join(outputDir, urlPath)) && fs.statSync(path.join(outputDir, urlPath)).isFile()) {
      const ext = path.extname(path.join(outputDir, urlPath));
      const mime = ext === '.html' ? 'text/html' : ext === '.css' ? 'text/css' : ext === '.js' ? 'application/javascript' : 'text/plain';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(path.join(outputDir, urlPath)).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  const watcher = chokidar.watch(
    [path.join(siteDir, 'src'), path.join(siteDir, 'templates'), path.join(siteDir, 'config.yaml'), path.join(siteDir, '_data')],
    { ignoreInitial: true, ignored: [/node_modules/, /dist/, /\.git/] }
  );

  const pendingChanges = new Set();
  const contentRoot = path.join(siteDir, 'src');
  watcher.on('all', (event, p) => {
    if (typeof p === 'string') pendingChanges.add(p);
  });

  const rebuild = async () => {
    const changed = Array.from(pendingChanges).filter((p) => p.startsWith(contentRoot));
    pendingChanges.clear();
    try {
      const result = await build({ siteDir, changedFiles: changed });
      console.log(`\x1b[36m→ rebuilt ${result.pages.length} page(s)\x1b[0m`);
    } catch (e) {
      console.error('Rebuild error:', e);
    }
  };

  await new Promise((resolve) => server.listen(port, resolve));
  console.log(`\n  Dev server running at http://localhost:${port}`);
  console.log(`  Watching ${siteDir}\n`);

  return {
    close: () => server.close(),
    rebuild,
  };
}

module.exports = { startDevServer };
