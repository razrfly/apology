const { concepts, screens } = await fetch('/brand-assets/studies.json').then(response => response.json());
const byId = id => document.getElementById(id);
const phones = [...document.querySelectorAll('iframe')];
const selected = byId('choose');
const stage = byId('stage');
function symbol(key) {
  return '<i class="mark" aria-hidden="true" style="--symbol:url(/brand-assets/'+key+'.svg)"></i>';
}
function renderPhones() {
  const key = selected.value;
  const brand = concepts[key];
  const markURL = new URL('/brand-assets/'+key+'.svg', location.origin);
  const cssURL = new URL('/thread-assets/thread.css', location.origin);
  const tokensURL = new URL('/brand-assets/edition-tokens.css', location.origin);
  phones.forEach((frame, role) => {
    frame.srcdoc = '<!doctype html><html lang="en" data-mode="'+document.documentElement.dataset.mode+'"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="'+cssURL+'"><link rel="stylesheet" href="'+tokensURL+'"><style>body{background:var(--bg);color:var(--ink)}section,button,select,input,textarea{background:var(--surface);color:var(--ink);border-color:var(--line)}.bubble{background:var(--bg);color:var(--ink)}label,small,summary,footer{color:var(--quiet)}main{padding:10px}nav{background:'+brand.paper+';color:'+brand.ink+';padding:10px 12px;border-radius:12px}nav span{display:flex;align-items:center;gap:6px;font-family:'+brand.font+';font-style:'+brand.slant+';font-weight:'+brand.weight+'}nav img{width:26px;height:26px}nav b{color:inherit}section{padding:14px}.message.mine .bubble{background:'+brand.ink+';color:'+brand.paper+'}button:disabled,select:disabled{opacity:1}</style><main><nav><span><img src="'+markURL+'" alt="">'+brand.word+'</span><b>Thread</b></nav><section>'+screens[stage.selectedIndex][role]+'</section></main>';
  });
}
function apply(key) {
  if (![...selected.options].some(option => option.value === key)) key=selected.options[0].value;
  const brand=concepts[key];
  selected.value=key;
  for (const card of document.querySelectorAll('[data-key]')) card.setAttribute('aria-current',String(card.dataset.key===key));
  byId('study').textContent=brand.name;
  byId('description').textContent=brand.description;
  byId('download').href='/brand-assets/'+key+'.svg';
  byId('palette').innerHTML=[brand.paper,brand.ink].map(color=>'<span><b style="background:'+color+'"></b>'+color.toUpperCase()+'</span>').join('');
  for (const id of ['primary','mono','domain']) {
    const sample=byId(id), lock=sample.querySelector('.lock');
    sample.style.background=id==='primary'?brand.paper:id==='mono'?'#22251e':'#f0efe8';
    sample.style.color=id==='primary'?brand.ink:id==='mono'?'#fff':'#25271f';
    lock.style.fontFamily=brand.font;
    lock.style.fontStyle=brand.slant;
    lock.style.fontWeight=brand.weight;
    lock.innerHTML=symbol(key)+'<span>'+brand.word+(id==='domain'?'.com':'')+'</span>';
  }
  byId('sizes').querySelector('.icons').innerHTML='<span class="icon" style="background:'+brand.ink+';color:'+brand.paper+'">'+symbol(key)+'</span>'+symbol(key);
  document.body.style.setProperty('--tint','color-mix(in srgb,'+brand.paper+' 25%, #f5f4ed)');
  renderPhones();
}
selected.onchange=()=>{history.pushState(null,'','#'+selected.value);apply(selected.value)};
stage.onchange=renderPhones;
window.addEventListener('hashchange',()=>apply(location.hash.slice(1)));
apply(location.hash.slice(1));

window.addEventListener("apolojee:appearance",renderPhones);
