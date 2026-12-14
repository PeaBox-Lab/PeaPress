// <pea-accordion> — accessible FAQ/section accordion built on native
// <details>/<summary>, progressively enhanced (works without JS).
//
// Usage:
//   <pea-accordion single>
//     <details><summary>Question?</summary><p>Answer.</p></details>
//     <details><summary>Question 2?</summary><p>Answer 2.</p></details>
//   </pea-accordion>
//
// Attributes: `single` closes sibling items when one opens.

function injectAccordionStyle() {
  if (document.querySelector('style[data-pea-accordion]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-pea-accordion', '');
  style.textContent = [
    'pea-accordion{display:block}',
    'pea-accordion details{border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:12px;padding:.15rem 1rem}',
    'pea-accordion details+details{margin-top:.6rem}',
    'pea-accordion summary{cursor:pointer;font-weight:650;padding:.7rem 0;list-style:none;display:flex;justify-content:space-between;align-items:center;gap:1rem}',
    'pea-accordion summary::-webkit-details-marker{display:none}',
    'pea-accordion summary::after{content:"\\25BE";transition:transform .25s ease;font-weight:400}',
    'pea-accordion details[open]>summary::after{transform:rotate(180deg)}',
    'pea-accordion details>:not(summary){padding:0 0 .85rem}',
    'pea-accordion details>:not(summary)>:first-child{margin-top:0}',
  ].join('\n');
  document.head.appendChild(style);
}

class PeaAccordion extends HTMLElement {
  connectedCallback() {
    injectAccordionStyle();
    if (this._ready) return;
    this._ready = true;
    const items = Array.from(this.querySelectorAll(':scope > details'));
    if (!this.hasAttribute('single')) return;
    items.forEach((item) => {
      item.addEventListener('toggle', () => {
        if (!item.open) return;
        items.forEach((other) => { if (other !== item) other.open = false; });
      });
    });
  }
}

if (!customElements.get('pea-accordion')) customElements.define('pea-accordion', PeaAccordion);
