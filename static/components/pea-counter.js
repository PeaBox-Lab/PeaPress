// <pea-counter> — a tiny interactive island (web component, no framework).
// Usage anywhere in Markdown/HTML:
//   <pea-counter initial="5" step="2" label="Likes"></pea-counter>
//   <script type="module" src="/components/pea-counter.js"></script>
class PeaCounter extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.count = Number(this.getAttribute('initial') || 0);
    this.step = Number(this.getAttribute('step') || 1);
    this.label = this.getAttribute('label') || 'Count';
  }

  connectedCallback() {
    this.shadowRoot.innerHTML = `
      <style>
        .wrap { display: inline-flex; align-items: center; gap: .6rem; font-family: inherit; }
        button { font: inherit; font-weight: 650; padding: .45rem .8rem; border-radius: 999px;
                 border: 1px solid currentColor; background: transparent; color: inherit; cursor: pointer; }
        button:hover { opacity: .8; }
        .value { min-width: 3ch; text-align: center; font-variant-numeric: tabular-nums; font-weight: 700; }
      </style>
      <span class="wrap">
        <button type="button" data-act="dec" aria-label="Decrease ${this.label}">−</button>
        <span class="value" role="status" aria-live="polite">${this.count}</span>
        <button type="button" data-act="inc" aria-label="Increase ${this.label}">+</button>
        <span>${this.label}</span>
      </span>`;
    this.shadowRoot.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.count += btn.dataset.act === 'inc' ? this.step : -this.step;
        this.shadowRoot.querySelector('.value').textContent = this.count;
      });
    });
  }
}

if (!customElements.get('pea-counter')) customElements.define('pea-counter', PeaCounter);
