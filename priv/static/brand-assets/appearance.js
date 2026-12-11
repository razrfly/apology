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
