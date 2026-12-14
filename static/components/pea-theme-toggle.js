// <pea-theme-toggle> — icon-only light/dark switch (sun/moon).
// Sets data-theme on <html> (see [data-theme] blocks in theme.css) and stores
// the choice in localStorage. Enable it with `themeToggle: true` in site data.
const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

class PeaThemeToggle extends HTMLElement {
  connectedCallback() {
    const stored = localStorage.getItem('peapress-theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const current = document.documentElement.dataset.theme || stored || (prefersDark ? 'dark' : 'light');
    this.innerHTML = `<button type="button" class="theme-toggle-btn" aria-label="Switch to ${current === 'dark' ? 'light' : 'dark'} mode" title="Switch color theme">${current === 'dark' ? SUN : MOON}</button>`;
    this.querySelector('button').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('peapress-theme', next); } catch (e) {}
      const btn = this.querySelector('button');
      btn.innerHTML = next === 'dark' ? SUN : MOON;
      btn.setAttribute('aria-label', `Switch to ${next === 'dark' ? 'light' : 'dark'} mode`);
    });
  }
}

if (!customElements.get('pea-theme-toggle')) customElements.define('pea-theme-toggle', PeaThemeToggle);
