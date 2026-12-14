/**
 * Project scaffolding for PeaPress (`peapress init`).
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const PACKAGE_ROOT = path.resolve(__dirname, '..');
const TEMPLATE_DIRS = ['cli', 'starter'];
const EXCLUDE = new Set(['node_modules', 'dist', '.git', '.cache', 'dist-sites']);

function copyTemplateFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyTemplateTree(srcDir, destDir, skip = new Set()) {
  if (!fs.existsSync(srcDir)) return;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (EXCLUDE.has(entry.name) || skip.has(entry.name)) continue;
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) copyTemplateTree(src, dest, skip);
    else copyTemplateFile(src, dest);
  }
}

function packageJsonFor(name, template) {
  const description = template === 'cli'
    ? 'A minimal PeaPress site — no bundled templates, bring your own design.'
    : 'A PeaPress site built with the starter templates.';
  return {
    name,
    version: '0.1.0',
    private: true,
    description,
    type: 'commonjs',
    scripts: {
      start: 'peapress start',
      build: 'peapress build',
      dev: 'peapress dev',
      validate: 'peapress validate',
      audit: 'peapress audit',
      test: 'peapress smoke',
    },
  };
}

function configYamlFor(theme) {
  return [
    'site:',
    '  title: My PeaPress Site',
    '  tagline: Just a simple static site generator',
    '  author: Your Name',
    '  baseUrl: https://example.com',
    'pagination:',
    '  perPage: 5',
    `theme: ${theme}`,
    '',
  ].join('\n');
}

function gitignore() {
  return ['node_modules/', 'dist/', 'dist-sites/', '.cache/', '*.log', '.DS_Store', ''].join('\n');
}

function readmeFor(name, template) {
  return [
    `# ${name}`,
    '',
    'A [PeaPress](https://github.com/) site — Markdown + Nunjucks, no database.',
    '',
    '## Develop',
    '',
    '```bash',
    'npm install',
    'npm start        # preview (auto-install, auto-build, open browser)',
    'npm run dev      # watch + live reload while editing',
    '```',
    '',
    'Edit `src/`, then `npm run build` writes the deploy-ready site to `dist/`.',
    '',
    '```bash',
    'peapress publish netlify   # build + validate + audit + host config',
    '```',
    '',
    template === 'cli'
      ? 'This project uses the minimal `cli` template: add your own files under `templates/` and `static/`.'
      : 'This project uses the bundled starter templates and design system.',
    '',
    'See the PeaPress USER-GUIDE for the full reference.',
    '',
  ].join('\n');
}

/**
 * Scaffold a new PeaPress project.
 * @returns {{ dir: string, files: string[], template: string, theme: string, installed: boolean }}
 */
function initProject({ name, parentDir = process.cwd(), template = 'starter', theme = 'default', install = true, force = false } = {}) {
  const safeName = String(name || '').trim().replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
  if (!safeName) throw new Error('Project name is required (letters, numbers, dashes)');
  if (!TEMPLATE_DIRS.includes(template)) throw new Error(`Unknown template "${template}". Available: ${TEMPLATE_DIRS.join(', ')}`);

  const dir = path.join(path.resolve(parentDir), safeName);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length && !force) {
    throw new Error(`Directory "${safeName}" already exists and is not empty (use --force to scaffold anyway)`);
  }
  fs.mkdirSync(dir, { recursive: true });

  const files = [];
  const write = (rel, content) => {
    const dest = path.join(dir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content);
    files.push(rel);
  };

  write('package.json', JSON.stringify(packageJsonFor(safeName, template), null, 2) + '\n');
  write('config.yaml', configYamlFor(theme));
  write('.gitignore', gitignore());
  write('README.md', readmeFor(safeName, template));
  write('.vscode/settings.json', JSON.stringify(vscodeSettings(), null, 2) + '\n');
  write('.frontmatter.json', JSON.stringify(frontmatterConfig(), null, 2) + '\n');

  if (template === 'starter') {
    copyTemplateTree(path.join(PACKAGE_ROOT, 'templates'), path.join(dir, 'templates'), new Set(['theme.json']));
    const themeJson = path.join(PACKAGE_ROOT, 'templates', 'theme.json');
    if (fs.existsSync(themeJson)) {
      fs.mkdirSync(path.join(dir, 'templates'), { recursive: true });
      fs.copyFileSync(themeJson, path.join(dir, 'templates', 'theme.json'));
      files.push('templates/theme.json');
    }
    copyTemplateFile(path.join(PACKAGE_ROOT, 'static', 'admin', 'index.html'), path.join(dir, 'static', 'admin', 'index.html'));
    files.push('static/admin/index.html');
    // Web components used by the starter content (islands page, theme toggle).
    copyTemplateTree(path.join(PACKAGE_ROOT, 'static', 'components'), path.join(dir, 'static', 'components'));
    files.push('static/components/pea-counter.js', 'static/components/pea-theme-toggle.js');
  } else {
    fs.mkdirSync(path.join(dir, 'templates'), { recursive: true });
    write('templates/base.njk', [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8">',
      '  <title>{% block title %}{{ site.title }}{% endblock %}</title>',
      '  <link rel="stylesheet" href="{{ site.basePath }}/theme.css">',
      '</head>',
      '<body>',
      '  <main>{% block content %}{% endblock %}</main>',
      '</body>',
      '</html>',
      '',
    ].join('\n'));
    write('templates/theme.css', 'body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 44rem; padding: 0 1rem; }\n');
    write('templates/default.njk', '{% extends "base.njk" %}\n{% block content %}<h1>{{ page.title or site.title }}</h1><div>{{ content | safe }}</div>{% endblock %}\n');
  }

  // themes.md is demo-site-only (its preview images are not shipped in the
  // npm package), so starter scaffolds skip it.
  copyTemplateTree(path.join(PACKAGE_ROOT, 'src'), path.join(dir, 'src'), new Set(template === 'starter' ? ['themes.md'] : []));
  files.push('src/index.md', 'src/_data/site.json');

  if (template === 'starter') {
    const siteJson = path.join(dir, 'src', '_data', 'site.json');
    if (fs.existsSync(siteJson)) {
      const data = JSON.parse(fs.readFileSync(siteJson, 'utf8'));
      if (data.site) data.site.baseUrl = 'https://example.com';
      fs.writeFileSync(siteJson, JSON.stringify(data, null, 2) + '\n');
    }
  }

  let installed = false;
  if (install) {
    const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    const useNode = fs.existsSync(npmCli);
    const result = useNode
      ? spawnSync(process.execPath, [npmCli, 'install', '--no-audit', '--no-fund'], { cwd: dir, stdio: 'inherit' })
      : spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' });
    if (result.error || result.status !== 0) {
      throw new Error('Dependency install failed. Run `npm install` inside the project to retry.');
    }
    installed = true;
  }

  return { dir, files, template, theme, installed };
}

/** VS Code settings that make a PeaPress site pleasant to edit. */
function vscodeSettings() {
  return {
    'files.exclude': { '**/dist': true, '**/dist-sites': true, '**/node_modules': true },
    'search.exclude': { '**/dist': true, '**/node_modules': true },
    'editor.tabSize': 2,
    '[markdown]': { 'editor.wordWrap': 'on' },
    '[yaml]': { 'editor.defaultFormatter': 'redhat.vscode-yaml' },
  };
}

/** Front Matter CMS field definitions matching the starter frontmatter. */
function frontmatterConfig() {
  return {
    $schema: 'https://frontmatter.codes/schemas/frontmatter.json',
    frontMatter: {
      content: { titleField: 'title' },
      taxonomy: {
        tags: { fieldName: 'tags', plural: 'tags' },
      },
      fields: [
        { title: 'Title', name: 'title', type: 'string' },
        { title: 'Description', name: 'description', type: 'string' },
        { title: 'Date', name: 'date', type: 'datetime', isPublishDate: true },
        { title: 'Slug', name: 'slug', type: 'string' },
        { title: 'Draft', name: 'draft', type: 'boolean' },
        { title: 'Tags', name: 'tags', type: 'tags' },
      ],
    },
  };
}

/** Scaffold a local plugin under plugins/ and return its path. */
function scaffoldPlugin(siteDir, name) {
  const safe = String(name || '').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '');
  if (!safe) throw new Error('Invalid plugin name');
  const dir = path.join(siteDir, 'plugins');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${safe}.js`);
  if (fs.existsSync(file)) throw new Error(`Plugin already exists: ${path.relative(siteDir, file)}`);
  const label = safe.replace(/(^|-)(\w)/g, (_, __, c) => ' ' + c.toUpperCase()).trim();
  fs.writeFileSync(file, [
    `// ${label} — a PeaPress plugin. Wire it up in config.yaml:`,
    `//   plugins:`,
    `//     - ./plugins/${safe}.js`,
    `// Hooks (payloads documented in lib/plugins.js HOOKS):`,
    `//   build:before   before content is parsed`,
    `//   content:afterParse  per parsed page (return a page to replace it)`,
    `//   page:beforeRender / page:afterRender  template context / HTML string`,
    `//   build:after / build:done  final build result`,
    'module.exports = {',
    `  name: '${safe}',`,
    '  hooks: {',
    "    'page:afterRender': (html) => html,",
    '  },',
    '};',
    '',
  ].join('\n'));
  return file;
}

/** List plugins: configured entries plus anything in plugins/. */
function listPlugins(siteDir) {
  const plugins = [];
  const dir = path.join(siteDir, 'plugins');
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
      plugins.push({ name: f.replace(/\.js$/, ''), source: `plugins/${f}` });
    }
  }
  return plugins;
}

module.exports = { initProject, scaffoldPlugin, listPlugins, vscodeSettings, frontmatterConfig, TEMPLATE_DIRS, packageJsonFor, configYamlFor };
