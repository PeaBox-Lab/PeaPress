#!/usr/bin/env node
/**
 * PeaPress CLI
 * Usage:
 *   peapress build [siteDir]    - Build the static site
 *   peapress dev [siteDir]      - Watch mode + dev server
 *   peapress new <name> [collection] - Create a new content page
 */
const fs = require('fs');
const path = require('path');
const { build } = require('./lib/builder');
const { loadConfig } = require('./lib/config');

const HELP = `
PeaPress - A simple static site generator (like Grav, Astro, Eleventy)

Usage:
  peapress build [siteDir]     Build the site into dist/
  peapress dev [siteDir]       Watch src/ and rebuild + serve
  peapress new <name> [collection]  Create a new content page

Commands:
  build    Render all content into static HTML
  dev      Rebuild on change and serve locally
  new      Scaffold a new content file

Examples:
  peapress build
  peapress dev
  peapress new blog/my-post posts
`;

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  const siteDir = path.resolve(args[1] || process.cwd());

  if (command === '--help' || command === '-h' || command === 'help') {
    console.log(HELP);
    return;
  }

  if (command === 'new') {
    const name = args[1];
    const collection = args[2] || 'pages';
    const siteDir = process.cwd();
    if (!name) {
      console.error('Usage: peapress new <name> [collection]');
      process.exit(1);
    }
    const fileName = name.replace(/^\/+|\/+$/g, '');
    const contentDir = findContentDirForNew(siteDir);
    const dir = path.join(contentDir, ...fileName.split('/').slice(0, -1));
    fs.mkdirSync(dir, { recursive: true });
    const baseName = fileName.split('/').pop();
    const slug = baseName.replace(/\.(md|markdown|txt)$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const filePath = path.join(dir, baseName.endsWith('.md') ? baseName : baseName + '.md');
    const template = collection === 'posts' || collection === 'blog' ? 'post' : 'default';
    const frontmatter = [
      '---',
      'title: ' + titleCase(baseName),
      'slug: /' + slug + '/',
      'date: ' + new Date().toISOString().split('T')[0],
      ...(template !== 'default' ? [`layout: ${template}`] : []),
      ...(collection === 'posts' || collection === 'blog' ? ['collection: posts'] : []),
      '---',
      '',
      '# ' + titleCase(baseName),
      '',
    ].join('\n');
    fs.writeFileSync(filePath, frontmatter);
    console.log(`Created ${path.relative(process.cwd(), filePath)}`);
    return;
  }

  if (command === 'build') {
    const result = await build({ siteDir });
    console.log(`\n✨ PeaPress built ${result.pages.length} page(s) into ${path.relative(process.cwd(), result.outputDir)}`);
    return;
  }

  if (command === 'dev') {
    const { startDevServer } = require('./lib/dev-server');
    const server = await startDevServer({ siteDir });
    // keep alive
    setInterval(() => {}, 10000);
    return;
  }

  if (command === 'mcp') {
    const fs = require('fs');
    const path = require('path');
    const { startMcpServer } = require('./lib/mcp-server');
    const searchJson = path.join(siteDir, 'dist', 'search.json');
    let contentIndex = [];
    if (fs.existsSync(searchJson)) {
      contentIndex = JSON.parse(fs.readFileSync(searchJson, 'utf8')).entries || [];
    }
    await startMcpServer(contentIndex);
    return;
  }

  console.log(HELP);
  process.exit(1);
}

function findContentDirForNew(siteDir) {
  const candidates = ['src', 'content', 'pages', 'posts'];
  for (const d of candidates) {
    const p = path.join(siteDir, d);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) return p;
  }
  return path.join(siteDir, 'src');
}

function titleCase(name) {
  const base = name.replace(/\.(md|markdown|txt|html)$/i, '');
  const words = base.split(/[-_\s]+/).filter(Boolean);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

main().catch((e) => {
  console.error('Error:', e);
  process.exit(1);
});
