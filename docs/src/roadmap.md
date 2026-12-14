---
title: Roadmap
slug: /roadmap/
description: PeaPress documentation
---

# PeaPress — Product & Technology Roadmap

> Based on a study of the 2025–2026 static site generator landscape
> (Astro, Hugo, Eleventy/11ty, Jekyll, Next.js, Zola, Docusaurus, VitePress, …)
> and the feature sets of Grav, WordPress, and similar tools.

## 1. Industry study — what the landscape looks like in 2026

| Tool | Language | Template / content model | Notable strengths (2026) | Weaknesses relevant to PeaPress |
|---|---|---|---|---|
| **Astro** | JS/TS | Astro components, islands architecture; React/Vue/Svelte/Solid | Zero JS by default, Content Layer API, typed Content Collections, built-in image optimization, multi-framework components, best default for content sites | JS toolchain overhead; adapters/SSR ops complexity |
| **Hugo** | Go | Go templates, Markdown, taxonomies, shortcodes | Fastest builds (~ms/page), single binary, built-in asset pipeline + image processing, unlimited content types, i18n built-in, SEO/comments/analytics shortcodes | Go template learning curve, no modern component model |
| **Eleventy** | JS | Many template languages (Nunjucks, Liquid, Markdown, WebC, JS), data cascade | Lean, zero-JS default, multi-template flexibility, minimal config | Smaller ecosystem/themes than Hugo/Astro |
| **Jekyll** | Ruby | Liquid, blog-aware | Free GitHub Pages native, stable | Slow at scale, Ruby friction, feature velocity low |
| **Next.js** | JS | React, hybrid SSG + SSR + ISR | Best JS-framework story for static+dynamic | React lock-in, build weight |
| **Zola** | Rust | Tera + Markdown | Single binary, fast, compact | Small ecosystem, bespoke integrations |
| **Docusaurus / VitePress** | JS | MDX / Markdown | Docs-specific: versioning, search, MDX | Purpose-built, not general-purpose |

**Cross-cutting trends (2025–2026) across all modern SSGs:**
- **SEO as a first-class build feature**: meta descriptions, Open Graph, Twitter Cards, canonical URLs, robots.txt, sitemap.xml with lastmod, JSON-LD structured data, RSS/Atom feeds, social images.
- **Accessibility**: WCAG 2.2 AA checks on every build (some tools gate CI on them).
- **Multilingual / i18n**: hreflang tags, per-locale feeds/sitemaps, language switching (Hugo, Astro, Zola built-in; Eleventy via plugins).
- **Content authoring**: drafts (`draft: true`), scheduled publishing, excerpts, taxonomies, required frontmatter schemas (Astro Content Collections, seite typed schemas).
- **Images**: responsive `srcset`, WebP, lazy loading, CLS prevention (Hugo, Astro built-in; Eleventy via plugins).
- **DX**: hot reload, incremental builds, content-addressed caching, agentic AI tooling (llms.txt, MCP, agents.txt), CLI audit gates.
- **Headless/Git-based CMS**: Decap CMS (Git-native editing of Markdown files) pairs naturally with flat-file SSGs.

## 2. Gap analysis — what a simple SSG like PeaPress should become

### ✅ Already covered by PeaPress (shipped)
- Markdown + YAML frontmatter content
- Nunjucks templates with layout inheritance
- Collections (blog, pages, docs…)
- Clean static output with pretty URLs
- Dev server + watcher

### 🔴 Essential — should be added next (high priority)
1. **Draft workflow** — `draft: true` in frontmatter; exclude from build (Grav, Astro, Hugo all support this).
2. **Excerpt / summary** — per-post excerpt for collection listings (Astro, Hugo have it built-in).
3. **RSS/Atom feed** — at least RSS 2.0 + sitemap.xml + robots.txt generation (all major SSGs ship this).
4. **SEO toolkit** — per-page meta description, Open Graph, Twitter Card, canonical URL, JSON-LD (Article/BlogPosting), robots.txt, sitemap.xml with `lastmod`.
5. **Taxonomies** — categories + tag pages/feeds (Hugo/Astro taxonomies).

### 🟡 Should-add soon (next releases)
6. Client-side full-text search index (e.g., fuse.js / lunr) — Hugo, Astro, Eleventy all have ecosystems here.
7. Headless CMS integration story: Decap CMS config for Git-based editing (perfect fit for file-based content).
8. Image handling: responsive images / `srcset` / WebP via markdown image attributes.
9. Static asset minification + fingerprinting.

### 🟢 Later / nice-to-have
10. i18n / hreflang / multilingual.
11. Incremental builds / content-addressed caching.
12. Comments + analytics integrations (shortcode/plugin model).
13. Automated accessibility auditing (axe-core) in CI.
14. Plugin API / theme system.

## 3. Future roadmap

### Phase 1 — "Content completeness" (target: v1.1 – v1.3) ✅ SHIPPED
- Drafts, excerpts, listing pages.
- RSS/Atom + sitemap + robots.txt.
- SEO metadata + JSON-LD output.
- Categories & tag taxonomies.

**Shipped in this release:**
- ✅ Drafts (`draft: true` / `status: draft`) excluded from builds — verified with a test post.
- ✅ Auto-generated excerpts (plain text, whitespace-collapsed, 160 chars) + per-page meta description.
- ✅ `dist/feed.xml` (RSS 2.0 + Atom self-link), `dist/sitemap.xml` (with `lastmod`), `dist/robots.txt`.
- ✅ SEO head tags: description, canonical, Open Graph, Twitter Card, `article:published_time`, JSON-LD (`BlogPosting`/`WebPage`).
- ✅ Tag taxonomy pages generated (`/tag/<tag>/`) with post lists.

### Phase 2 — "Developer experience & ecosystem" (target: v1.4 – v2.0) ✅ SHIPPED
- ✅ Client-side full-text search (`/search.json` index + `/search/` page UI).
- ✅ Headless CMS: Decap CMS config (`static/admin/index.html`, Git-backed, `base_dir: /src`).
- ✅ Image pipeline: markdown image sizing via alt text (`![Alt|width=800](img.jpg)` → width + lazy loading).
- ✅ Minification: HTML minified at build (comments stripped, whitespace collapsed); CSS comments stripped.

### Phase 3 — "Scale & multilingual" (target: v2.x) ✅ SHIPPED
- i18n / hreflang / multilingual builds. ✅ (html lang, OG locale, hreflang alternates, site.languages)
- Incremental builds & caching. ✅ (dev-server passes changed files; builder filters to changed content)
- Pagination for large collections. ✅ (/blog/page/2/ style, perPage via config.pagination)

### Phase 4 — "Ecosystem & enterprise" (v2.x+) — ✅ SHIPPED
- ✅ Analytics injection from site data (`site.analytics`).
- ✅ Comments via utterances (`site.comments`).
- ✅ llms.txt + llms-full.txt generation.
- ✅ MCP manifest generation (`mcp.json`).
- ✅ CI integration: GitHub Actions Pages preset (`.github/workflows/deploy.yml`).
- ✅ Plugin API (hooks + config-driven plugins).
- ✅ Theme system (`themes/<name>/templates/` overrides).

### Phase 5 — Future / optional
- ✅ Performance budgets & build-size reporting (page count + total size) — shipped.
- Deep comments + forms integrations (third-party providers).
- Full MCP server runtime / agentic tooling beyond manifests.
- Performance budgets & image optimization pipeline.

## 4. Positioning notes

- PeaPress's niche vs. the giants: simplicity of **Nunjucks + Markdown + YAML + file-based content** (Grav-like authoring) with a modern feature set (Astro/Hugo-like completeness).
- The Git-based content model means **Decap CMS / Front Matter CMS / Tina** are the natural headless-CMS next steps — zero content migration needed.
- Build speed is not a differentiator at PeaPress's current scale, but a simple incremental build could close the gap with Hugo over time.

## 5. Audit-driven roadmap (December 2026)

A code audit re-ordered the roadmap around correctness first, then capability.

### ✅ Shipped in this pass (v2.1 "reliability")
- Binary-safe static asset copying (images, fonts, PDFs were being corrupted by a UTF-8 round-trip).
- Search index de-duplicated by URL and reduced to plain text (70 KB → ~20 KB on the starter site).
- `llms-full.txt` now contains full page content instead of a copy of `llms.txt`.
- RSS feed includes every writing collection (`posts`, `blog`, `articles`, `news`) and the site language.
- Image pipeline: persistent `.cache/` survives full rebuilds, path-hashed filenames prevent collisions, and identical `<img>` tags are each rewritten.
- Incremental builds delete outputs for pages that were deleted or turned back into drafts.
- Nav no longer repeats Home/Search; `hreflang` is only emitted for pages with real translations.
- JSON-LD gains canonical `url`, `mainEntityOfPage`, `dateModified`, and safe `<` escaping.
- Build budgets come from `config.yaml`; validation no longer reports nested `index.md` files as duplicate slugs.
- `js-yaml` declared as a direct dependency; unused `html-minifier` removed.
- Smoke tests now cover search-index uniqueness, `llms-full` content, nav uniqueness and binary asset copying.
- `node:test` unit/integration suite (`npm run test:unit`) for parser, config, builder, image, plugins and validate; `smoke` stays the end-to-end gate.
- Path-based permalinks by default (`blog/post.md` → `/blog/post/`, `blog/index.md` → `/blog/`) with `permalinkStyle: file` as the opt-out, plus duplicate-URL detection at build time.
- Responsive images emit intrinsic `width`/`height` to prevent layout shift.
- Base-path deployment support: `site.basePath` (or the path in `site.baseUrl`) prefixes every internal link, the dev server mounts `dist/` there too, and theme CSS imports stay relative.
- Audit now crawls internal `href`/`src` targets (base-path aware), validates JSON-LD, counts `h1`s, and checks canonical/title/description quality; multi-site output moved to `dist-sites/` so it cannot clobber the main site.
- Image pipeline controls: `build --no-images` (or `images.enabled: false`) skips optimization, and `images.cacheMaxAgeDays` prunes/regenerates stale variants.
- Plugin/theme hardening: documented hook contract (`HOOKS`), plugin validation and per-hook error isolation, theme manifest validation with warnings, and theme names sanitized before filesystem resolution.

### Next (priority order)
1. **Real i18n routing**: per-language content folders, translated URLs, per-locale sitemaps/feeds, and correct `hreflang` (today it is metadata-only).
2. **MCP server**: expose rendered page text (not just the search index), add `get_page` pagination and resource templates.
3. **Audit upgrade**: optional axe-core accessibility checks and Lighthouse budget gates in CI.
4. **Incremental build cache** keyed by content hash (today incremental is dev-server driven and re-parses every file).

## 6. Production platform roadmap (v3.x)

PeaPress today is a local build tool uncomfortable with production: one CI
preset, no project scaffolding, no deploy commands, no environment handling.
This phase turns it into a deploy-anywhere SSG platform in the spirit of
Grav (admin/content model), Astro (DX + adapters) and Eleventy (lean core) —
while keeping the flat-file `src/` + `templates/` + `config.yaml` model.

### Principles
- **Stateless static output**: `dist/` stays a plain folder of HTML/CSS/JS/assets. Hosts provide CDN, TLS and scaling; PeaPress provides a correct, fast build.
- **Adapter model**: one build, many deploy targets. Each target is a directory of config files + a generated redirect/header ruleset + a documented CI command — no vendor SDK in the core.
- **No database, no server runtime**: editing happens via Git, Decap CMS (`/admin`) or the VS Code workspace. We never become a runtime CMS.
- **Dev/prod parity**: the same `basePath` logic that rewrites links locally also drives `_redirects`, caching headers and preview servers.

### Phase 1 — "Deploy anywhere" (v3.0) ✅ SHIPPED
- [x] `peapress init <name> [--template cli|starter] [--theme] [--no-install]` — scaffold a new site from the bundled templates (`templates/`, `static/`, `src/`, `config.yaml`, `package.json`, `.gitignore`, README), honoring `--theme`.
- [x] `peapress deploy serve` — production preview of the current build at the configured base path.
- [x] `peapress deploy config <target> [siteDir] [--out dir]` — generate host configs: `netlify` (`netlify.toml` + `_redirects`), `vercel` (`vercel.json`), `github-pages` (GitHub Actions workflow), `cloudflare-pages` (`_redirects` + `_headers`), `firebase` (`firebase.json`).
- [x] `peapress publish <target> [siteDir]` — build, validate, audit, then write the host config and print the upload/CI command. Refuses to publish when validation or audit fails (`--force` overrides audit errors).

### Phase 2 — "Production correctness" (v3.1) ✅ SHIPPED
- [x] Environment-aware builds: `PEAPRESS_ENV=production|preview|development` merges `environments:` overrides from config.
- [x] Asset fingerprinting (content-hashed CSS/JS filenames) with an HTML reference rewriter, `dist/assets.json` manifest and long-cache headers in every adapter; opt out with `assets.fingerprint: false`.
- [x] Redirect engine (`lib/redirects.js`): normalized rules, target/chain/loop validation at build time, compiled into host rules for every adapter.
- [x] `robots.txt` per environment (preview/development emit `Disallow: /`).
- [x] Structured build report (`dist/.peapress-report.json`): page/file counts, byte budgets, image bytes, env and basePath.

### Phase 3 — "Content & i18n at scale" (v3.2) ✅ SHIPPED
- [x] Real i18n routing: `src/<lang>/` trees with fallback, per-locale URLs, feeds, sitemaps and hreflang (replaces today's metadata-only `languages`).
- [x] Content collections with schemas (frontmatter) validated in `validate --strict`; drafts/scheduled publishing (`publishAt`).
- [x] Incremental content-hash build cache (`.cache/parse-cache.json`) so large sites rebuild fast without the dev server.
- [x] Related posts, prev/next wiring as first-class template data.

### Phase 4 — "Ecosystem & DX" (v3.3+) ✅ MOSTLY SHIPPED
- [x] Plugin SDK: documented hook payloads, `peapress plugin new/list`, local `plugins/` registry.
- [x] Theme SDK: `theme check`, remote theme install from npm (`npm:<pkg>`) or git URL.
- [x] VS Code settings preset and Front Matter CMS config (`.frontmatter.json`) in `init` output, alongside Decap.
- [x] MCP server upgrade: `get_page` offset/limit pagination, resource templates.
- [x] Accessibility audit heuristics (heading order, duplicate ids, unlabeled controls, empty buttons/links) in `peapress audit`; Lighthouse gates remain optional CI add-ons.
- [x] `peapress create` alias for `init`; docs site under `docs/` built by PeaPress itself; `CHANGELOG.md` + version 3.3.0 release.

### Positioning
Astro owns the JS component story; Hugo/Zola own raw speed; Eleventy owns
lean template flexibility; Grav owns admin-first content. PeaPress's niche is
**the smallest production-ready file-based SSG**: clone a folder, run one
command, deploy the folder anywhere — with SEO, search, feeds, images and
agent artifacts (`llms.txt`, MCP) generated by default.

## 8. What it takes to replace Astro / Grav / Eleventy

Honest gap analysis (Dec 2026), and what this codebase would need:

| Capability | Astro | Grav | Eleventy | PeaPress | Status |
|---|---|---|---|---|---|
| Component model (React/Vue/Svelte islands) | ✅ | — | partial | web components | ✅ islands via `<pea-*>` custom elements; framework adapters deliberately out of scope |
| Client router / view transitions | ✅ | — | — | ❌ | Not built; static MPA is the model |
| Typed content collections | ✅ schemas | blueprints | data cascade | ✅ `config.schemas` | ✅ built (validate strict-mode gates) |
| Admin panel | via CMS | ✅ | — | Decap (`/admin`) | ✅ retained; Grav-style native admin out of scope |
| Accounts/auth, dynamic backends | via host | ✅ | — | ❌ | Out of scope: static output + host services (forms/comments) |
| i18n routing | ✅ | ✅ | plugins | ✅ `src/<lang>/` | ✅ built: prefixed URLs, hreflang, per-lang feeds/sitemaps |
| Incremental builds | ✅ | ✅ | ✅ | dev-server only | Remaining (Phase 3 content-hash cache) |
| Deploy adapters | ✅ | — | — | 5 targets | ✅ (static targets; SSR/server adapters out of scope) |
| Docs-grade features | Starlight | ✅ | plugins | docs theme | Partial; versioning not built |

**Positioning decision:** PeaPress will not chase Astro's framework-component
story or Grav's runtime admin. The replacement wedge is *Eleventy-class
flexibility at Grav-class simplicity*: one folder, one command, deploy
anywhere, with typed content, real i18n, web-component islands and agent
artifacts by default. Remaining work to deepen that wedge: content-hash
incremental cache (Phase 3), scheduled publishing, and a GitHub-hosted docs
site built with PeaPress itself (Phase 4).

## 7. Revamp plan (December 2026) — structure, UI, CLI

A three-agent audit (code structure, templates/UI, CLI/docs) drove this revamp.
All features are retained; the work removes duplication, fixes correctness bugs,
and makes the surface simple enough for a first-time user.

### Iteration 1 — Structure & bugfixes ✅ SHIPPED
- [x] `lib/site.js`: single source for merged site config + basePath (+env), content-dir resolution, `_data` loading (YAML parsed properly, not via gray-matter).
- [x] Fix AI double-write bug (`ai.js` embedded generated content in the returned frontmatter, and the CLI wrote it again).
- [x] Fire `content:afterParse` once per real page (not twice).
- [x] MCP manifest version aligned with the server (2.0.0); dead code removed (`COLLECTION_SKIP`).
- [x] Launcher dependency check includes `js-yaml` and the MCP SDK; `engines.node >= 18` declared; `.dockerignore` added.
- [x] `new` refuses to overwrite existing files without `--force`; README CLI block synced (init/deploy/publish/mcp).

### Iteration 2 — UI revamp ✅ SHIPPED
- [x] Content H1s demoted to H2 at parse time; CSS `.hero + .prose h1` hack removed.
- [x] Hero + latest-posts blocks only on the homepage; list pages render their body content.
- [x] Real 404 template (full chrome) written to both `404/index.html` and `404.html`; excluded from sitemap/search/llms/MCP indexes.
- [x] Nav de-duplicated with `aria-current`; form/comments inside `<main>` with proper `label for`/`id`, textarea and autocomplete.
- [x] Search: `role="search"` form, `?q=` sync, loading/empty/error/no-results states, excerpts in hits, `<noscript>` fallback.
- [x] Post prev/next navigation; print stylesheet; `clean` theme dark-mode fix; dead `static/style.css` removed; demo posts gain descriptions.

### Iteration 3 — CLI cleanup ✅ SHIPPED
- [x] Grouped help (Create / Develop / Build & ship / Check / Extend); `mcp` documented; duplicate Usage+Commands lists merged.
- [x] `--version`/`-V`; uniform `--site <dir>` (positionals kept for compatibility); `--json` envelopes on doctor/smoke (build/validate/audit already had it).
- [x] `multi [siteDir]` honors its argument; unknown commands print help to stderr with exit 1.
- [x] USER-GUIDE §1 command table synced (init/deploy/publish/mcp/--site/--json); README already synced in iteration 1.

### Iteration 4 — QA & proof ✅ SHIPPED
- [x] Full unit suite (59 tests) + smoke + build/validate/audit green; audit reports zero issues on the demo site.
- [x] Docker demo image (`Dockerfile` + `docker/nginx.conf`) builds and serves the site: pretty URLs, fingerprinted-asset caching, real 404 status.
- [x] Screenshots (Firefox via Playwright) of home/blog/post/tag/search/contact/about/404 + mobile widths saved under `screenshots/`.
