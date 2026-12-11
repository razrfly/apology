import { directions, settings, previewLink } from './edition-settings.js';
const params=new URLSearchParams(location.search);
const originalSignal = location.pathname.replace(/\/$/,'') === '/brand/mockups/signal';
if(originalSignal || location.pathname.includes('/mockups/thread') || Object.hasOwn(directions,params.get('edition'))) {
  const {edition,mode}=settings(), root=document.documentElement;
  root.dataset.edition=edition;root.dataset.mode=mode;
  if (!params.has("edition")) root.classList.add("standalone-signal");
  const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='/brand-assets/edition-demo.css';document.head.append(sheet);
  const rail=document.createElement('div');rail.className='edition-rail';
  rail.innerHTML='<a href="'+previewLink('/brand/signal',edition,mode)+'">← '+directions[edition].name+' edition</a><button type="button"></button>';
  const button=rail.querySelector('button');
  function appearance(value){
    root.dataset.mode=value;
    button.textContent=value==='dark'?'☼ Switch to light':'☾ Switch to dark';
    rail.querySelector('a').href=previewLink('/brand/signal',edition,value);
    for(const frame of params.has('phone') ? [] : document.querySelectorAll('iframe[data-src]')) {
      const updated=previewLink(frame.dataset.src,edition,value);
      frame.dataset.src=updated;
      if(frame.hasAttribute('src')&&frame.getAttribute('src')!==updated)frame.src=updated;
    }
  }
  appearance(mode);button.onclick=()=>{
    const next=root.dataset.mode==='dark'?'light':'dark';
    window.apolojeeAppearance.set(next);
    window.history.replaceState(null,'',previewLink(location.href,edition,next));appearance(next);
  };
  if (params.has("edition")) document.body.prepend(rail);
  window.addEventListener("apolojee:appearance", () => appearance(root.dataset.mode));
}
