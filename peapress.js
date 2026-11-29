#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { build } = require('./lib/builder');
const { loadConfig } = require('./lib/config');
const { buildMultiSite, loadMultiSiteConfig } = require('./lib/sites');

const HELP = `
PeaPress - A simple static site generator

Usage:
  peapress build [siteDir] [--drafts] [--json]  Build the site into dist/
  peapress dev [siteDir]               Watch src/ and rebuild + serve
  peapress new <name> [collection]     Create a new content page
  peapress ai --prompt "..." --title "..." --collection posts  Generate content with AI
  peapress multi [siteDir]             Build multiple sites from sites.yaml
  peapress validate [siteDir] [--strict] [--json]  Check content for common issues
  peapress theme <name>                Scaffold a new theme
  peapress doctor [siteDir]            Check environment and project health
  peapress audit [siteDir] [--json]    Audit built HTML for SEO/a11y basics
  peapress smoke [siteDir]             Run smoke tests

Commands:
  build     Render all content into static HTML
  dev       Rebuild on change and serve locally
  new       Scaffold a new content file
  ai        Generate new content via OpenAI
  multi     Build multiple sites defined in sites.yaml
  validate  Audit content/frontmatter/links
  theme     Create a starter theme in themes/<name>/
  doctor    Diagnose environment/config/content setup
  audit     Audit dist/ output for SEO/a11y issues
  smoke     Run quick smoke tests

Examples:
  peapress build
  peapress build --drafts
  peapress dev
  peapress new blog/my-post posts
  peapress ai --prompt "Why static sites are fast" --title "Why Static Sites Are Fast" --collection posts --tags performance
  peapress multi
  peapress validate
  peapress theme sunset
`;
async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  const positional = args.slice(1).filter((a) => !a.startsWith('--'));
  const siteDir = path.resolve(positional[0] || process.cwd());
  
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
    const includeDrafts = args.includes('--drafts');
    const json = args.includes('--json');
    const result = await build({ siteDir, includeDrafts });
    if (json) {
      console.log(JSON.stringify({ pages: result.pages.length, outputDir: result.outputDir, errors: result.errors, budgets: result.budgets, incremental: !!result.incremental }, null, 2));
    } else {
      console.log(`\n✨ PeaPress built ${result.pages.length} page(s) into ${path.relative(process.cwd(), result.outputDir)}${result.incremental ? ' (incremental)' : ''}`);
      if (result.errors && result.errors.length) {
        console.log(`⚠️  ${result.errors.length} content error(s):`);
        for (const e of result.errors) console.log(`  - ${path.relative(process.cwd(), e.file)}: ${e.error}`);
      }
      if (result.budgets && result.budgets.warnings && result.budgets.warnings.length) {
        for (const w of result.budgets.warnings) console.log(`⚠️  Budget: ${w}`);
      }
    }
    if (result.errors && result.errors.length) process.exitCode = 1;
    return;
  }
  
  if (command === 'dev') {
    const { startDevServer } = require('./lib/dev-server');
    await startDevServer({ siteDir });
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
  
  if (command === 'ai') {
    const fs = require('fs');
    const path = require('path');
    const { generateMarkdown } = require('./lib/ai');
    const flagMap = {};
    const positional = [];
    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a.startsWith('--')) {
        const key = a.replace(/^--/, '').replace(/-/g, '');
        const next = args[i + 1];
        if (next && !next.startsWith('--')) {
          flagMap[key] = next;
          i++;
        } else {
          flagMap[key] = 'true';
        }
      } else {
        positional.push(a);
      }
    }
    const prompt = flagMap.prompt || positional[0] || '';
    const title = flagMap.title || positional[1] || 'Generated Post';
    const collection = flagMap.collection || positional[2] || 'posts';
    const tags = (flagMap.tags || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!prompt) {
      console.error('Usage: peapress ai --prompt "..." --title "..." --collection posts [--tags a,b]');
      process.exit(1);
    }
    const { content, frontmatter } = await generateMarkdown({ prompt, title, collection, tags });
    const contentDir = findContentDirForNew(process.cwd());
    const dir = path.join(contentDir, ...String(collection).split('/').filter(Boolean));
    fs.mkdirSync(dir, { recursive: true });
    const slug = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const filePath = path.join(dir, slug + '.md');
    fs.writeFileSync(filePath, frontmatter + '\n' + content);
    console.log(`AI content generated and written to ${path.relative(process.cwd(), filePath)}`);
    return;
  }
  
  if (command === 'multi') {
    const { buildMultiSite } = require('./lib/sites');
    const results = await buildMultiSite(process.cwd());
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  if (command === 'validate') {
    const { validateSite } = require('./lib/validate');
    const strict = args.includes('--strict');
    const json = args.includes('--json');
    const report = await validateSite(siteDir, { strict });
    if (json) {
      console.log(JSON.stringify(report, null, 2));
    } else if (!report.issues.length) {
      console.log(`✅ Validation passed: ${report.files} content file(s) checked${strict ? ' (strict)' : ''}.`);
    } else {
      console.log(`⚠️  ${report.issues.length} issue(s) in ${report.files} file(s):`);
      for (const i of report.issues) console.log(`  - [${i.level}] ${i.file}${i.field ? ':' + i.field : ''}: ${i.message}`);
    }
    if (report.issues.some((i) => i.level === 'error')) process.exit(1);
    return;
  }

  if (command === 'theme') {
    const name = positional[1] || args[1];
    if (!name || name.startsWith('--')) { console.error('Usage: peapress theme <name>'); process.exit(1); }
    const { scaffoldTheme } = require('./lib/theme');
    const out = scaffoldTheme(process.cwd(), name);
    console.log(`Created theme at ${path.relative(process.cwd(), out)}`);
    return;
  }

  if (command === 'doctor') {
    const { doctor } = require('./lib/doctor');
    const checks = await doctor(siteDir);
    for (const c of checks) {
      const icon = c.level === 'ok' ? '✅' : c.level === 'warn' ? '⚠️ ' : '❌';
      console.log(`${icon} ${c.name}: ${c.detail}`);
    }
    if (checks.some((c) => c.level === 'error')) process.exit(1);
    return;
  }

  if (command === 'audit') {
    const { auditDist } = require('./lib/audit');
    const json = args.includes('--json');
    const report = auditDist(path.join(siteDir, 'dist'));
    if (json) console.log(JSON.stringify(report, null, 2));
    else if (!report.issues.length) console.log(`✅ Audit passed: ${report.files} HTML file(s) checked.`);
    else {
      console.log(`⚠️  ${report.issues.length} issue(s) in ${report.files} HTML file(s):`);
      for (const i of report.issues) console.log(`  - [${i.level}] ${i.file}: ${i.message}`);
    }
    if (report.issues && report.issues.some((i) => i.level === 'error')) process.exit(1);
    return;
  }

  if (command === 'smoke') {
    const { smoke } = require('./lib/smoke');
    const results = await smoke(siteDir);
    for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.err ? ': ' + r.err : ''}`);
    if (results.some((r) => !r.ok)) process.exit(1);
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