---
title: Islands & Web Components
slug: /islands/
description: Interactive islands without a framework — drop a web component into any Markdown page and it just works.
---

PeaPress pages are static HTML, but any page can host interactive **islands**
using standard web components — no React, Vue or build step required.

## Try it

<pea-counter initial="3" step="2" label="likes"></pea-counter>

<script type="module" src="/components/pea-counter.js"></script>

## How it works

1. Write `<pea-counter>` (or your own element) anywhere in Markdown or a template.
2. Load its definition once with `<script type="module" src="/components/pea-counter.js">`.
3. Ship the component file from `static/components/` — PeaPress copies it to your site.

The header of this demo uses the same pattern: `<pea-theme-toggle>` switches
between light and dark and remembers your choice. Components live in
`static/components/`; styling inside a component is encapsulated with shadow
DOM so theme CSS never leaks in (or out).

## Why web components?

- **Zero framework lock-in** — plain browser APIs, works on every static host.
- **Progressive enhancement** — the page is fully readable before (and without) JavaScript.
- **Reusable** — drop the same `.js` file into any PeaPress, Astro or Eleventy site.
