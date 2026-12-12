// Set appearance before the first paint. Only the theme name is stored.
(() => {
  const key = 'apolojee.appearance';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  let chosen;
  try { chosen = localStorage.getItem(key); } catch {}
  const valid = value => value === 'light' || value === 'dark';
  function paint() {
    root.dataset.mode = valid(chosen) ? chosen : system.matches ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = root.dataset.mode === 'dark' ? '#151617' : '#f6f7ee';
    window.dispatchEvent(new Event('apolojee:appearance'));
  }
  window.apolojeeAppearance = {
    set(value) {
      if (!valid(value)) return;
      chosen = value;
      try { localStorage.setItem(key, value); } catch {}
      paint();
    }
  };
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) { chosen = event.newValue; paint(); }
  });
  system.addEventListener('change', () => { if (!valid(chosen)) paint(); });
  root.dataset.edition = 'direct';
  paint();
  class AppearanceSwitch extends HTMLElement {
    connectedCallback() {
      const button = document.createElement('button');
      button.type = 'button';
      this.replaceChildren(button);
      this.update = () => {
        const dark = root.dataset.mode === 'dark';
        button.textContent = dark ? '☼ Light' : '☾ Dark';
        button.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      };
      button.onclick = () => window.apolojeeAppearance.set(root.dataset.mode === 'dark' ? 'light' : 'dark');
      window.addEventListener('apolojee:appearance',this.update);
      this.update();
    }
    disconnectedCallback() { window.removeEventListener('apolojee:appearance',this.update); }
  }
  customElements.define('appearance-switch',AppearanceSwitch);
})();


// Keep all links available until the disclosure is ready.
document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.getElementById('public-toggle');
  if (!toggle) return;
  const nav = toggle.closest('nav');
  const compact = matchMedia('(max-width:1240px)');
  function expand(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Close' : 'Menu';
  }
  toggle.addEventListener('click', () => expand(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      expand(false);
      toggle.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!nav.contains(event.target) || event.target.closest('a')) expand(false);
  });
  compact.addEventListener('change', () => expand(false));
  window.addEventListener('pageshow', () => expand(false));
  toggle.hidden = false;
});
