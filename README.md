# PeaPress

A modern, file-based static site generator built for **speed, simplicity, and developer experience**.

PeaPress turns Markdown + YAML frontmatter into production-ready static sites with SEO, search, feeds, image optimization, AI content generation, MCP output, themes, plugins, and multi-site builds — with zero database and minimal config.

## Why PeaPress

- **Simple by default**: Markdown files, Nunjucks templates, plain config.
- **Modern output**: SEO meta, Open Graph, JSON-LD, sitemap, RSS, robots, llms.txt, MCP manifest, search index.
- **Dev friendly**: fast CLI, dev server, draft mode, validation, theme scaffolding.
- **Extensible**: plugin hooks, theme overrides, multi-site builds.
- **Ready for AI workflows**: `peapress ai` for content generation + MCP/llms artifacts for agents.

## Quick Start

```bash
npm install
node peapress.js build
node peapress.js dev
```

Generated site is in `dist/`. Serve it on any static host (Netlify, Vercel, GitHub Pages, Cloudflare Pages, S3, nginx).

## CLI

```bash
peapress build [siteDir] [--drafts] [--json]    # Build static site
peapress dev [siteDir]                          # Watch + local server
peapress new <name> [collection]                # Scaffold content
peapress ai --prompt "..." --title "..." --collection posts [--tags a,b]
peapress multi [siteDir]                        # Build sites from sites.yaml
peapress validate [siteDir] [--strict] [--json] # Content/frontmatter/link checks
peapress audit [siteDir] [--json]               # Audit dist/ SEO/a11y basics
peapress doctor [siteDir]                       # Environment/project health
peapress smoke [siteDir]                        # Quick smoke tests
peapress mcp [siteDir]                          # Start MCP stdio content server
peapress theme <name>                           # Scaffold themes/<name>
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

Built-in themes: `clean`, `aurora`, `midnight`. Set in `config.yaml`:

```yaml
theme: midnight
```

Create your own:

```bash
peapress theme sunset
```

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

Build verified: `node peapress.js build` and `node peapress.js multi` pass. See `USER-GUIDE.md` and `ROADMAP.md` for details.