// <pea-dialog> — modal dialog built on the native <dialog> element.
//
// Usage:
//   <pea-dialog>
//     <button data-open>Open dialog</button>
//     <dialog>
//       <h2>Title</h2>
//       <p>Content…</p>
//       <button data-close>Close</button>
//     </dialog>
//   </pea-dialog>
//
// Behaviour: [data-open] shows the dialog modally; [data-close] elements
// close it; clicking the backdrop also closes. Esc is native.

function injectDialogStyle() {
  if (document.querySelector('style[data-pea-dialog]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-pea-dialog', '');
  style.textContent = [
    'pea-dialog dialog{border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:16px;padding:1.75rem;max-width:min(34rem,calc(100vw - 2rem));box-shadow:0 24px 60px rgba(0,0,0,.35)}',
    'pea-dialog dialog::backdrop{background:rgba(4,8,20,.55);backdrop-filter:blur(3px)}',
    'pea-dialog dialog > :first-child{margin-top:0}',
  ].join('\n');
  document.head.appendChild(style);
}

class PeaDialog extends HTMLElement {
  connectedCallback() {
    injectDialogStyle();
    if (this._ready) return;
    this._ready = true;
    const dialog = this.querySelector('dialog');
    if (!dialog) return;
    this.querySelectorAll('[data-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      });
    });
    this.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => dialog.close ? dialog.close() : dialog.removeAttribute('open'));
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close ? dialog.close() : dialog.removeAttribute('open');
    });
  }
}

if (!customElements.get('pea-dialog')) customElements.define('pea-dialog', PeaDialog);
