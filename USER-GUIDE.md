# 📘 PeaPress User Guide

A comprehensive guide for developers, content editors, and integrators building sites with **PeaPress**.

---

## Table of Contents

1. [Getting Started](#1-getting-started)
2. [End-to-End: Build Your First Site](#2-end-to-end-build-your-first-site)
3. [Developer Guide](#3-developer-guide)
4. [Frontend / Content Editor Guide](#4-frontend--content-editor-guide)
5. [Integrations Guide](#5-integrations-guide)
6. [How to Implement New Features](#6-how-to-implement-new-features)
7. [How to Develop the Site (Dev Workflow)](#7-how-to-develop-the-site-dev-workflow)
8. [Deployment](#8-deployment)
9. [AI Integration Guide](#9-ai-integration-guide)
10. [Multi-Site Builds](#10-multi-site-builds)

---

## 1. Getting Started

### Prerequisites
- Node.js 18+ (install once from https://nodejs.org/, choose LTS)

### Fastest start (recommended)

**Windows:** double-click `start.bat`.
**Linux/macOS:** run `chmod +x start.sh` once, then `./start.sh` (or `bash start.sh`).

The launcher installs dependencies on first run only, rebuilds only if `dist/` is stale, starts a server, and opens the browser at `http://localhost:8080`. Later launches are near-instant. Pass `--dev` for live rebuild while editing, `--no-browser` to suppress the browser tab, or `setup` to install + build and exit.

Equivalent terminal commands: `npm start`, `npm run dev`, `npm run setup`.

### Manual install & build
```bash
npm install
node peapress.js build
```

Output goes to `dist/` — deployable to any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages, S3, Apache, nginx).

### CLI commands

| Command | Description |
|---|---|
| `peapress init <name> [--template cli\|starter] [--theme <name>]` | Scaffold a new site |
| `peapress start` / `peapress serve` | One-click: install if needed, build if stale, serve + open browser |
| `peapress setup` | Install + build once, then exit |
| `peapress build [--drafts] [--no-images] [--json]` | Build the site into `dist/` |
| `peapress dev` | Watch mode + dev server at `http://localhost:8080` |
| `peapress new <name> [collection] [--force]` | Scaffold a new content file |
| `peapress ai --prompt "..." --title "..." --collection posts [--tags a,b]` | Generate new content via AI |
| `peapress deploy serve \| config <target>` | Preview the build / write host config |
| `peapress publish <target>` | Validate + build + audit + host config (netlify, vercel, github-pages, cloudflare-pages, firebase) |
| `peapress multi [siteDir]` | Build multiple sites from sites.yaml |
| `peapress validate [--strict] [--json]` | Content/frontmatter/link checks |
| `peapress audit [--json] [--external]` | dist/ SEO/a11y + broken-link crawl (+ external URLs with --external) |
| `peapress doctor [--json]` | Environment/project health |
| `peapress smoke [--json]` | Quick smoke tests |
| `peapress search <query> [siteDir] [--limit N] [--json]` | Search the built site index |
| `peapress clean [siteDir]` | Remove `dist/`, `dist-sites/` and `.cache/` |
| `peapress theme list\|install\|use\|new` | Manage themes |
| `peapress mcp` | Start the MCP stdio content server |
| `peapress --version` / `peapress --help` | Version / grouped help |

Every command also accepts `--site <dir>`; check commands accept `--json`.

---

## 2. End-to-End: Build Your First Site

### Step 1 — Content
Create `src/index.md` (or any `.md` under `src/`):

```markdown
---
title: Home
slug: /
---
# Welcome

Hello **world**.
```

### Step 2 — Template
Edit `templates/default.njk` (extends `base.njk`) or add `templates/post.njk` for posts.

### Step 3 — Build
```bash
node peapress.js build
```

### Step 4 — Verify
Check `dist/index.html`, `dist/feed.xml`, `dist/sitemap.xml`, `dist/robots.txt`.

---

## 3. Developer Guide

### Architecture
```
peapress.js          → CLI (build / dev / new / ai / multi)
lib/builder.js       → scan → parse → collections → render → write + SEO/artifacts
lib/parser.js        → frontmatter (gray-matter) + markdown (markdown-it)
lib/renderer.js      → Nunjucks templates + layouts + JSON-LD + reading time + contact form
lib/config.js        → site config (YAML/JSON)
lib/plugins.js       → hook registry (build:before / build:after)
lib/dev-server.js   → chokidar watcher + HTTP server
lib/image.js        → responsive WebP optimization (srcset + <picture>)
lib/ai.js           → OpenAI content generation (peapress ai)
lib/mcp-server.js   → stdio MCP server (list_pages, search tools/resources)
templates/           → modern Starter theme (templates + theme.css design system)
themes/              → installable theme catalog (clean, aurora, midnight, editorial, docs, portfolio)
src/                 → content + _data
static/              → static assets
dist/                → generated output
```

### Key modules
- **Builder** (`lib/builder.js`): core pipeline; generates feeds, sitemap, robots, search index, llms, mcp, budgets; also image optimization wiring
- **Renderer** (`lib/renderer.js`): template resolution + JSON-LD + reading time + contact form rendering
- **Parser** (`lib/parser.js`): frontmatter + markdown; returns `slug`, `url`, `collection`, `draft`, `excerpt`, `description`, `categories`
- **Image** (`lib/image.js`): responsive WebP variants + `<picture>` srcset replacement
- **AI** (`lib/ai.js`): OpenAI Chat Completions; used by `peapress ai`
- **MCP** (`lib/mcp-server.js`): stdio MCP server; tools `list_pages`, `search`; resources `site://page/...`
- **Themes** (`lib/themes.js`, `lib/theme.js`): bundled theme catalog, `theme install/use/list`, custom theme scaffolding

### Environment variables / config
- `config.yaml` → `site`, `pagination`, `theme`, `budgets`, `plugins`, `ai.apiKey`
- `src/_data/site.json` → `site.title`, `site.tagline`, `site.author`, `site.baseUrl`, `site.languages`, `site.analytics`, `site.comments`

---

## 4. Frontend / Content Editor Guide

### Content file anatomy
```markdown
---
title: Hello World
date: 2026-11-16
slug: /blog/hello-world/
collection: posts
tags: [demo, peapress]
draft: false
description: Custom meta description
---
# Hello World
```

### Field reference
| Field | Purpose |
|---|---|
| `title` | Page title (SEO, templates) |
| `date` | Post date (sorting, RSS, JSON-LD) |
| `slug` / `url` / `permalink` | Output URL |
| `collection` | Group (posts/blog/docs…) |
| `tags` | Tag taxonomy → tag pages + search |
| `category` / `categories` | Category taxonomy |
| `draft` / `status` | Draft exclusion |
| `excerpt` / `description` | Summary → lists/SEO |
| `layout` / `template` | Layout/template override |
| `lang` | i18n language |

### Image sizing & optimization
Images in Markdown are automatically optimized during build:

```markdown
![Alt text|width=800](assets/photo.jpg)
```

**What happens automatically:**
- `sharp` generates responsive WebP variants at widths: 400w, 800w, 1200w, 1600w
- A PNG/JPEG fallback is kept at max width
- The `` is replaced with a `<picture>` element using `srcset` + `sizes`
- `loading="lazy"` and `decoding="async"` are added for performance
- Variants are written to `dist/assets/img/`

Override width per-image with the `|width=N` suffix in Markdown.

### Editing workflow
1. Edit `src/**/*.md`
2. `start.bat --dev` (Windows) or `./start.sh --dev` (Linux/macOS) → auto rebuild + serve + browser
3. Preview at `http://localhost:8080`
4. `node peapress.js build` → deploy-ready `dist/`

Tip: for simply viewing an already-built site, use `start.bat` / `./start.sh` without `--dev` — it skips the watcher and any unnecessary rebuild, so the site opens almost immediately.

### Themes
The modern Starter theme is used by default. Install additional themes at any time:

```bash
node peapress.js theme list
node peapress.js theme install editorial --use
node peapress.js build
```

Switch or create themes with `theme use <name>` and `theme new <name>`. Themes inherit Starter templates and override `theme.css` tokens; see `THEMES.md` for the full catalog and customization details.

### Contact form
Frontmatter `form: {endpoint, fields[]}` renders `<form class="peapress-form">` with inputs + submit button.

Example frontmatter:
```yaml
form:
  endpoint: https://formspree.io/f/your-form-id
  fields:
    - name: name
      label: Name
      required: true
    - name: email
      label: Email
      type: email
      required: true
    - name: message
      label: Message
      required: true
```

Rendered form HTML:
```html
<form class="peapress-form" method="post" action="https://formspree.io/f/your-form-id">
  <input type="text" name="name" placeholder="Name" required />
  <input type="email" name="email" placeholder="Email" required />
  <input type="text" name="message" placeholder="Message" required />
  <button type="submit">Send</button>
</form>
```

---

## 5. Integrations Guide

### Decap CMS (`static/admin/index.html`)
Git-backed CMS pointed at `src/` (`base_dir: /src`). Update `backend.repo` to your repo.

### Analytics (`site.analytics`)
```json
"site": { "analytics": [ { "src": "https://example.com/script.js", "async": true } ] }
```

### Comments (`site.comments`)
```json
"site": { "comments": { "provider": "utterances", "repo": "user/repo", "issueTerm": "pathname", "theme": "github-light" } }
```

### CI (GitHub Actions)
`.github/workflows/deploy.yml` — build + deploy `dist/` to GitHub Pages.

### AI / agents
- `dist/llms.txt`, `dist/llms-full.txt`, `dist/mcp.json` — machine-readable site content.

---

## 6. How to Implement New Features

### Add a new template
1. Create `templates/<name>.njk` extending `base.njk`.
2. Set `template: <name>` in frontmatter.

### Add a new collection
1. Put content in `src/<collection>/`.
2. Posts default to `post` template; lists use `template: list`.

### Add a new SEO field
- Extend `lib/renderer.js` JSON-LD / `templates/base.njk` head tags.

### Add a new artifact
- Add generator in `lib/builder.js` (pattern: `generateX(outDir, ...)`).

### Add a plugin
```js
registerPlugin({
  name: 'my-plugin',
  hooks: {
    'build:before': (data) => { /* mutate */ return data; },
    'build:after': (data) => data,
  },
});
```
or via `config.yaml` → `plugins: [{ name: ..., hooks: {...} }]`.

---

## 7. How to Develop the Site (Dev Workflow)

```bash
node peapress.js dev      # watch + serve :8080
node peapress.js build    # production build
node peapress.js new post blog
```

Watch targets: `src/`, `templates/`, `config.yaml`, `_data/`.

---

## 8. Deployment

`dist/` contains: HTML pages, assets, `feed.xml`, `sitemap.xml`, `robots.txt`, `llms*.txt`, `mcp.json`, `search.json`.

Deploy to any static host. CI preset included for GitHub Pages.

### Deploying under a sub-path (GitHub Pages project sites)

Set `site.baseUrl` to the full public URL, including the repository path:

```json
{ "site": { "baseUrl": "https://username.github.io/PeaPress" } }
```

PeaPress derives `site.basePath` (`/PeaPress`) from it and prefixes every internal link, stylesheet, script and search request. You can also set `site.basePath` explicitly (for example `""` for the domain root) when it should differ from the `baseUrl` path. The local dev server mounts `dist/` at the same path, so previews match production.

---

## 9. AI Integration Guide

PeaPress includes built-in AI tooling so you can generate site content via automation using your own OpenAI API key.

### Set up your API key

Set your OpenAI API key as an environment variable:

```bash
export OPENAI_API_KEY=sk-...
```

On Windows (PowerShell):
```powershell
$env:OPENAI_API_KEY = "sk-..."
```

You can also add it to `config.yaml` under `ai.apiKey`.

### Generate content with AI

```bash
peapress ai --prompt "Why static sites are fast" \
            --title "Why Static Sites Are Fast" \
            --collection posts \
            --tags performance,webdev
```

| Flag | Purpose |
|------|---------|
| `--prompt` | Topic to generate content about |
| `--title` | Page title |
| `--collection` | Content collection (default: `posts`) |
| `--tags` | Comma-separated tags |

This calls the OpenAI Chat Completions API, writes YAML frontmatter + Markdown to a new file under `src/<collection>/`, ready for `peapress build`.

### End-to-end AI workflow

1. Set `OPENAI_API_KEY`
2. `peapress ai --prompt "..." --title "..." --collection posts`
3. `node peapress.js dev` — preview generated content
4. `node peapress.js build` — deploy-ready site

### AI output artifacts (for LLMs & agents)
- `dist/llms.txt`, `dist/llms-full.txt`, `dist/mcp.json` — machine-readable site content.

---

## 10. Multi-Site Builds

PeaPress can build multiple sites from a single configuration using `sites.yaml`. Each site can have its own theme, pagination, and output directory while sharing the same content root.

### Define sites in `sites.yaml`

```yaml
sites:
  home:
    name: home
    site:
      title: "Home Page"
      tagline: "Welcome to the home page"
    theme: "clean"
    pagination:
      perPage: 5
    outputDir: "dist/home"

  blog:
    name: blog
    site:
      title: "Blog"
      tagline: "Blog posts and articles"
    theme: "aurora"
    pagination:
      perPage: 5
    outputDir: "dist/blog"

  contact:
    name: contact
    site:
      title: "Contact Us"
      tagline: "Contact information and form"
    theme: "midnight"
    outputDir: "dist/contact"
```

### Build all sites

```bash
peapress multi
```

This builds each site defined in `sites.yaml` into its own output directory under `dist/`.

### Per-site configuration options

| Option | Description |
|--------|-------------|
| `name` | Site identifier (used for output folder naming) |
| `site.title` | Site title (SEO, templates) |
| `site.tagline` | Site tagline |
| `site.author` | Author name |
| `site.baseUrl` | Base URL for canonical links |
| `site.basePath` | Deployment sub-path (defaults to the path in `site.baseUrl`) |
| `theme` | Theme name (`default`, `clean`, `aurora`, `midnight`, `editorial`, `docs`, `portfolio`, or custom) |
| `pagination.perPage` | Posts per page |
| `outputDir` | Output directory (relative to repo root) |
| `plugins` | Site-specific plugin list |
| `budgets` | Performance budgets for this site |

---

## 11. Platform features: schemas, i18n, islands

### Content schemas

Constrain frontmatter per collection in `config.yaml`:

```yaml
schemas:
  posts:
    title: { type: string, required: true }
    date: { type: date, required: true }
    tags: { type: array }
    rating: { type: number }
```

Types: `string`, `number`, `boolean`, `date`, `array`, `object`, `any`.
Unknown fields stay allowed. `peapress validate` warns; `--strict` (and
`publish`) fails the build on violations.

### Multilingual sites (i18n)

Set `site.languages` (first entry is the default) and mirror content under a
language folder:

```text
src/about.md          → /about/        (en, default)
src/es/about.md       → /es/about/     (es)
src/blog/post.md      → /blog/post/
src/es/blog/post.md   → /es/blog/post/
```

Pages sharing the same path across languages are linked automatically:
correct `hreflang` alternates, `<html lang>`, and per-language feeds
(`/feed.xml`, `/es/feed.xml`). Explicit `slug:` values are prefixed with the
language automatically. List templates can filter `collections` by
`page.lang` to show one language at a time.

### Web components & islands

Drop interactive elements into any Markdown page with standard web
components — no framework:

```markdown
<pea-counter initial="3" step="2" label="likes"></pea-counter>
<script type="module" src="/components/pea-counter.js"></script>
```

Ship component files from `static/components/` (copied to `dist/`, fingerprinted
when referenced). The starter ships a small library:

- `pea-counter` — like/step counter island (shadow DOM).
- `pea-theme-toggle` — icon-only light/dark switch (enable with
  `"themeToggle": true` in `src/_data/site.json`).
- `pea-accordion` — FAQ accordion on native `<details>`, optional `single`.
- `pea-tabs` — ARIA tab interface (click + arrow keys).
- `pea-dialog` — modal on the native `<dialog>` element.
- `pea-slider` — hero/content slider (autoplay, arrows, dots, keyboard).
- `pea-copy` — copy-to-clipboard button for code snippets.
- `pea-toc` — table of contents generated from the page's headings.

Style encapsulated components with shadow DOM so theme CSS never leaks in
or out; light-DOM components (accordion, tabs, slider) inject scoped
styles and inherit your theme colors.

### Scheduled publishing & related posts

Set `publishAt: 2026-12-24` (or a future `date:`) and the page stays out of
production builds until that moment — preview anytime with
`peapress build --drafts`. `validate` warns about scheduled pages.

Post templates get `page.related` (same collection, shared tags first) in
addition to `newerPost`/`olderPost`; the starter `post.njk` renders a
"Related posts" section automatically.

### Plugins, themes, MCP

```bash
peapress plugin new footer-note     # scaffold plugins/footer-note.js (wire in config.plugins)
peapress plugin list                # local plugins in plugins/
peapress theme check midnight       # manifest + templates + stylesheet validation
peapress theme install npm:my-theme --use   # or a git+https:// URL
peapress mcp                        # tools/list_pages, search, get_page (offset/limit paging), resource templates
```

Parsed pages are cached in `.cache/parse-cache.json` (keyed by file
mtime/size + parser options), so repeat builds skip Markdown rendering for
unchanged files. Delete `.cache/` to force a cold build.

### Programmatic API & MCP tools

Everything the CLI does is also available as a library — `require('peapress/api')`
from a project that depends on PeaPress:

```js
const peapress = require('peapress/api');

const { site } = await peapress.loadSite('./my-site');   // config + _data + merged site
const result = await peapress.build({ siteDir: './my-site', includeDrafts: false });
const report = await peapress.validateSite('./my-site', { strict: true });
const audit = peapress.auditDist('./my-site/dist', site);
peapress.themes.listThemes('./my-site');                 // catalog + install state
peapress.deploy.writeTargetConfig('./my-site', 'netlify', site, config);
peapress.plugins.registerPlugin({ name: 'x', hooks: { 'build:after': (r) => r } });
const parsed = await peapress.parseMarkdownFile('./my-site/src/post.md', './my-site');
```

The API re-exports the same modules the CLI uses (`build`, `loadSite`,
`validateSite`, `auditDist`, `doctor`, themes, deploy, init, plugins,
schemas, redirects) — no parallel implementation to drift.

The MCP server (`peapress mcp`) exposes the same site data to AI tools:
`list_pages`, `search`, paginated `get_page`, plus `site_info` (title,
base URL/path, languages, theme, page count) and `list_collections`
(per-collection page counts and URLs), and the `site://page/{slug}`
resource template.

### Admin interface (Decap CMS at /admin)

The shipped admin (`static/admin/index.html`, copied into new sites)
has three sections — point its GitHub backend `repo` at your repository
first (see the TODO comment in the file):

- **Blog Posts** — create/edit posts in `src/blog` (title, date,
  description, tags, draft toggle, body).
- **Pages** — create/edit pages anywhere under `src/`.
- **Site Settings** — edits `src/_data/site.json`: SEO fields (title,
  tagline, base URL incl. sub-path, languages), header navigation links
  (`nav` — empty means automatic page-based menu; items may include
  `children` for dropdown menus), theme toggle,
  comments provider/repo (utterances; moderation happens on GitHub
  Issues) and analytics scripts.

After saving in the CMS, rebuild (`peapress build`) to publish changes.

---

*Generated with PeaPress*