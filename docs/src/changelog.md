---
title: Changelog
slug: /changelog/
description: PeaPress documentation
---

# Changelog

All notable changes to PeaPress are documented here. Versions follow
[major.minor.patch](https://semver.org): minor = new capability,
patch = fixes.

## 3.11.0 — Brand byline

- Optional `site.byline` renders small uppercase text under the
  header wordmark (e.g. "by PeaBox"), for publisher branding.

## 3.10.1 — Wordmark logo

- Starter brand is now a text wordmark (bold site title + accent dot)
  instead of a letter tile; favicon is an abstract gradient pea-dot.

## 3.10.0 — Dropdown nav, hero bands, popular search

- `site.nav` items may carry `children`, rendered as an accessible
  dropdown menu (hover + focus-within) in the starter header.
- Inner pages get a hero band (gradient panel, title, lede and a
  page-specific illustration via `heroInclude`) instead of a bare
  header + centred image.
- Search page gains a server-rendered "Most popular right now" section.

## 3.9.0 — API: build reports; Midnight footer light-mode fix

- `peapress.getBuildReport(siteDir)` reads `dist/.peapress-report.json`
  (null when no build exists) for dashboards/CI consumption.
- Midnight theme footer now uses `var(--surface)` instead of a hard-coded
  dark background, so footer text stays contrast-correct when the user
  toggles to light mode.

## 3.8.0 — Parallel builds & external link audit

- Pages and tag pages render through a bounded 4-way concurrency pool
  (image work overlaps instead of serializing); result order preserved.
- `peapress audit --external` optionally fetches external URLs and
  warns on HTTP failures/unreachable hosts (also exported as
  `checkExternalLinks` in the API).
- Audit reports now include the collected external links list.

## 3.7.0 — CLI ergonomics & plugin loading

- `peapress search <query>` queries the built search index from the
  terminal (also `peapress.searchSite` in the API).
- `peapress clean` removes `dist/`, `dist-sites/` and `.cache/`.
- Plugins load by bare package name from `node_modules` as well as by
  file path (`plugins: [my-plugin]`).
- Unchanged pages are no longer rewritten on rebuild (mtimes preserved
  for deploy sync).
- Language switcher in the starter header when translations exist.
- `new`/`ai` honor `--site`.

## 3.6.0 — Developer API, MCP tools & admin sections

- Programmatic API at `peapress/api`: build, loadSite, parse, validate,
  audit, doctor, themes, deploy, init, plugins, schemas, redirects —
  the same modules the CLI uses.
- MCP server gains `site_info` and `list_collections` tools; the CLI
  passes merged site data in.
- Admin (Decap) upgraded: pinned bundle, proper widgets, Blog Posts and
  Pages management, and a Site Settings section for SEO fields,
  header navigation links (`site.nav`, honored by the starter header),
  comments provider/repo and analytics.
- Starter header nav is data-driven when `site.nav` is set.

## 3.5.0 — Five new themes

- Sunset, Ocean, Forest, Paper and Graphite join the bundled catalog
  (12 themes total), each with light + dark token sets.
- Screenshots and preview images for the new themes; showcase pages
  in the demo site updated.

## 3.4.0 — Web component library

- Six new core components in `static/components/`: `pea-accordion`
  (native-details FAQ), `pea-tabs` (ARIA tabs), `pea-dialog` (native
  modal), `pea-slider` (autoplay hero/content slider), `pea-copy`
  (clipboard button for snippets) and `pea-toc` (generated table of
  contents). All progressively enhanced, no framework.
- `pea-theme-toggle` is now icon-only (sun/moon) with an accessible label.
- Demo `src/islands.md` showcases every component live.

## 3.3.1 — Showcase, packaging & Lighthouse fixes

- Theme bundle showcase: per-theme builds/screenshots for all seven
  bundled themes and a `/themes/` gallery page; `init` ships web
  components and skips the demo-only showcase page.
- npm packaging: MIT `LICENSE`, `files` whitelist (71 KB tarball),
  end-to-end `npx peapress@file:` init + build verified.
- Lighthouse-driven fixes: accessible-name matching on card links,
  underlined prose links, inline SVG favicon. Local scores:
  performance 100, accessibility 100, best-practices 96, SEO 100.
- Reproducible QA: `tools/screenshots.js` (demo/docs/themes) and a
  manual-dispatch Lighthouse workflow with category budgets.
- Docs site (built by PeaPress) synced, with Changelog page and
  `npm run docs` / `docs:check` scripts.

## 3.3.0 — Ecosystem & DX

- `peapress plugin new/list` scaffolds and inventories local plugins.
- `theme check` validates manifests/templates; remote themes install from
  `npm:<package>` or git URLs.
- Editor presets in `init` output (`.vscode/settings.json`,
  `.frontmatter.json`); `peapress create` aliases `init`.
- MCP: `get_page` character paging (`offset`/`limit`/`nextOffset`),
  resource templates (`site://page/{slug}`).
- Audit: accessibility heuristics (heading order, duplicate ids,
  unlabeled controls, empty buttons/links).
- The documentation site under `docs/` is built by PeaPress itself.

## 3.2.0 — Content & i18n at scale

- Real i18n routing (`src/<lang>/`, prefixed URLs, hreflang, per-language
  feeds and `<html lang>`).
- Typed content schemas (`config.schemas`) validated by `validate --strict` / `publish`.
- Scheduled publishing via `publishAt` / future dates.
- Content-hash parse cache (`.cache/parse-cache.json`) for fast rebuilds.
- Related posts + prev/next as first-class template data.

## 3.1.0 — Production correctness

- Environment-aware builds (`PEAPRESS_ENV`, `environments:` overrides);
  preview/development `robots.txt` disallows crawling.
- CSS/JS content-hash fingerprinting with `dist/assets.json` manifest and
  long-cache headers in every deploy adapter.
- Redirect engine: normalization + target/chain/loop validation compiled
  into each host target.
- Structured build report (`dist/.peapress-report.json`).

## 3.0.0 — Deploy anywhere

- `peapress init` scaffolds starter/cli projects (themes honored).
- `peapress deploy serve|config` and `peapress publish <target>` for
  Netlify, Vercel, GitHub Pages, Cloudflare Pages and Firebase.
- Web-component islands (`static/components/`, e.g. `pea-counter`,
  `pea-theme-toggle` with `[data-theme]` tokens).

## 2.1.0 — Reliability & revamp

- Binary-safe static copying; deduplicated plain-text search index; real
  `llms-full.txt`; multi-collection RSS; persistent image cache.
- Path-based permalinks, duplicate-URL detection, deployment base paths.
- `node:test` suite, grouped CLI help, `--version`, `--site`, `--json`
  envelopes, Docker demo image.
