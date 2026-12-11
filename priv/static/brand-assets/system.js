import { mockups } from './catalog.js';

const path = location.pathname.replace(/\/$/, '');
const pastStudies = ['fold','in-good-company','mend','return-line','earshot','common-table','postscript','second-bloom','phones'];
if (path === '/brand/logo' && pastStudies.includes(location.hash.slice(1))) {
  location.replace('/brand/logo/studies' + location.search + location.hash);
}

class BrandBar extends HTMLElement {
  connectedCallback() {
    const active = path.includes('/mockups/') || location.hash === '#mockups' ? 'Mockups' : path.includes('/logo') ? 'Logo' : 'Brand';
    const links = [['Brand','/brand'],['Logo','/brand/logo'],['Mockups','/brand#mockups']];
    this.attachShadow({mode:'open'}).innerHTML = `
      <style>
        :host{display:block;background:var(--bg);color:var(--ink);border-bottom:1px solid var(--line)}
        nav{box-sizing:border-box;max-width:1320px;padding:13px clamp(14px,4vw,48px);margin:auto;display:flex;align-items:center;justify-content:space-between;gap:12px}
        a{color:inherit;text-decoration:none}a:focus-visible{outline:2px solid #854813;outline-offset:3px}
        .lock{display:flex;align-items:center;gap:5px;font:bold 24px/1 Georgia,serif;letter-spacing:-.07em}.lock img{width:32px;height:32px;background:#d3ff44;border-radius:4px;padding:2px;box-sizing:border-box}
        appearance-switch button{cursor:pointer;background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:4px;padding:8px;font:inherit}@media(max-width:500px){.links{flex-wrap:wrap;justify-content:flex-end}.lock{font-size:20px}}.links{display:flex;align-items:center;gap:clamp(10px,2.4vw,30px);font:500 14px/1.3 system-ui,sans-serif}
        .links a{padding:9px 0}.links [aria-current]{text-decoration:underline;text-underline-offset:5px}
      </style><nav aria-label="Apolojee brand"><a class="lock" href="/brand"><img alt="" src="/brand-assets/postscript.svg">apolojee</a><div class="links">${links.map(([name,url])=>`<a href="${url}" ${name===active?'aria-current="location"':''}>${name}</a>`).join('')}<appearance-switch></appearance-switch></div></nav>`;
  }
}
class BrandGallery extends HTMLElement {
  connectedCallback() {
    this.innerHTML = mockups.slice(1).map(item=>`<a class="study-card" href="${item.url}"><img width="720" height="450" loading="lazy" src="/brand-assets/${item.slug}-preview.jpg" alt=""><h3>${item.title} ↗</h3><p>${item.description}</p></a>`).join('');
  }
}
class BrandNeighbors extends HTMLElement {
  connectedCallback() {
    this.innerHTML = '<a href="/brand#mockups">← Back to all mockups</a><div>' + mockups.filter(item=>item.url!==path).map(item=>`<a href="${item.url}">${item.title}</a>`).join('') + '</div>';
  }
}
customElements.define('brand-bar',BrandBar);
customElements.define('brand-gallery',BrandGallery);
customElements.define('brand-neighbors',BrandNeighbors);
