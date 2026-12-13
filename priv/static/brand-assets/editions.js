import { mockups } from './catalog.js';
import { directions, settings, previewLink } from './edition-settings.js';
const stages = ['Request','Conditional apology','Jeff’s reply'];
const conversation = [
  {from:'Jeff',text:'When our plans changed, I felt left out. Can we talk?'},
  {from:'Cindy',text:'I’m sorry I left you out. Could we talk privately?'},
  {from:'Jeff',text:'Yes. Thanks for hearing me. Let’s talk tonight.'}
];
const isHub = Boolean(document.querySelector('.direct-hub'));
let {edition,mode} = settings();
if (isHub) { edition='direct'; mode=document.documentElement.dataset.mode; }
let person = 'Jeff', stage = 1;
const id = name => document.getElementById(name);
function exchange() {
  const other = person === 'Jeff' ? 'Cindy' : 'Jeff';
  id('contact').textContent=other; id('avatar').textContent=other[0];
  document.querySelector('.messages').innerHTML=conversation.slice(0,stage+1).map((m,i)=>{
    const mine=m.from===person;
    return '<div class="msg '+(mine?'mine':'')+'"><small>'+(mine?'You':m.from)+' · '+stages[i]+'</small><p class="bubble">'+m.text+'</p></div>';
  }).join('');
  id('step').textContent=stages[stage];id('prev').disabled=stage===0;id('next').disabled=stage===2;
  for(const b of document.querySelectorAll('[data-person]')) b.setAttribute('aria-pressed',String(b.dataset.person===person));
}
function render() {
  const root=document.documentElement;
  root.dataset.edition=edition; root.dataset.mode=mode;
  const [first,second]=directions[edition].title;
  id('headline').innerHTML=first+'<br><em>'+second+'</em>';
  for(const b of document.querySelectorAll('[data-ed]')) b.setAttribute('aria-pressed',String(b.dataset.ed===edition));
  for(const b of document.querySelectorAll('[data-theme]')) b.setAttribute('aria-pressed',String(b.dataset.theme===mode));
  for(const a of document.querySelectorAll('.demo')) a.href=isHub?'/brand/mockups/thread?intent='+a.dataset.intent:previewLink('/brand/mockups/thread?intent='+a.dataset.intent,edition,mode);
  const css=getComputedStyle(root);
  id('tokens').innerHTML=[['Ground','--bg'],['Ink','--ink'],['Accent','--hi']].map(([label,token])=>'<span><i style="background:var('+token+')"></i>'+label+'<small>'+css.getPropertyValue(token).trim().toUpperCase()+'</small></span>').join('');
  id('gallery').innerHTML=mockups.map(m=>{
    const route=!isHub&&['thread','signal'].includes(m.slug)?previewLink(m.url,edition,mode):m.url;
    return '<a href="'+route+'"><img loading="lazy" src="/brand-assets/'+m.slug+'-preview.jpg" alt=""><strong>'+m.title+' ↗</strong></a>';
  }).join('');
  exchange();
}
function choose(nextEdition,nextMode) {
  edition=nextEdition;mode=nextMode;
  window.apolojeeAppearance.set(nextMode);
  history.replaceState(null,'',previewLink(location.pathname+location.hash,edition,mode));render();
}
for(const b of document.querySelectorAll('[data-ed]')) b.onclick=()=>choose(b.dataset.ed,mode);
for(const b of document.querySelectorAll('[data-theme]')) b.onclick=()=>choose(edition,b.dataset.theme);
for(const b of document.querySelectorAll('[data-person]')) b.onclick=()=>{person=b.dataset.person;exchange();};
id('prev').onclick=()=>{stage=Math.max(0,stage-1);exchange()};
id('next').onclick=()=>{stage=Math.min(2,stage+1);exchange()};
render();

window.addEventListener("apolojee:appearance",()=>{mode=document.documentElement.dataset.mode;render()});
