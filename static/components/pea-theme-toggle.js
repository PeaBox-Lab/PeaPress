// <pea-theme-toggle> — switches the site between light and dark by setting
// data-theme on <html> (see the [data-theme] blocks in theme.css) and stores
// the choice in localStorage. Enable it with `themeToggle: true` in site data.
class PeaThemeToggle extends HTMLElement {
  connectedCallback() {
    const stored = localStorage.getItem('peapress-theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const current = document.documentElement.dataset.theme || (stored || (prefersDark ? 'dark' : 'light'));
    this.innerHTML = `<button type="button" class="theme-toggle-btn" aria-pressed="${current === 'dark'}">${current === 'dark' ? 'Light mode' : 'Dark mode'}</button>`;
    this.querySelector('button').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      localStorage.setItem('peapress-theme', next);
      const btn = this.querySelector('button');
      btn.textContent = next === 'dark' ? 'Light mode' : 'Dark mode';
      btn.setAttribute('aria-pressed', String(next === 'dark'));
    });
  }
}

if (!customElements.get('pea-theme-toggle')) customElements.define('pea-theme-toggle', PeaThemeToggle);
