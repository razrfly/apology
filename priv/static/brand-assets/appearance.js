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

// Keep the original links available until the enhanced menu is ready.
document.addEventListener('DOMContentLoaded', () => {
  const menu = document.getElementById('public-toggle');
  const links = document.getElementById('public-links');
  if (!menu || !links) return;

  const nav = menu.closest('nav');
  const compact = matchMedia('(max-width: 1080px)');
  const descriptions = new Map([
    ['/psychology-of-apology', 'Guilt, shame and forgiveness'],
    ['/how-apologies-work', 'What makes an apology land?'],
    ['/social-media-and-apologies', 'Saying sorry in public']
  ]);

  function group(title) {
    const section = document.createElement('section');
    const heading = document.createElement('strong');
    heading.textContent = title;
    section.append(heading);
    return section;
  }

  function destination(path, label) {
    const link = document.createElement('a');
    link.href = path;
    link.textContent = label;
    if (path === location.pathname) link.setAttribute('aria-current', 'page');
    return link;
  }

  function disclosure(title, content) {
    const region = document.createElement('section');
    const button = document.createElement('button');
    const id = title.toLowerCase();
    button.type = 'button';
    button.id = id + '-toggle';
    button.textContent = title;
    button.setAttribute('aria-controls', id + '-links');
    content.id = id + '-links';
    region.className = 'nav-disclosure';
    region.append(button, content);
    return region;
  }

  const about = group('Apolojee');
  const guides = group('Learn');
  const community = group('Public life');
  const writing = group('Private letters');
  const shortcuts = [];
  for (const link of links.querySelectorAll('a')) {
    if (descriptions.has(link.pathname)) {
      const description = document.createElement('small');
      description.textContent = descriptions.get(link.pathname);
      link.append(description);
      guides.append(link);
    } else if (['/', '/why-we-exist', '/how-it-works'].includes(link.pathname)) {
      about.append(link);
    } else {
      community.append(link);
    }
    if (['/how-it-works', '/famous-apologies', '/famous'].includes(link.pathname)) {
      const shortcut = link.cloneNode(true);
      shortcut.className = 'nav-shortcut';
      shortcuts.push(shortcut);
    }
  }
  community.append(destination('/accountability/change-org', 'How Change.org works'));
  writing.append(
    destination('/thread?intent=offer', 'Write an apology'),
    destination('/thread?intent=request', 'Request an apology')
  );

  const directory = document.createElement('section');
  directory.append(about, community, writing);
  const learn = disclosure('Learn', guides);
  const explore = disclosure('Explore', directory);
  links.replaceChildren(...shortcuts, learn, explore);
  nav.classList.add('learn-nav');

  let active;
  function show(button) {
    for (const control of [menu, learn.firstChild, explore.firstChild]) {
      control.setAttribute('aria-expanded', String(control === button));
    }
    active = button;
    menu.textContent = active === menu ? 'Close' : 'Menu';
    if (active === menu) links.scrollTop = 0;
  }
  for (const button of [menu, learn.firstChild, explore.firstChild]) {
    button.addEventListener('click', () => show(active === button ? null : button));
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active) {
      const trigger = active;
      show(null);
      trigger.focus();
    }
  });
  function dismiss(event) {
    if (!active) return;
    const region = active === menu ? nav : active.parentElement;
    if (!region.contains(event.target) || (event.type === 'click' && event.target.closest('a'))) show(null);
  }
  document.addEventListener('click', dismiss);
  document.addEventListener('focusin', dismiss);
  compact.addEventListener('change', () => show(null));
  window.addEventListener('pageshow', event => {
    if (event.persisted) show(null);
  });
  show(null);
  menu.hidden = false;
});
