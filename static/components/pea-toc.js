// <pea-toc> — table of contents generated from the page's own headings.
//
// Usage:
//   <pea-toc></pea-toc>
//   <pea-toc target="#main" headings="h2,h3" title="On this page"></pea-toc>
//
// Attributes: target (CSS selector, default "#main"), headings
// (comma-separated tags, default "h2,h3"), title (optional caption).
// Headings without an id get one slugsified from their text.

function injectTocStyle() {
  if (document.querySelector('style[data-pea-toc]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-pea-toc', '');
  style.textContent = [
    'pea-toc{display:block}',
    'pea-toc .pea-toc{border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:14px;padding:1rem 1.25rem;margin:0 0 1.5rem}',
    'pea-toc .pea-toc-title{font-weight:700;margin:0 0 .5rem}',
    'pea-toc ul{margin:0;padding-left:1.1rem}',
    'pea-toc li{margin:.3rem 0}',
    'pea-toc li.toc-l3{margin-left:1rem;font-size:.93em;opacity:.85}',
    'pea-toc a{text-decoration:none}',
    'pea-toc a:hover{text-decoration:underline}',
  ].join('\n');
  document.head.appendChild(style);
}

function slugify(text) {
  return String(text).toLowerCase().trim()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
}

class PeaToc extends HTMLElement {
  connectedCallback() {
    injectTocStyle();
    if (this._ready) return;
    this._ready = true;
    const targetSel = this.getAttribute('target') || '#main';
    const levels = (this.getAttribute('headings') || 'h2,h3').split(',').map((s) => s.trim()).filter(Boolean);
    const root = document.querySelector(targetSel);
    if (!root) return;
    const headings = Array.from(root.querySelectorAll(levels.join(','))).filter((h) => !this.contains(h));
    if (!headings.length) return;
    const used = new Set();
    const items = headings.map((h) => {
      if (!h.id) {
        let base = slugify(h.textContent);
        let id = base;
        let n = 2;
        while (used.has(id) || document.getElementById(id)) { id = `${base}-${n++}`; }
        h.id = id;
      }
      used.add(h.id);
      return `<li class="toc-l${h.tagName.slice(1)}"><a href="#${h.id}">${h.textContent.trim()}</a></li>`;
    }).join('');
    const title = this.getAttribute('title');
    this.innerHTML = `<nav class="pea-toc" aria-label="Table of contents">${title ? `<p class="pea-toc-title">${title}</p>` : ''}<ul>${items}</ul></nav>`;
  }
}

if (!customElements.get('pea-toc')) customElements.define('pea-toc', PeaToc);
