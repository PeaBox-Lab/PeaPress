#!/usr/bin/env node
/**
 * Visual QA screenshots for PeaPress (not a runtime dependency).
 *
 * Prereqs:  npm i -D playwright && npx playwright install firefox
 * Usage:
 *   node tools/screenshots.js            demo site pages → screenshots/
 *   node tools/screenshots.js --themes   per-theme builds → screenshots/themes/ + static/theme-previews/
 *   node tools/screenshots.js --docs     docs site pages → screenshots/
 *
 * Serves builds locally (no Docker needed) and drives Firefox via Playwright.
 * Lazy images are scrolled into view first so full-page captures are complete.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');

let firefox;
try {
  ({ firefox } = require('playwright'));
} catch {
  console.error('playwright is not installed. Run:\n  npm i -D playwright\n  npx playwright install firefox');
  process.exit(2);
}

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

function serve(dir, port) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = decodeURIComponent(req.url.split('?')[0]);
      if (urlPath.endsWith('/')) urlPath += 'index.html';
      const file = path.join(dir, urlPath);
      if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      } else { res.writeHead(404); res.end('not found'); }
    });
    server.listen(port, () => resolve(server));
  });
}

async function shoot(browser, base, pages, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const [name, url, opts = {}] of pages) {
    const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(base + url, { waitUntil: 'networkidle', timeout: 30000 });
    await page.evaluate(async () => {
      const step = Math.max(300, Math.floor(window.innerHeight / 2));
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: !opts.viewportOnly });
    console.log('shot', name);
    await ctx.close();
  }
}

const DEMO_PAGES = [
  ['01-home', '/'],
  ['02-blog-list', '/blog/'],
  ['03-post', '/blog/hello-world/'],
  ['04-tag', '/tag/demo/'],
  ['05-search', '/search/?q=hello'],
  ['06-contact', '/contact/'],
  ['07-about', '/about/'],
  ['08-404', '/nope/'],
  ['09-home-mobile', '/', { viewport: { width: 390, height: 844 } }],
  ['10-post-mobile', '/blog/hello-world/', { viewport: { width: 390, height: 844 } }],
  ['11-islands', '/islands/'],
  ['14-themes-showcase', '/themes/'],
];

const DOCS_PAGES = [
  ['12-docs-home', '/'],
  ['13-docs-guide', '/guide/'],
];

async function demo() {
  const { build } = require('../lib/builder');
  await build({ siteDir: ROOT });
  const server = await serve(path.join(ROOT, 'dist'), 18080);
  const browser = await firefox.launch();
  try { await shoot(browser, 'http://localhost:18080', DEMO_PAGES, path.join(ROOT, 'screenshots')); }
  finally { await browser.close(); server.close(); }
}

async function docs() {
  const { build } = require('../lib/builder');
  await build({ siteDir: path.join(ROOT, 'docs') });
  const server = await serve(path.join(ROOT, 'docs', 'dist'), 18081);
  const browser = await firefox.launch();
  try { await shoot(browser, 'http://localhost:18081', DOCS_PAGES, path.join(ROOT, 'screenshots')); }
  finally { await browser.close(); server.close(); }
}

async function themes() {
  const { build } = require('../lib/builder');
  let sharp = null;
  try { sharp = require('sharp'); } catch { /* previews stay PNGs without sharp */ }
  const THEMES = ['default', 'clean', 'aurora', 'midnight', 'editorial', 'docs', 'portfolio', 'sunset', 'ocean', 'forest', 'paper', 'graphite'];
  const shotsDir = path.join(ROOT, 'screenshots', 'themes');
  const previewsDir = path.join(ROOT, 'static', 'theme-previews');
  fs.mkdirSync(shotsDir, { recursive: true });
  fs.mkdirSync(previewsDir, { recursive: true });
  const browser = await firefox.launch();
  try {
    for (const theme of THEMES) {
      const outDir = path.join(ROOT, '.cache', 'theme-builds', theme);
      await build({ siteDir: ROOT, outputDir: outDir, configOverride: { theme } });
      const server = await serve(outDir, 18082);
      try {
        await shoot(browser, 'http://localhost:18082', [
          [`${theme}-home`, '/', { viewportOnly: true }],
          [`${theme}-post`, '/blog/hello-world/', { viewportOnly: true }],
        ], shotsDir);
        const homeShot = path.join(shotsDir, `${theme}-home.png`);
        if (sharp) {
          await sharp(homeShot).resize({ width: 880 }).jpeg({ quality: 80 }).toFile(path.join(previewsDir, `${theme}.jpg`));
        }
      } finally { server.close(); }
    }
  } finally { await browser.close(); }
}

(async () => {
  const mode = process.argv[2] || '--demo';
  if (mode === '--themes') await themes();
  else if (mode === '--docs') await docs();
  else if (mode === '--demo') await demo();
  else { console.error('Usage: node tools/screenshots.js [--demo|--docs|--themes]'); process.exit(2); }
})().catch((e) => { console.error(e); process.exit(1); });
