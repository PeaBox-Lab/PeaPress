#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const HELP = `
PeaPress - A simple static site generator

Usage:
  peapress start [siteDir] [--dev] [--no-browser]  One-click: install if needed, build if stale, serve + open browser
  peapress serve [siteDir]             Same as start (instant preview of dist/)
  peapress setup [siteDir]             Install dependencies + build once, then exit
  peapress build [siteDir] [--drafts] [--json] [--no-images]  Build the site into dist/
  peapress dev [siteDir]               Watch src/ and rebuild + serve
  peapress new <name> [collection]     Create a new content page
  peapress ai --prompt "..." --title "..." --collection posts  Generate content with AI
  peapress init <name> [--template cli|starter] [--theme <name>] [--no-install]  Scaffold a new site
  peapress deploy serve [siteDir]      Preview the built site at the configured base path
  peapress deploy config <target> [siteDir]  Write host config for a deploy target
  peapress publish <target> [siteDir]  Build, validate, audit and configure for a target
  peapress multi [siteDir]             Build multiple sites from sites.yaml
  peapress validate [siteDir] [--strict] [--json]  Check content for common issues
  peapress theme list                 List available + installed themes
  peapress theme install <name> --use Install a bundled theme and activate it
  peapress theme use <name>           Switch the active theme
  peapress theme new <name>           Scaffold a custom theme
  peapress doctor [siteDir]            Check environment and project health
  peapress audit [siteDir] [--json]    Audit built HTML for SEO/a11y basics
  peapress smoke [siteDir]             Run smoke tests

Commands:
  start     Fastest way to view the site (auto-install + auto-build + browser)
  serve     Alias for start
  setup     Install + build without starting a server
  build     Render all content into static HTML
  dev       Rebuild on change and serve locally
  new       Scaffold a new content file
  ai        Generate new content via OpenAI
  init      Scaffold a new PeaPress project
  deploy    Preview / write host config for a deploy target
  publish   Build + validate + audit + write host config for a target
  multi     Build multiple sites defined in sites.yaml
  validate  Audit content/frontmatter/links
  theme     List, install, activate or scaffold themes
  doctor    Diagnose environment/config/content setup
  audit     Audit dist/ output for SEO/a11y issues
  smoke     Run quick smoke tests

Examples:
  peapress init my-site --theme midnight
  peapress deploy config netlify
  peapress publish vercel
  peapress start                       Open website instantly (first run installs)
  peapress start --dev                 Preview with live rebuild while editing
  peapress build
  peapress build --drafts
  peapress dev
  peapress new blog/my-post posts
  peapress ai --prompt "Why static sites are fast" --title "Why Static Sites Are Fast" --collection posts --tags performance
  peapress multi
  peapress validate
  peapress theme new sunset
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

  if (command === 'start' || command === 'serve' || command === 'dev' || command === 'setup') {
    const { start } = require('./lib/launcher');
    const isSetupArg = command !== 'setup' && positional[0] === 'setup';
    await start({
      siteDir: isSetupArg ? path.resolve(positional[1] || process.cwd()) : siteDir,
      dev: command === 'dev' || args.includes('--dev'),
      noBrowser: args.includes('--no-browser'),
      setupOnly: command === 'setup' || isSetupArg,
    });
    return;
  }

  if (command === 'init') {
    const { initProject } = require('./lib/init');
    const name = args[1];
    if (!name) {
      console.error('Usage: peapress init <name> [--template cli|starter] [--theme <name>] [--no-install] [--force]');
      process.exit(1);
    }
    const flagValue = (flag) => {
      const i = args.indexOf(flag);
      return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : undefined;
    };
    const result = initProject({
      name,
      template: flagValue('--template') || 'starter',
      theme: flagValue('--theme') || 'default',
      install: !args.includes('--no-install'),
      force: args.includes('--force'),
    });
    console.log(`\nCreated "${name}" at ${path.relative(process.cwd(), result.dir) || result.dir} (${result.template} template, theme: ${result.theme})`);
    console.log('Next steps:');
    console.log(`  cd ${name}`);
    if (!result.installed) console.log('  npm install');
    console.log('  peapress start                    # preview');
    console.log('  peapress publish netlify          # build + validate + audit + host config');
    return;
  }

  if (command === 'deploy') {
    const sub = args[1];
    const { loadConfig, resolveBasePath } = require('./lib/config');
    const { loadSiteData } = require('./lib/builder');

    if (sub === 'serve') {
      const { startStaticServer } = require('./lib/dev-server');
      const server = await startStaticServer({ siteDir });
      console.log(`\n  Production preview: ${server.url}${server.basePath}/`);
      console.log('  Press Ctrl+C to stop.\n');
      await new Promise(() => {});
      return;
    }

    if (sub === 'config') {
      const { writeTargetConfig, listTargets, TARGETS: DEPLOY_TARGETS } = require('./lib/deploy');
      const raw = args.slice(2).find((a) => !a.startsWith('--'));
      const target = raw && DEPLOY_TARGETS[raw] ? raw : null;
      if (!target) {
        console.log('Available targets: ' + listTargets().map((t) => t.name).join(', '));
        console.error('Usage: peapress deploy config <target> [siteDir] [--out <dir>]');
        process.exit(1);
      }
      const targetSiteDir = resolvePublishSiteDir(args.slice(2), target);
      const config = await loadConfig(targetSiteDir);
      const siteData = await loadSiteData(targetSiteDir);
      const site = { ...(config.site || {}), ...(siteData.site || {}) };
      site.basePath = resolveBasePath(site);
      const outIndex = args.indexOf('--out');
      const outDir = outIndex >= 0 && args[outIndex + 1] && !args[outIndex + 1].startsWith('--') ? args[outIndex + 1] : undefined;
      const result = writeTargetConfig(targetSiteDir, target, site, config, { outDir });
      for (const f of result.files) console.log(`Wrote ${f}`);
      console.log(`Build: ${result.buildCommand} → ${result.publishDir}/`);
      console.log(result.promote);
      return;
    }

    console.log('Usage: peapress deploy serve | config <target> [--out <dir>]');
    process.exit(1);
  }

  if (command === 'publish') {
    const targetRaw = args.slice(1).find((a) => !a.startsWith('--'));
    const { TARGETS: DEPLOY_TARGETS } = require('./lib/deploy');
    const target = targetRaw && DEPLOY_TARGETS[targetRaw] ? targetRaw : null;
    if (!target) {
      const { listTargets } = require('./lib/deploy');
      console.log('Available targets: ' + listTargets().map((t) => t.name).join(', '));
      console.error('Usage: peapress publish <netlify|vercel|github-pages|cloudflare-pages|firebase> [siteDir]');
      process.exit(1);
    }
    const siteDir = resolvePublishSiteDir(args, target);
    const { build, loadSiteData } = require('./lib/builder');
    const { validateSite } = require('./lib/validate');
    const { auditDist } = require('./lib/audit');
    const { loadConfig, resolveBasePath } = require('./lib/config');
    const { writeTargetConfig } = require('./lib/deploy');

    console.log(`Publishing ${target}…`);
    const report = await validateSite(siteDir);
    if (report.issues.some((i) => i.level === 'error')) {
      for (const i of report.issues) console.log(`  - [${i.level}] ${i.file}: ${i.message}`);
      console.error('Validation failed; not publishing.');
      process.exit(1);
    }
    const built = await build({ siteDir });
    if (built.errors && built.errors.length) {
      for (const e of built.errors) console.log(`  - ${path.relative(siteDir, e.file)}: ${e.error}`);
      console.error('Build had content errors; not publishing.');
      process.exit(1);
    }
    const config = await loadConfig(siteDir);
    const siteData = await loadSiteData(siteDir);
    const site = { ...(config.site || {}), ...(siteData.site || {}) };
    site.basePath = resolveBasePath(site);
    const audit = auditDist(path.join(siteDir, 'dist'), site);
    const errors = audit.issues.filter((i) => i.level === 'error');
    if (errors.length && !args.includes('--force')) {
      for (const i of audit.issues) console.log(`  - [${i.level}] ${i.file}: ${i.message}`);
      console.error('Audit found broken links; not publishing (use --force to override).');
      process.exit(1);
    }
    if (audit.issues.length) {
      for (const i of audit.issues) console.log(`  - [${i.level}] ${i.file}: ${i.message}`);
    }
    const result = writeTargetConfig(siteDir, target, site, config);
    console.log(`\nWrote ${result.files.join(', ')}`);
    console.log(`Build: ${result.buildCommand} → ${result.publishDir}/`);
    console.log(result.promote);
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
    const slug = fileName
      .replace(/\.(md|markdown|txt)$/i, '')
      .split('/')
      .map((part) => part.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))
      .filter(Boolean)
      .join('/');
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
    const { build } = require('./lib/builder');
    const includeDrafts = args.includes('--drafts');
    const json = args.includes('--json');
    const skipImages = args.includes('--no-images');
    const result = await build({ siteDir, includeDrafts, skipImages });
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
    const sub = args[1] || 'list';
    const targetDir = resolveThemeSiteDir(args);
    const catalog = require('./lib/themes');

    if (sub === 'list' || sub === '--help' || sub === '-h') {
      console.log(catalog.formatThemeList(catalog.listThemes(targetDir), catalog.getActiveTheme(targetDir)));
      return;
    }

    const nameArg = args.slice(2).find((a) => {
      if (a.startsWith('--')) return false;
      try { return !fs.statSync(a).isDirectory(); } catch { return true; }
    });

    if (sub === 'install') {
      if (!nameArg) { console.error('Usage: peapress theme install <name> [--use] [--force] [siteDir]'); process.exit(1); }
      try {
        const result = catalog.installTheme(targetDir, nameArg, { use: args.includes('--use'), force: args.includes('--force') });
        if (result.action === 'installed') console.log(`Installed theme "${result.name}" into ${path.relative(targetDir, result.destination)}.`);
        else if (result.action === 'activated') console.log(`Theme "${result.name}" is now active.`);
        else console.log(`Theme "${result.name}" is already available.`);
        if (result.action === 'installed' && !args.includes('--use')) console.log(`Activate it with: peapress theme use ${result.name}`);
        if (args.includes('--use')) console.log(`Run peapress build to apply it.`);
        for (const warning of result.warnings || []) console.warn(`⚠️  Theme "${result.name}": ${warning}`);
      } catch (e) {
        console.error(e.message);
        process.exit(1);
      }
      return;
    }

    if (sub === 'use') {
      if (!nameArg) { console.error('Usage: peapress theme use <name> [siteDir]'); process.exit(1); }
      const configPath = catalog.setTheme(targetDir, nameArg);
      console.log(`Active theme set to "${nameArg}" in ${path.relative(targetDir, configPath)}. Run peapress build to apply it.`);
      return;
    }

    const newName = sub === 'new' ? nameArg : sub;
    if (!newName || newName.startsWith('--')) {
      console.error('Usage: peapress theme list | install <name> | use <name> | new <name>');
      process.exit(1);
    }
    const { scaffoldTheme } = require('./lib/theme');
    const out = scaffoldTheme(targetDir, newName);
    console.log(`Created theme at ${path.relative(targetDir, out)}. Edit ${path.relative(targetDir, path.join(out, 'templates', 'theme.css'))} to style it.`);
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
    const { loadConfig, resolveBasePath } = require('./lib/config');
    const { loadSiteData } = require('./lib/builder');
    const json = args.includes('--json');
    const config = await loadConfig(siteDir);
    const siteData = await loadSiteData(siteDir);
    const site = { ...(config.site || {}), ...(siteData.site || {}) };
    site.basePath = resolveBasePath(site);
    const report = auditDist(path.join(siteDir, 'dist'), site);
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

function resolvePublishSiteDir(args, target) {
  const candidates = args.slice(1).filter((a) => a !== target && !a.startsWith('--'));
  for (const c of candidates) {
    try { if (fs.statSync(c).isDirectory()) return path.resolve(c); } catch {}
  }
  return process.cwd();
}

function statSyncSafe(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

function resolveThemeSiteDir(args) {
  const last = args[args.length - 1];
  if (last && !last.startsWith('--')) {
    try { if (fs.statSync(last).isDirectory()) return path.resolve(last); } catch {}
  }
  return process.cwd();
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