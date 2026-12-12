/**
 * One-click launcher: install on first run, build only when needed, serve, open the browser.
 * Used by start.bat / start.sh and by `npm start`.
 */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const PACKAGE_ROOT = path.resolve(__dirname, '..');
const REQUIRED_MODULES = ['gray-matter', 'markdown-it', 'nunjucks', 'chokidar', 'sharp', 'js-yaml', '@modelcontextprotocol/sdk'];
const WATCH_DIRS = ['src', 'content', 'pages', 'posts', 'templates', 'themes', 'static', 'assets', 'plugins'];
const WATCH_FILES = ['config.yaml', 'config.yml', 'peapress.config.json', 'site.yaml', 'sites.yaml', 'package.json'];

function dependenciesInstalled() {
  return REQUIRED_MODULES.every((name) => {
    try { require.resolve(name, { paths: [PACKAGE_ROOT] }); return true; }
    catch { return false; }
  });
}

/** First run only: fast, quiet npm install with the lockfile/cache. */
function ensureDependencies() {
  if (dependenciesInstalled()) return false;
  console.log('First run: installing PeaPress dependencies (this happens only once)...');
  const args = ['install', '--no-audit', '--no-fund', '--prefer-offline'];
  const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const result = fs.existsSync(npmCli)
    ? spawnSync(process.execPath, [npmCli, ...args], { cwd: PACKAGE_ROOT, stdio: 'inherit' })
    : spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, {
        cwd: PACKAGE_ROOT,
        stdio: 'inherit',
        shell: process.platform === 'win32',
      });
  if (result.error || result.status !== 0) {
    throw new Error('Could not install dependencies. Check your internet connection and try again.');
  }
  console.log('Dependencies ready.\n');
  return true;
}

function isFileNewerThan(dirOrFile, mtimeMs) {
  if (!fs.existsSync(dirOrFile)) return false;
  const stack = [dirOrFile];
  while (stack.length) {
    const current = stack.pop();
    const stat = fs.statSync(current);
    if (stat.mtimeMs > mtimeMs) return true;
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        if (['node_modules', '.git', 'dist', '.cache'].includes(entry.name)) continue;
        stack.push(path.join(current, entry.name));
      }
    }
  }
  return false;
}

/** Skip rebuilding when dist/ is already up to date: this is what makes relaunch instant. */
function isBuildFresh(siteDir) {
  if (process.env.PEAPRESS_FORCE_BUILD === '1') return false;
  const indexHtml = path.join(siteDir, 'dist', 'index.html');
  if (!fs.existsSync(indexHtml)) return false;
  if (!fs.existsSync(path.join(siteDir, 'dist', '.peapress-manifest.json'))) return false;
  const builtAt = fs.statSync(indexHtml).mtimeMs;
  for (const dir of WATCH_DIRS) {
    if (isFileNewerThan(path.join(siteDir, dir), builtAt)) return false;
  }
  for (const file of WATCH_FILES) {
    if (isFileNewerThan(path.join(siteDir, file), builtAt)) return false;
  }
  return true;
}

async function runBuild(siteDir) {
  const { build } = require('./builder');
  const result = await build({ siteDir });
  if (result.errors && result.errors.length) {
    console.log(`⚠️  ${result.errors.length} content error(s):`);
    for (const e of result.errors) console.log(`  - ${path.relative(siteDir, e.file)}: ${e.error}`);
  }
  console.log(`Built ${result.pages.length} page(s) into dist/`);
  return result;
}

function openBrowser(url) {
  if (process.env.PEAPRESS_NO_BROWSER === '1' || process.env.NO_BROWSER === '1') return;
  let command;
  let args;
  if (process.platform === 'win32') {
    command = 'cmd';
    args = ['/c', 'start', '""', url];
  } else if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else {
    command = 'xdg-open';
    args = [url];
  }
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
  } catch { /* Headless machine: URL is printed below. */ }
}

/**
 * @param {object} options
 * @param {string} [options.siteDir] project directory
 * @param {boolean} [options.dev] watch mode instead of instant preview
 * @param {boolean} [options.noBrowser] do not open a browser window
 * @param {boolean} [options.setupOnly] install + build, without starting a server
 */
async function start({ siteDir = process.cwd(), dev = false, noBrowser = false, setupOnly = false, port } = {}) {
  ensureDependencies();

  if (setupOnly) {
    await runBuild(siteDir);
    console.log('\nSetup complete. Run start.bat (Windows) or ./start.sh (Linux/macOS) to open your site.\n');
    return;
  }

  if (dev || !isBuildFresh(siteDir)) {
    await runBuild(siteDir);
  } else {
    console.log('dist/ is up to date - starting instantly (no rebuild).');
  }

  const { startStaticServer, startDevServer, findAvailablePort } = require('./dev-server');
  const requestedPort = port === undefined || port === null ? await findAvailablePort() : Number(port);
  const server = dev
    ? await startDevServer({ siteDir, port: requestedPort, skipInitialBuild: true })
    : await startStaticServer({ siteDir, port: requestedPort });

  console.log(`\n  Your website is ready: \x1b[36m${server.url}\x1b[0m`);
  console.log('  Press Ctrl+C to stop.\n');
  if (!noBrowser) openBrowser(server.url);
  return server;
}

module.exports = { start, ensureDependencies, isBuildFresh };
