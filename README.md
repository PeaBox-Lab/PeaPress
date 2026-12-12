# PeaPress

A modern, file-based static site generator built for **speed, simplicity, and developer experience**.

PeaPress turns Markdown + YAML frontmatter into production-ready static sites with SEO, search, feeds, image optimization, AI content generation, MCP output, themes, plugins, and multi-site builds — with zero database and minimal config.

## Why PeaPress

- **Simple by default**: Markdown files, Nunjucks templates, plain config.
- **Modern output**: SEO meta, Open Graph, JSON-LD, sitemap, RSS, robots, llms.txt, MCP manifest, search index.
- **Dev friendly**: fast CLI, dev server, draft mode, validation, theme scaffolding.
- **Extensible**: plugin hooks, theme overrides, multi-site builds.
- **Ready for AI workflows**: `peapress ai` for content generation + MCP/llms artifacts for agents.

## Quick Start (easiest way)

You need **Node.js 18+** installed once (get the green LTS button at https://nodejs.org/). After that, starting the website is one action.

**Windows:** double-click **`start.bat`**.

**Linux / macOS:** run **`./start.sh`** (first time only: `chmod +x start.sh`, or just run `bash start.sh`).

That's it. The script:

1. installs PeaPress dependencies **only on the first run** (about 10–30 seconds),
2. builds the site only if `dist/` is out of date,
3. starts a local server and opens your browser at `http://localhost:8080`.

Keep the terminal window open while you browse; press `Ctrl+C` or close the window to stop.

| What you want | Windows | Linux / macOS |
|---|---|---|
| Open the site instantly | `start.bat` | `./start.sh` |
| Edit content with live reload | `start.bat --dev` | `./start.sh --dev` |
| Set up once, no server | `start.bat setup` | `./start.sh setup` |
| From a terminal (any OS) | `npm start` / `npm run dev` / `npm run setup` | same |

### Options

- `--no-browser` — start the server without opening a browser tab.
- `PEAPRESS_PORT=3000` — use a different port (e.g. `PEAPRESS_PORT=3000 ./start.sh`; on Windows: `set PEAPRESS_PORT=3000 && start.bat`). If the port is busy, the next free one is used automatically.
- `PEAPRESS_FORCE_BUILD=1` — rebuild even when `dist/` looks up to date.

### Why this is fast to launch

- No repeated `npm install`: dependencies are checked once and cached.
- No unnecessary rebuild: if `dist/` is current, it is served immediately.
- Plain preview mode has no file watcher — use `--dev` only while editing.
- An occupied port never blocks you; the launcher picks the next available one.

For manual builds, use `npm run build`. Generated site is in `dist/`. Serve it on any static host (Netlify, Vercel, GitHub Pages, Cloudflare Pages, S3, nginx).

## CLI

```bash
peapress init <name> [--template cli|starter] [--theme <name>] [--no-install]  # Scaffold a new site
peapress start [siteDir] [--dev] [--no-browser] # Auto-install, auto-build, serve + open browser
peapress serve [siteDir]                        # Alias for start (auto-builds if stale)
peapress setup [siteDir]                        # Install + build once, then exit
peapress build [siteDir] [--drafts] [--json] [--no-images]  # Build static site
peapress dev [siteDir]                          # Watch + local server
peapress new <name> [collection] [--force]      # Scaffold content
peapress ai --prompt "..." --title "..." --collection posts [--tags a,b]
peapress deploy serve [siteDir]                 # Preview the built site
peapress deploy config <target> [siteDir]       # Write Netlify/Vercel/Pages/Cloudflare/Firebase config
peapress publish <target> [siteDir]             # Build + validate + audit + host config
peapress multi [siteDir]                        # Build sites from sites.yaml
peapress validate [siteDir] [--strict] [--json] # Content/frontmatter/link checks
peapress audit [siteDir] [--json]               # Audit dist/ SEO/a11y basics + link crawl
peapress doctor [siteDir]                       # Environment/project health
peapress smoke [siteDir]                        # Quick smoke tests
peapress mcp [siteDir]                          # Start MCP stdio content server
peapress theme list                             # List available/installed themes
peapress theme install <name> [--use] [--force] # Install a bundled theme
peapress theme use <name>                       # Switch active theme
peapress theme new <name>                       # Scaffold a custom theme
```

## Content Model

```md
---
title: Hello World
date: 2026-11-28
slug: /blog/hello-world/
collection: posts
tags: [demo]
draft: false
description: Optional SEO description
---

# Hello
```

Key frontmatter: `title`, `date`, `slug/url/permalink`, `collection`, `tags`, `draft/status`, `description/excerpt`, `layout/template`, `lang`, `form`.

## What You Get

- **Content**: Markdown + frontmatter, drafts, excerpts, tags, collections, pagination
- **SEO**: canonical, OG/Twitter, JSON-LD, sitemap, robots, RSS, SEO/a11y audit
- **DX**: dev server, incremental content rebuilds, validation, doctor, smoke tests, theme scaffolding
- **Performance**: HTML minify, image optimization to WebP `<picture>` srcset, build budgets, build manifest
- **Ecosystem**: async plugin hooks, themes, analytics/comments hooks, Decap CMS config, redirects/404
- **AI/Agents**: `llms.txt`, `llms-full.txt`, `mcp.json`, MCP server (`list_pages/search/get_page`, resource read), AI content command
- **Scale**: multi-site builds via `sites.yaml` with config overrides

## Themes

A modern responsive **Starter** theme is the default. More themes can be installed at any time after PeaPress is installed:

```bash
node peapress.js theme list                    # see the catalog
node peapress.js theme install editorial --use # install + activate
node peapress.js build                         # apply it
```

Available: `default` (starter), `clean`, `aurora`, `midnight`, `editorial`, `docs`, `portfolio`. Set or switch the active theme in `config.yaml`:

```yaml
theme: midnight
```

Themes inherit the Starter templates and override CSS tokens — install one file, no copying required. Create your own with:

```bash
node peapress.js theme new sunset
node peapress.js theme use sunset
```

See [THEMES.md](THEMES.md) for the full catalog, commands and customization guide.

## Plugins

```yaml
plugins:
  - ./plugins/my-plugin.js
```

Plugin hooks (async): `build:before`, `content:afterParse`, `page:beforeRender`, `page:afterRender`, `build:after`, `build:done`. File-path or config-object plugins supported.

## Multi-Site

Define `sites.yaml` and run `peapress multi` to build multiple branded/configured sites from shared content.

## Project Structure

```text
peapress.js
lib/            # builder, parser, renderer, config, plugins, dev-server, ai, mcp-server, image, sites, validate, theme
templates/      # base templates
themes/         # theme overrides
src/            # content + _data
static/         # static assets
dist/           # build output
```

## Status

Build verified: `node peapress.js build`, `node peapress.js multi`, and `node peapress.js setup` pass. Launch with `start.bat` / `start.sh`. See `USER-GUIDE.md` and `ROADMAP.md` for details.