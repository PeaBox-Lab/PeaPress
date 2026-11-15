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

---

## 1. Getting Started

### Prerequisites
- Node.js 18+
- npm

### Install & build
```bash
npm install
node peapress.js build
```

Output goes to `dist/` — deployable to any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages, S3, Apache, nginx).

### CLI commands
| Command | Description |
|---|---|
| `peapress build` | Build the site into `dist/` |
| `peapress dev` | Watch mode + dev server at `http://localhost:8080` |
| `peapress new <name> [collection]` | Scaffold a new content file |
| `peapress ai --prompt "..." --title "..." --collection posts [--tags a,b]` | Generate new content via AI |
| `peapress --help` | Show help |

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
peapress.js          → CLI (build / dev / new / help)
lib/builder.js       → scan → parse → collections → render → write + SEO/artifacts
lib/parser.js        → frontmatter (gray-matter) + markdown (markdown-it)
lib/renderer.js      → Nunjucks templates + layouts + JSON-LD
lib/config.js        → site config (YAML/JSON)
lib/plugins.js       → hook registry (build:before / build:after)
lib/dev-server.js   → chokidar watcher + HTTP server
templates/           → Nunjucks templates
src/                 → content + _data
static/              → static assets
dist/                → generated output
```

### Key modules
- **Builder** (`lib/builder.js`): core pipeline; generates feeds, sitemap, robots, search index, llms, mcp, budgets.
- **Renderer** (`lib/renderer.js`): template resolution + JSON-LD generation.
- **Parser** (`lib/parser.js`): frontmatter + markdown; returns `slug`, `url`, `collection`, `draft`, `excerpt`, `description`, `categories`.
- **AI** (`lib/ai.js`): OpenAI-powered content generation used by `peapress ai`.

### Environment variables / config
- `config.yaml` → `site`, `pagination`, `theme`, `budgets`, `plugins`.
- `src/_data/site.json` → `site.title`, `site.tagline`, `site.author`, `site.baseUrl`, `site.languages`, `site.analytics`, `site.comments`.

---

## 4. Frontend / Content Editor Guide

### Content file anatomy
```markdown
---
title: Hello World
date: 2026-01-15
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

### Image sizing
```markdown
![Alt text|width=800](assets/photo.jpg)
```

### Editing workflow
1. Edit `src/**/*.md`
2. `node peapress.js dev` → auto rebuild + serve
3. Preview at `http://localhost:8080`
4. `node peapress.js build` → deploy-ready `dist/`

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

### AI Integration Guide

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
