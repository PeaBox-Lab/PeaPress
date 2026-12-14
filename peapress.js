#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const HELP = `
PeaPress — a simple static site generator
Usage: peapress <command> [siteDir] [options]   ·   --site <dir> works anywhere

Create
  init <name> [--template cli|starter] [--theme <name>] [--no-install]  Scaffold a new site (alias: create)
  new <path> [collection] [--force]         Create a content page
  ai --prompt "..." --title "..." [--collection posts] [--tags a,b]  Generate content with AI (needs OPENAI_API_KEY)

Develop
  start [--dev] [--no-browser] [--port N]   Install if needed, build if stale, serve + open browser
  serve                                     Alias for start
  setup                                     Install + build once, then exit
  dev                                       Watch files, rebuild and serve

Build & ship
  build [--drafts] [--no-images] [--json]   Render the site into dist/
  multi                                     Build all sites from sites.yaml
  deploy serve                              Preview the built site at its base path
  deploy config <target> [--out <dir>]      Write host config (netlify|vercel|github-pages|cloudflare-pages|firebase)
  publish <target> [--force]                Validate + build + audit + write host config
  search <query> [--limit N] [--json]       Search the built site (dist/search.json)
  clean                                     Remove dist/, dist-sites/ and .cache/

Check
  check [--strict] [--json]                 Validate + audit + doctor in one pass
  validate [--strict] [--json]              Content, frontmatter and local links
  audit [--json] [--external]               dist/ SEO/a11y basics + broken-link crawl (+ external URLs)
  doctor [--json]                           Environment and project health
  smoke [--json]                            Quick end-to-end smoke tests

Extend
  theme list|install <name> [--use] [--force]|use <name>|check <name>|new <name>   (install also takes npm:<pkg> or a git URL)
  plugin list|new <name>                  List local plugins / scaffold one in plugins/
  mcp                                     Start the MCP stdio content server
  completion <bash|zsh|powershell>        Print shell completions

Examples
  peapress init my-site --theme midnight
  peapress start --dev
  peapress new blog/my-post posts
  peapress publish netlify
  peapress --version
`;
const COMMANDS = ['init', 'create', 'new', 'ai', 'start', 'serve', 'setup', 'dev', 'build', 'multi', 'deploy', 'publish', 'validate', 'audit', 'doctor', 'smoke', 'check', 'search', 'clean', 'theme', 'plugin', 'mcp', 'completion'];

function generateCompletion(shell) {
  const list = COMMANDS.join(' ');
  if (shell === 'zsh') {
    return [
      '#compdef peapress',
      '_peapress() {',
      `  local -a commands=(${COMMANDS.map((c) => `'${c}'`).join(' ')})`,
      '  _arguments "1:command:_values "command" $commands"',
      '}',
      'compdef _peapress peapress',
      '',
    ].join('\n');
  }
  if (shell === 'powershell' || shell === 'ps') {
    return [
      'Register-ArgumentCompleter -CommandName peapress -ScriptBlock {',
      '  param($wordToComplete)',
      `  @(${COMMANDS.map((c) => `'${c}'`).join(',')}) | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object { [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_) }`,
      '}',
      '',
    ].join('\n');
  }
  return [
    '_peapress() {',
    `  local commands="${list}"`,
    '  COMPREPLY=( $(compgen -W "$commands" -- "${COMP_WORDS[COMP_CWORD]}") )',
    '}',
    'complete -F _peapress peapress',
    '',
  ].join('\n');
}

function version() {
  try { return require('./package.json').version; } catch { return 'unknown'; }
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] === 'create' ? 'init' : args[0]; // `create` aliases `init` (npx-friendly)

  if (command === '--version' || command === '-V' || command === 'version') {
    console.log(`peapress ${version()}`);
    return;
  }
  if (command === '--help' || command === '-h' || command === 'help') {
    console.log(HELP);
    return;
  }

  // --site <dir> is accepted by every command; a positional siteDir still works.
  const siteFlagIndex = args.indexOf('--site');
  const siteFlag = siteFlagIndex >= 0 && args[siteFlagIndex + 1] && !args[siteFlagIndex + 1].startsWith('--')
    ? args[siteFlagIndex + 1]
    : null;
  if (siteFlagIndex >= 0 && !siteFlag) {
    console.error('Usage: --site <dir>');
    process.exit(2);
  }
  const positional = args.slice(1).filter((a, i, arr) => {
    if (a.startsWith('--')) return false;
    if (arr[i - 1] === '--site' || arr[i - 1] === '--port') return false;
    return true;
  });
  const portIndex = args.indexOf('--port');
  const portFlag = portIndex >= 0 && args[portIndex + 1] && !args[portIndex + 1].startsWith('--') ? Number(args[portIndex + 1]) : undefined;
  if (portIndex >= 0 && !(Number.isInteger(portFlag) && portFlag > 0 && portFlag < 65536)) {
    console.error('Usage: --port <1-65535>');
    process.exit(2);
  }
  const siteDir = path.resolve(siteFlag || positional[0] || process.cwd());

  if (command === 'start' || command === 'serve' || command === 'dev' || command === 'setup') {
    const { start } = require('./lib/launcher');
    const isSetupArg = command !== 'setup' && positional[0] === 'setup';
    await start({
      siteDir: isSetupArg ? path.resolve(positional[1] || process.cwd()) : siteDir,
      dev: command === 'dev' || args.includes('--dev'),
      noBrowser: args.includes('--no-browser'),
      setupOnly: command === 'setup' || isSetupArg,
      port: portFlag,
    });
    return;
  }

  if (command === 'check') {
    // Umbrella: validate content, audit dist/, doctor the environment.
    const { validateSite } = require('./lib/validate');
    const { auditDist } = require('./lib/audit');
    const { doctor } = require('./lib/doctor');
    const { loadSite } = require('./lib/site');
    const strict = args.includes('--strict');
    const json = args.includes('--json');
    const validation = await validateSite(siteDir, { strict });
    const { site } = await loadSite(siteDir);
    const audit = auditDist(path.join(siteDir, 'dist'), site);
    const checks = await doctor(siteDir);
    const ok = !validation.issues.some((i) => i.level === 'error')
      && !audit.issues.some((i) => i.level === 'error')
      && !checks.some((c) => c.level === 'error');
    if (json) {
      console.log(JSON.stringify({ command: 'check', ok, validation: { files: validation.files, issues: validation.issues }, audit, doctor: checks }, null, 2));
    } else {
      console.log(`Validate: ${validation.issues.length} issue(s) in ${validation.files} file(s)`);
      for (const i of validation.issues) console.log(`  - [${i.level}] ${i.file}: ${i.message}`);
      console.log(`Audit: ${audit.issues.length} issue(s) in ${audit.files} HTML file(s)`);
      for (const i of audit.issues) console.log(`  - [${i.level}] ${i.file}: ${i.message}`);
      console.log(`Doctor: ${checks.filter((c) => c.level === 'error').length} error(s), ${checks.filter((c) => c.level === 'warn').length} warning(s)`);
      console.log(ok ? '✅ All checks passed.' : '❌ Checks failed (see above).');
    }
    if (!ok) process.exit(1);
    return;
  }

  if (command === 'completion') {
    const shell = args[1] || 'bash';
    console.log(generateCompletion(shell));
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
    const { loadSite } = require('./lib/site');

    if (sub === 'serve') {
      const { startStaticServer } = require('./lib/dev-server');
      const targetSiteDir = resolvePublishSiteDir(args.slice(2), '__deploy_serve__');
      const server = await startStaticServer({ siteDir: targetSiteDir });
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
      const { config, site } = await loadSite(targetSiteDir);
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
    const { build } = require('./lib/builder');
    const { validateSite } = require('./lib/validate');
    const { auditDist } = require('./lib/audit');
    const { loadSite } = require('./lib/site');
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
    const { config, site } = await loadSite(siteDir);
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
    const newSiteDir = siteFlag ? path.resolve(siteDir) : process.cwd();
    if (!name) {
      console.error('Usage: peapress new <name> [collection] [--force] [--site <dir>]');
      process.exit(1);
    }
    const fileName = name.replace(/^\/+|\/+$/g, '');
    const contentDir = findContentDirForNew(newSiteDir);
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
    if (fs.existsSync(filePath) && !args.includes('--force')) {
      console.error(`File already exists: ${path.relative(process.cwd(), filePath)} (use --force to overwrite)`);
      process.exit(1);
    }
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
    const { loadSite } = require('./lib/site');
    const searchJson = path.join(siteDir, 'dist', 'search.json');
    let contentIndex = [];
    if (fs.existsSync(searchJson)) {
      contentIndex = JSON.parse(fs.readFileSync(searchJson, 'utf8')).entries || [];
    }
    const { site, config } = await loadSite(siteDir);
    await startMcpServer(contentIndex, { site, theme: config.theme });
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
    const aiSiteDir = siteFlag ? path.resolve(siteDir) : process.cwd();
    const contentDir = findContentDirForNew(aiSiteDir);
    const dir = path.join(contentDir, ...String(collection).split('/').filter(Boolean));
    fs.mkdirSync(dir, { recursive: true });
    const slug = String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const filePath = path.join(dir, slug + '.md');
    fs.writeFileSync(filePath, frontmatter + '\n' + content);
    console.log(`AI content generated and written to ${path.relative(aiSiteDir, filePath)}`);
    return;
  }
  
  if (command === 'multi') {
    const { buildMultiSite } = require('./lib/sites');
    const results = await buildMultiSite(siteDir);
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

    if (sub === 'check') {
      if (!nameArg) { console.error('Usage: peapress theme check <name> [siteDir]'); process.exit(1); }
      const report = catalog.checkTheme(targetDir, nameArg);
      if (report.ok) console.log(`✅ Theme "${report.name}" is valid.`);
      else {
        console.log(`⚠️  Theme "${report.name}" has ${report.issues.length} issue(s):`);
        for (const issue of report.issues) console.log(`  - ${issue}`);
      }
      if (!report.ok) process.exit(1);
      return;
    }

    const newName = sub === 'new' ? nameArg : sub;
    if (!newName || newName.startsWith('--')) {
      console.error('Usage: peapress theme list | install <name> | use <name> | check <name> | new <name>');
      process.exit(1);
    }
    const { scaffoldTheme } = require('./lib/theme');
    const out = scaffoldTheme(targetDir, newName);
    console.log(`Created theme at ${path.relative(targetDir, out)}. Edit ${path.relative(targetDir, path.join(out, 'templates', 'theme.css'))} to style it.`);
    return;
  }

  if (command === 'plugin') {
    const sub = args[1] || 'list';
    const { scaffoldPlugin, listPlugins } = require('./lib/init');
    if (sub === 'list') {
      const found = listPlugins(siteDir);
      if (!found.length) console.log('No local plugins in plugins/. Create one with: peapress plugin new <name>');
      else for (const p of found) console.log(`  ${p.name.padEnd(16)} ${p.source}`);
      return;
    }
    if (sub === 'new') {
      const name = args[2];
      if (!name) { console.error('Usage: peapress plugin new <name>'); process.exit(1); }
      try {
        const file = scaffoldPlugin(siteDir, name);
        console.log(`Created plugin at ${path.relative(siteDir, file)}`);
        console.log(`Wire it up in config.yaml:\n  plugins:\n    - ./plugins/${path.basename(file)}`);
      } catch (e) { console.error(e.message); process.exit(1); }
      return;
    }
    console.error('Usage: peapress plugin list | new <name>');
    process.exit(1);
  }

  if (command === 'search') {
    const { loadSearchIndex, searchEntries } = require('./lib/search');
    // Query = first positional that isn't the --site value or a site directory.
    let queryParts = positional.slice();
    let searchSiteDir = siteFlag ? siteDir : process.cwd();
    if (!siteFlag && queryParts.length > 1) {
      const maybeDir = queryParts[queryParts.length - 1];
      try {
        if (fs.statSync(maybeDir).isDirectory()) {
          searchSiteDir = path.resolve(maybeDir);
          queryParts = queryParts.slice(0, -1);
        }
      } catch {}
    }
    const query = queryParts.join(' ').trim();
    if (!query) {
      console.error('Usage: peapress search <query> [siteDir] [--limit N] [--json]');
      process.exit(2);
    }
    const limitIndex = args.indexOf('--limit');
    const limit = limitIndex >= 0 && args[limitIndex + 1] && !args[limitIndex + 1].startsWith('--') ? Number(args[limitIndex + 1]) : 20;
    const entries = loadSearchIndex(searchSiteDir);
    if (!entries) {
      console.error('No search index found in dist/search.json — run `peapress build` first.');
      process.exit(1);
    }
    const results = searchEntries(entries, query, limit);
    if (args.includes('--json')) {
      console.log(JSON.stringify({ command: 'search', query, total: results.length, results }, null, 2));
    } else if (!results.length) {
      console.log(`No results for "${query}".`);
    } else {
      console.log(`${results.length} result(s) for "${query}":`);
      for (const r of results) {
        console.log(`  ${r.title} — ${r.url}${r.date ? ` (${r.date})` : ''}`);
        if (r.excerpt) console.log(`    ${r.excerpt.slice(0, 120)}`);
      }
    }
    return;
  }

  if (command === 'clean') {
    const cleanDir = siteFlag ? siteDir : (positional[0] && statSyncSafe(positional[0]) ? siteDir : process.cwd());
    if (cleanDir === path.parse(cleanDir).root) {
      console.error('Refusing to clean the filesystem root.');
      process.exit(1);
    }
    const removed = [];
    for (const name of ['dist', 'dist-sites', '.cache']) {
      const target = path.join(cleanDir, name);
      if (fs.existsSync(target)) {
        fs.rmSync(target, { recursive: true, force: true });
        removed.push(name + '/');
      }
    }
    console.log(removed.length ? `Removed ${removed.join(', ')} from ${cleanDir}` : `Nothing to clean in ${cleanDir}`);
    return;
  }

  if (command === 'doctor') {
    const { doctor } = require('./lib/doctor');
    const checks = await doctor(siteDir);
    if (args.includes('--json')) {
      console.log(JSON.stringify({ command: 'doctor', ok: !checks.some((c) => c.level === 'error'), checks }, null, 2));
    } else {
      for (const c of checks) {
        const icon = c.level === 'ok' ? '✅' : c.level === 'warn' ? '⚠️ ' : '❌';
        console.log(`${icon} ${c.name}: ${c.detail}`);
      }
    }
    if (checks.some((c) => c.level === 'error')) process.exit(1);
    return;
  }

  if (command === 'audit') {
    const { auditDist } = require('./lib/audit');
    const { loadSite } = require('./lib/site');
    const json = args.includes('--json');
    const { site } = await loadSite(siteDir);
    const report = auditDist(path.join(siteDir, 'dist'), site);
    if (args.includes('--external')) {
      const { checkExternalLinks } = require('./lib/audit');
      report.issues.push(...await checkExternalLinks(report.externalLinks || []));
    }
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
    if (args.includes('--json')) {
      console.log(JSON.stringify({ command: 'smoke', ok: results.every((r) => r.ok), results }, null, 2));
    } else {
      for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.err ? ': ' + r.err : ''}`);
    }
    if (results.some((r) => !r.ok)) process.exit(1);
    return;
  }

  console.error(HELP);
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