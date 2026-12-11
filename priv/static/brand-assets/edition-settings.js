export const directions = {
  direct: { name: 'Direct', title: ['Say it', 'directly.'] },
  relay: { name: 'Relay', title: ['Between', 'you two.'] },
  index: { name: 'Index', title: ['Message', 'received.'] }
};

export function settings() {
  const params = new URLSearchParams(location.search);
  const edition = params.get('edition');
  const mode = params.get('mode');
  return {
    edition: Object.hasOwn(directions, edition) ? edition : 'direct',
    mode: ['dark','light'].includes(mode) ? mode : document.documentElement.dataset.mode || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  };
}

export function previewLink(path, edition, mode) {
  const url = new URL(path, location.href);
  url.searchParams.set('edition', edition);
  url.searchParams.set('mode', mode);
  return url.pathname + url.search + url.hash;
}
