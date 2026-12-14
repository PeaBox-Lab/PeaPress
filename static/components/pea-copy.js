// <pea-copy> — copy-to-clipboard button for code snippets.
//
// Usage (wrapping a code block):
//   <pea-copy><pre><code>npx peapress init my-site</code></pre></pea-copy>
//
// Usage (standalone button with explicit text):
//   <pea-copy text="npx peapress init my-site" label="Copy install command"></pea-copy>
//
// Copies the inner <code> text (or the `text` attribute), then briefly
// confirms with a "Copied" state. Falls back to a hidden textarea when
// the async Clipboard API is unavailable.

function injectCopyStyle() {
  if (document.querySelector('style[data-pea-copy]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-pea-copy', '');
  style.textContent = [
    'pea-copy{display:block;position:relative}',
    'pea-copy[data-mode="inline"]{display:inline-block}',
    'pea-copy .pea-copy-btn{position:absolute;top:.5rem;right:.5rem;display:inline-flex;align-items:center;gap:.35rem;font:inherit;font-size:.8rem;font-weight:600;color:inherit;background:color-mix(in srgb,Canvas 70%,transparent);border:1px solid color-mix(in srgb,currentColor 30%,transparent);border-radius:999px;padding:.3rem .7rem;cursor:pointer;opacity:.85}',
    'pea-copy .pea-copy-btn:hover{opacity:1}',
    'pea-copy[data-mode="inline"] .pea-copy-btn{position:static}',
    'pea-copy pre{margin:0}',
  ].join('\n');
  document.head.appendChild(style);
}

const COPY_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>';

async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } finally { ta.remove(); }
}

class PeaCopy extends HTMLElement {
  connectedCallback() {
    injectCopyStyle();
    if (this._ready) return;
    this._ready = true;

    const codeEl = this.querySelector('code');
    const explicit = this.getAttribute('text');
    const text = (explicit !== null ? explicit : (codeEl ? codeEl.textContent : this.textContent) || '').trim();
    const label = this.getAttribute('label') || 'Copy';

    if (!explicit && !codeEl) this.dataset.mode = 'inline';
    if (explicit) this.dataset.mode = 'inline';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pea-copy-btn';
    btn.setAttribute('aria-label', `${label} to clipboard`);
    btn.innerHTML = `${COPY_ICON}<span>${label}</span>`;
    this.appendChild(btn);

    btn.addEventListener('click', async () => {
      const span = btn.querySelector('span');
      try {
        await copyText(text);
        btn.innerHTML = `${CHECK_ICON}<span>Copied</span>`;
      } catch {
        span.textContent = 'Failed';
      }
      setTimeout(() => { btn.innerHTML = `${COPY_ICON}<span>${label}</span>`; }, 1800);
    });
  }
}

if (!customElements.get('pea-copy')) customElements.define('pea-copy', PeaCopy);
