---
title: Islands & Web Components
slug: /islands/
description: Interactive components without a framework — counters, accordions, tabs, dialogs, sliders, copy buttons and tables of contents, all from static/components/.
---

PeaPress pages are static HTML, but any page can host interactive **islands**
using standard web components — no React, Vue or build step required.
The starter ships a small component library in `static/components/`;
every demo below is live on this page.

## Counter

<pea-counter initial="3" step="2" label="likes"></pea-counter>

## Accordion

<pea-accordion single>
  <details><summary>Do I need a database?</summary><p>No. Content is Markdown files; the build outputs plain static files you can host anywhere.</p></details>
  <details><summary>Can I use React components?</summary><p>PeaPress islands are framework-free web components by design — the same <code>.js</code> file works in any page, with zero toolchain.</p></details>
  <details><summary>How do I add my own?</summary><p>Drop a <code>.js</code> file in <code>static/components/</code>, define a custom element, and reference it anywhere in Markdown or templates.</p></details>
</pea-accordion>

## Tabs

<pea-tabs>
  <div role="tablist" aria-label="Install options">
    <button role="tab" data-tab="npm">npm</button>
    <button role="tab" data-tab="yarn">Yarn</button>
    <button role="tab" data-tab="pnpm">pnpm</button>
  </div>
  <section role="tabpanel" data-panel="npm"><pre><code>npx peapress init my-site</code></pre></section>
  <section role="tabpanel" data-panel="yarn"><pre><code>yarn dlx peapress init my-site</code></pre></section>
  <section role="tabpanel" data-panel="pnpm"><pre><code>pnpm dlx peapress init my-site</code></pre></section>
</pea-tabs>

## Dialog

<pea-dialog>
  <button class="btn" data-open>Open the dialog</button>
  <dialog>
    <h2>Hello from a modal</h2>
    <p>This dialog uses the native <code>&lt;dialog&gt;</code> element — focus trapping, Esc to close and the backdrop come free.</p>
    <button class="btn" data-close>Close</button>
  </dialog>
</pea-dialog>

## Copy button

<pea-copy><pre><code>npx peapress init my-site</code></pre></pea-copy>

## Slider

Pair `<pea-slider>` with your own slide markup and CSS for hero carousels
with arrows, dots and autoplay — the product homepage runs on it.

## Table of contents

`<pea-toc>` builds a linked contents list from the page's own headings —
drop it at the top of long guides.

## Ship your own

1. Write `<pea-my-widget>` anywhere in Markdown or a template.
2. Load its definition once: `<script type="module" src="/components/pea-my-widget.js"></script>`.
3. Ship the file from `static/components/` — PeaPress copies and fingerprints it.

Components are progressively enhanced: pages stay fully readable before
(and without) JavaScript. Encapsulate internals with shadow DOM where
you don't want theme CSS leaking in — or out.

<script type="module" src="/components/pea-counter.js"></script>
<script type="module" src="/components/pea-accordion.js"></script>
<script type="module" src="/components/pea-tabs.js"></script>
<script type="module" src="/components/pea-dialog.js"></script>
<script type="module" src="/components/pea-copy.js"></script>
