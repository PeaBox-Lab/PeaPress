---
title: Welcome to PeaPress
slug: /
description: Launch, write, theme, build and deploy a PeaPress site in minutes — the complete quick-start guide.
---

PeaPress is a **simple static site generator** inspired by
[Grav](https://getgrav.org), [Astro](https://astro.build) and
[Eleventy](https://www.11ty.dev). Write Markdown with YAML frontmatter, pick a
theme, and get a fast static website in `dist/` — no database, no complex setup.

**On this page:** [Launch](#launch) · [Content](#content) · [Themes](#themes) ·
[Build](#build) · [Deploy](#deploy) · [Commands](#commands) · [Project map](#project-map)

<a id="launch"></a>

## 1. Launch in under a minute

You only need **Node.js 18+** installed once. Get the green LTS button at
https://nodejs.org/ if you do not have it.

**Windows:** double-click **`start.bat`**.

**Linux / macOS:** run **`./start.sh`** (first time: `chmod +x start.sh`, or just
`bash start.sh`).

The launcher does the rest:

1. installs PeaPress dependencies **only on the first run** (~10–30 seconds),
2. builds the site only if `dist/` is out of date,
3. starts a local server and opens your browser at `http://localhost:8080`.

Keep the terminal window open while you browse. Press `Ctrl+C` or close the
window to stop.

| Want to… | Windows | Linux / macOS |
|---|---|---|
| View the site instantly | `start.bat` | `./start.sh` |
| Edit with live reload | `start.bat --dev` | `./start.sh --dev` |
| Set up once, no server | `start.bat setup` | `./start.sh setup` |
| Skip opening a browser | `start.bat --no-browser` | `./start.sh --no-browser` |
| Use another port | `set PEAPRESS_PORT=3000 && start.bat` | `PEAPRESS_PORT=3000 ./start.sh` |

If the chosen port is busy, PeaPress automatically uses the next free one.

<a id="content"></a>

## 2. Create your content

Content lives in `src/`. Every page is a Markdown file with YAML frontmatter at
the top:

```md
---
title: My First Post
date: 2026-11-30
slug: /blog/my-first-post/
collection: posts
tags: [getting-started, demo]
description: A short summary used for SEO and listings.
draft: false
---

# My First Post

Write your content here in **Markdown**.
```

Useful frontmatter:

| Field | What it does |
|---|---|
| `title` | Page title and link text |
| `slug`, `url`, `permalink` | The page URL |
| `collection` | Group pages, e.g. `posts`, `pages`, `docs` |
| `date` | Publish date, used for sorting and RSS |
| `tags`, `categories` | Taxonomy pages and filters |
| `description`, `excerpt` | SEO description and listing summary |
| `draft: true` | Hide the page from production builds |
| `layout`, `template` | Choose a Nunjucks template |
| `lang` | Page language for `hreflang` |
| `form` | Render a simple contact form |

Scaffold a new page from the terminal instead of writing frontmatter by hand:

```bash
node peapress.js new blog/my-first-post posts
```

Then open it in your editor and start writing. With `start.bat --dev` or
`./start.sh --dev`, the browser refreshes after every save.

<a id="themes"></a>

## 3. Choose a theme

The modern **Starter** theme is the default. More themes install after PeaPress
is installed — no file copying needed:

```bash
node peapress.js theme list                     # see the catalog
node peapress.js theme install editorial --use  # install + activate
node peapress.js build                          # apply it
```

| Theme | Name | Best for |
|---|---|---|
| Starter | `default` | General sites, hero + cards, light/dark |
| Clean | `clean` | Minimal monochrome pages |
| Aurora | `aurora` | Colorful gradients and glassy cards |
| Midnight | `midnight` | Dark-first sites |
| Editorial | `editorial` | Magazines and writing |
| Docs | `docs` | Documentation with a sidebar |
| Portfolio | `portfolio` | Personal sites and showcases |
| Sunset | `sunset` | Warm amber, friendly landing pages |
| Ocean | `ocean` | Coastal blues, corporate/SaaS |
| Forest | `forest` | Earthy greens, serif headlines |
| Paper | `paper` | Warm paper tones, reading-first blogs |
| Graphite | `graphite` | Dark slate, understated corporate |

Switch anytime with `node peapress.js theme use <name>`, or create your own with
`node peapress.js theme new <name>`. Themes inherit the Starter templates; you
only override the CSS tokens you want to change. See `THEMES.md` for details.

<a id="build"></a>

## 4. Build for production

```bash
npm run build
# or: node peapress.js build
```

The finished, deploy-ready site is written to `dist/`. It includes:

- optimized HTML, RSS feed, sitemap, robots.txt and search index
- SEO tags, Open Graph, JSON-LD, `llms.txt` and `mcp.json`
- responsive WebP/AVIF images with `srcset`
- the active theme’s `theme.css` and shared `theme-base.css`

Check everything before shipping:

```bash
node peapress.js validate   # content and frontmatter checks
node peapress.js audit      # SEO/a11y basics in dist/
node peapress.js doctor     # environment health
```

<a id="deploy"></a>

## 5. Deploy

`dist/` is plain static files — upload it anywhere:

- **Netlify / Vercel / Cloudflare Pages:** connect your repo, build command
  `npm run build`, publish directory `dist`.
- **GitHub Pages:** use the included `.github/workflows/deploy.yml`.
- **Any web server:** copy the contents of `dist/` into your web root.

Set `site.baseUrl` in `src/_data/site.json` to your real domain before
deploying so canonical URLs and feeds are correct.

<a id="commands"></a>

## 6. Everyday commands

| Command | Use |
|---|---|
| `npm start` | One-click launch, build if stale, open browser |
| `npm run dev` | Launch with live rebuild while editing |
| `npm run build` | Produce the deploy-ready `dist/` |
| `node peapress.js new <name> [collection]` | Scaffold a content file |
| `node peapress.js theme list / install / use / new` | Manage themes |
| `node peapress.js validate` | Check content and links |
| `node peapress.js audit` | Check built HTML |
| `node peapress.js doctor` | Check setup health |
| `node peapress.js smoke` | Run quick smoke tests |
| `node peapress.js multi` | Build all sites in `sites.yaml` |

<a id="project-map"></a>

## 7. Where everything lives

```text
start.bat / start.sh   → one-click launchers
src/                   → your Markdown content + _data/site.json
templates/             → Starter theme templates and design system
themes/                → installable theme catalog
static/                → extra static assets (copied into dist/)
config.yaml            → site settings (theme, pagination, budgets…)
dist/                  → generated website — deploy this folder
USER-GUIDE.md          → full reference guide
THEMES.md              → theme catalog and customization
```

## Need more detail?

Everything on this page is the fastest path from zero to a live site. For the
full reference — plugins, multi-site builds, AI content, MCP, pagination and
more — open **USER-GUIDE.md**. For theme customization, open **THEMES.md**.
Both files are in the project folder.

Built with PeaPress — simple, file-based and fast.
