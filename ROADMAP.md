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

### Phase 1 — "Content completeness" (target: v1.1 – v1.3)
- Drafts, excerpts, listing pages.
- RSS/Atom + sitemap + robots.txt.
- SEO metadata + JSON-LD output.
- Categories & tag taxonomies.

### Phase 2 — "Developer experience & ecosystem" (target: v1.4 – v2.0)
- Client-side search.
- Headless CMS (Decap) support.
- Image pipeline (responsive/WebP).
- Minification.

### Phase 3 — "Scale & multilingual" (target: v2.x)
- i18n / hreflang / multilingual builds.
- Incremental builds & caching.
- Pagination for large collections.

### Phase 4 — "Ecosystem & enterprise" (v2.x+)
- Plugin API and theme system.
- Comments, analytics, forms.
- CI integration (GitHub Actions presets), agentic tooling (llms.txt).

## 4. Positioning notes

- PeaPress's niche vs. the giants: simplicity of **Nunjucks + Markdown + YAML + file-based content** (Grav-like authoring) with a modern feature set (Astro/Hugo-like completeness).
- The Git-based content model means **Decap CMS / Front Matter CMS / Tina** are the natural headless-CMS next steps — zero content migration needed.
- Build speed is not a differentiator at PeaPress's current scale, but a simple incremental build could close the gap with Hugo over time.
