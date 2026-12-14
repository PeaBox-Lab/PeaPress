// <pea-tabs> — accessible tab interface (ARIA tabs pattern).
//
// Usage:
//   <pea-tabs>
//     <div role="tablist">
//       <button role="tab" data-tab="npm">npm</button>
//       <button role="tab" data-tab="yarn">Yarn</button>
//     </div>
//     <section role="tabpanel" data-panel="npm">…</section>
//     <section role="tabpanel" data-panel="yarn">…</section>
//   </pea-tabs>
//
// Behaviour: click or ←/→/Home/End keys activate a tab; panels toggle
// via the `hidden` attribute. Preselect with aria-selected="true" on a tab.

function injectTabsStyle() {
  if (document.querySelector('style[data-pea-tabs]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-pea-tabs', '');
  style.textContent = [
    'pea-tabs{display:block}',
    'pea-tabs [role="tablist"]{display:flex;gap:.35rem;flex-wrap:wrap;border-bottom:1px solid color-mix(in srgb,currentColor 22%,transparent);margin-bottom:1rem}',
    'pea-tabs [role="tab"]{font:inherit;font-weight:600;color:inherit;background:transparent;border:0;border-bottom:3px solid transparent;padding:.55rem .9rem;cursor:pointer;opacity:.75}',
    'pea-tabs [role="tab"]:hover{opacity:1}',
    'pea-tabs [role="tab"][aria-selected="true"]{opacity:1;border-bottom-color:currentColor}',
    'pea-tabs [data-panel][hidden]{display:none}',
  ].join('\n');
  document.head.appendChild(style);
}

class PeaTabs extends HTMLElement {
  connectedCallback() {
    injectTabsStyle();
    if (this._ready) return;
    this._ready = true;
    this._tabs = Array.from(this.querySelectorAll('[data-tab]'));
    this._panels = new Map(Array.from(this.querySelectorAll('[data-panel]')).map((p) => [p.getAttribute('data-panel'), p]));
    if (!this._tabs.length) return;

    const activate = (tab, focus) => {
      this._tabs.forEach((t) => {
        const active = t === tab;
        t.setAttribute('aria-selected', String(active));
        t.tabIndex = active ? 0 : -1;
        const panel = this._panels.get(t.getAttribute('data-tab'));
        if (panel) {
          panel.hidden = !active;
          if (active) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
        }
      });
      if (focus) tab.focus();
    };
    this._activate = activate;

    this._tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => activate(tab, false));
      tab.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = this._tabs[(i + 1) % this._tabs.length];
        if (e.key === 'ArrowLeft') next = this._tabs[(i - 1 + this._tabs.length) % this._tabs.length];
        if (e.key === 'Home') next = this._tabs[0];
        if (e.key === 'End') next = this._tabs[this._tabs.length - 1];
        if (next) { e.preventDefault(); activate(next, true); }
      });
    });

    const preselected = this._tabs.find((t) => t.getAttribute('aria-selected') === 'true') || this._tabs[0];
    activate(preselected, false);
  }
}

if (!customElements.get('pea-tabs')) customElements.define('pea-tabs', PeaTabs);
