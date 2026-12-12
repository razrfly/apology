
const names=['Sam','Alex'];
const samples={request:'When you shared my news at dinner, I lost the chance to tell people myself. Could you acknowledge that?',offer:'I’m sorry I shared your news at dinner. It was yours to tell. Next time I’ll check with you first.'};
const replies={request:[['reply','Write an apology'],['conditional','Offer a conditional apology'],['decline','Decline the request']],offer:[['accept','Accept the apology'],['reciprocal','Accept and apologize back'],['decline','Decline the apology']]};
const labels={reply:'Apology',conditional:'Conditional apology',decline:'Declined',accept:'Accepted',reciprocal:'Accepted · Apology in return'};
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const avatar=n=>'<span class="avatar av'+n+'">'+n[0]+'</span>';
const shell=n=>{const other=n==='Sam'?'Alex':'Sam';return '<section class="stage" data-owner="'+n+'"><div class="caption">'+avatar(n)+n+'’s phone</div><article class="device" aria-label="'+n+'’s phone"><div class="glass"><div class="os" aria-hidden="true">9:41<i></i>5G ▰</div><div class="thread-sign"><span class="aj-sign"><img src="/brand-assets/postscript.svg" alt="" width="40" height="40">apolojee</span><small>Thread</small></div><header>'+avatar(other)+'<div><b>'+other+'</b><small>Private exchange · Viewing as '+n+'</small></div></header><div class="log" role="log" aria-label="Messages for '+n+'"></div><div class="panel"></div><div class="bottom"></div></div></article></section>'};
document.querySelector('.pair').innerHTML=names.map(shell).join('');
let model;
const params = new URLSearchParams(location.search);
function start(useFixture = false) {
  const kind = params.get('intent') === 'request' ? 'request' : 'offer';
  model = {kind, draft:samples[kind], phase:'compose', who:'Sam', open:false, choice:'', note:'',
    condition:'', messages:[], channel:kind === 'offer' ? 'email' : 'link',
    email:'alex@example.com', provider:'', verified:false};
  const fixture = useFixture && params.get('stage');
  if (fixture === 'expired') {model.phase='expired';model.who='Alex'}
  else if (['preview','signin','confirm'].includes(fixture)) {
    model.phase = fixture;
    model.verified = fixture === 'confirm';
  } else if (['recipient','letter','result'].includes(fixture)) {
    model.messages.push(letter());
    model.who = 'Alex';
    model.phase = fixture === 'letter' ? 'choose' : 'waiting';
    if (fixture === 'result') {
      model.phase = 'complete';
      model.choice = kind === 'offer' ? 'accept' : 'reply';
      model.messages.push({from:'Alex',label:labels[model.choice],parts:[['',kind === 'offer' ? 'Thank you for saying that.' : 'I’m sorry I shared your news.']]});
      model.who = 'Sam';
    }
  }
  render();
}
function letter() {
  return {from:'Sam', label:model.kind==='offer'?'Apology':'Apology request', parts:[['',model.draft]]};
}
function perspective(n){model.who=n;document.querySelectorAll('[data-owner]').forEach(x=>x.hidden=x.dataset.owner!==n);document.querySelectorAll('[data-person]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.person===n)))}
function message(m,n){return '<div class="msg '+(m.from===n?'mine':'')+'"><div class="tag">'+(m.from===n?'You':m.from)+' · '+m.label+'</div><div class="bubble">'+m.parts.map(([title,text])=>'<div class="part">'+(title?'<b>'+title+'</b>':'')+esc(text)+'</div>').join('')+'</div></div>'}
function field(key,label,value,optional=false){return '<label for="'+key+'">'+label+'</label><textarea id="'+key+'" name="'+key+'" maxlength="2000" '+(optional?'':'required')+'>'+esc(value)+'</textarea>'}
const btn=(a,t,cls='')=>'<button type="button" class="'+cls+'" data-act="'+a+'">'+t+'</button>';
function panel(n){
 if(n==='Sam'&&model.phase==='compose')return '<label for="intent">Start an exchange</label><select id="intent"><option value="request">Request an apology</option><option value="offer">Make an apology</option></select><form data-form="first">'+field('draft',model.kind==='request'?'What would you like Alex to acknowledge?':'What would you like to apologize for?',model.draft)+'<button class="send">Preview letter →</button></form>';
 if(n==='Sam' && model.phase==='preview') {
   const email = model.channel === 'email';
   const headline = model.kind === 'offer' ? 'Sam sent you an apology' : 'Sam is asking for an apology';
   return '<strong>Preview your letter</strong><p class="draft-preview">'+esc(model.draft)+'</p><form data-form="delivery"><label for="channel">Delivery</label><select name="channel" id="channel"><option value="email" '+(email?'selected':'')+'>Email</option><option value="link" '+(!email?'selected':'')+'>Private link</option></select>'+
     (email?'<label for="address">Demo recipient email</label><input id="address" name="address" type="email" required value="'+esc(model.email)+'">':'')+
     '<p class="silent">'+(email?'Inbox preview':'Chat preview')+' · '+headline+'</p><button class="send">Ready to send →</button></form>'+btn('edit','Edit letter');
 }
 if(n==='Sam' && model.phase==='signin') return '<strong>Sign in to send</strong><p class="silent">Choose a simulated sign-in method. No credentials needed.</p>'+
   ['Google','Facebook','Apple','Email'].map(p=>btn('provider-'+p,p,'option')).join('')+btn('cancelAuth','Back to preview');
 if(n==='Sam' && model.phase==='verify') return '<strong>'+esc(model.provider)+' demo sign-in</strong><p>Your draft will be waiting after verification.</p>'+btn('verify','Simulate verification','send')+btn('switch','Choose another method')+btn('cancelAuth','Cancel');
 if(n==='Sam' && model.phase==='confirm') return '<strong>Ready for Alex</strong><p class="draft-preview">'+esc(model.draft)+'</p><p>'+ (model.channel==='email'?'Demo email to '+esc(model.email):'Private link · Anyone with a forwarded invitation could open it.')+'</p>'+btn('deliver',model.channel==='email'?'Send demo email':'Create demo link','send')+btn('cancelAuth','Back to preview');
 if(n==='Sam' && model.phase==='sent') return '<strong>'+(model.channel==='email'?'Email sent · simulation':'Link ready · simulation')+'</strong><p>No email or live invitation was created.</p>'+btn('recipient','View Alex’s invitation','send');
 if(n==='Alex' && ['compose','preview','signin','verify','confirm','sent'].includes(model.phase)) return '';
 if(n==='Alex'&&model.phase==='waiting')return '<p class="silent">Demo invitation · No account required</p>'+btn('open','Open Sam’s '+(model.kind==='request'?'request':'apology'),'send');
 if(model.phase==='expired')return n==='Alex'?'<strong>This invitation has expired.</strong><p>Ask the sender for a new invitation.</p>':'';
 if(n==='Alex' && model.phase==='later')return btn('resume','Return to the letter','send');
 if(n==='Alex'&&model.phase==='choose')return '<span class="legend">How would you like to respond?</span>'+replies[model.kind].map(([a,t])=>btn(a,t,'option')).join('')+btn('later','Leave for now');
 if(n==='Alex'&&model.phase==='writing'){const c=model.choice,optional=['accept','decline'].includes(c);return '<form data-form="reply">'+field('note',c==='conditional'?'What I acknowledge':optional?'Personal note (optional)':'My apology',model.note,optional)+(c==='conditional'?field('condition','What I need in return',model.condition):'')+'<button class="send">Send to Sam ↑</button></form>'+btn('back','Change response')}
 if(n==='Sam'&&model.phase==='decision')return '<span class="legend">How would you like to respond to Alex?</span>'+btn('agree','Accept the conditional apology','option')+btn('disagree','Decline the conditional apology','option')+btn('own','Reply in my own words','option');
 if(n==='Sam'&&model.phase==='decisionDraft')return '<form data-form="decision">'+field('answer',model.decision==='own'?'Your reply':'Add a note (optional)',model.answer,model.decision!=='own')+'<button class="send">Send to Alex ↑</button></form>'+btn('rethink','Change response');
 if(n==='Alex'&&model.phase==='returned')return btn('receive','Open Sam’s response','send');
 if(['decision','decisionDraft'].includes(model.phase)&&n==='Alex')return '<p class="silent">Your conditional apology was sent to Sam.</p>';
 if(model.phase==='returned'||model.phase==='resolved')return '<p class="silent">'+(model.phase==='returned'?'Your reply was sent to Alex.':'This exchange is complete.')+'</p>';
 if(n==='Sam'&&model.phase==='complete'&&!model.open)return btn('see','Open Alex’s response','send');
 if(model.phase==='complete')return '<p class="silent">'+(n==='Alex'?'Your response was sent to Sam.':'You’ve reached the end of this exchange.')+'</p>';
 if(n==='Sam')return '<p class="silent">Sent to Alex. Their response will appear here.</p>';
 return ''
}
function render(){
 names.forEach(n=>{const stage=document.querySelector('[data-owner="'+n+'"]'),log=stage.querySelector('.log');let msgs=model.messages;
 if(n==='Alex'&&['sent','waiting'].includes(model.phase))msgs=[];if(n==='Alex'&&model.phase==='returned')msgs=msgs.slice(0,-1);if(n==='Sam'&&!model.open)msgs=msgs.filter(m=>m.from==='Sam');
 log.innerHTML=msgs.length?msgs.map(m=>message(m,n)).join(''):'<div class="empty">'+avatar(n==='Sam'?'Alex':'Sam')+'<strong>'+(n==='Sam'?'Alex':model.phase==='waiting'?'Sam reached out':'Sam')+'</strong><p>'+(model.phase==='waiting'?'A private letter is ready to open.':'No messages yet.')+'</p></div>';
 stage.querySelector('.panel').innerHTML=panel(n);log.scrollTop=log.scrollHeight});const sel=document.querySelector('#intent');if(sel)sel.value=model.kind;perspective(model.who)
}
document.addEventListener('input',e=>{if(e.target.name==='address')model.email=e.target.value;if(['draft','note','condition','answer'].includes(e.target.name))model[e.target.name]=e.target.value});
document.addEventListener('change',e=>{if(e.target.id==='channel'){model.channel=e.target.value;render();return}if(e.target.id==='intent'){model.kind=e.target.value;model.draft=samples[model.kind];render()}});
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.dataset.form==='delivery'){model.phase=model.verified?'confirm':'signin'}else if(e.target.dataset.form==='decision'){
 const options={agree:['Accepted','I accept your conditional apology.'],disagree:['Declined','I’m declining your conditional apology.'],own:['Reply','']};const [label,statement]=options[model.decision],text=model.answer.trim();if(!statement&&!text)return;
 model.messages.push({from:'Sam',label,parts:[['',[statement,text].filter(Boolean).join('\n\n')]]});model.phase='returned';model.who='Alex'
 }else if(e.target.dataset.form==='first'){if(!model.draft.trim())return;model.phase='preview'}else{const c=model.choice;if(!['accept','decline'].includes(c)&&!model.note.trim()||c==='conditional'&&!model.condition.trim())return;const parts=c==='conditional'?[['What I acknowledge',model.note],['What I need in return',model.condition]]:[['',model.note.trim()|| (c==='accept'?'I accept your apology.':model.kind==='request'?'I’m declining this request.':'I’m not ready to accept this apology.')]];model.messages.push({from:'Alex',label:labels[c],parts});model.phase='complete';model.who='Sam'}render()});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='restart')return start();if(b.dataset.person)return perspective(b.dataset.person);const a=b.dataset.act;if(!a)return;if(a==='edit')model.phase='compose';
else if(a==='cancelAuth')model.phase='preview';
else if(a.startsWith('provider-')){model.provider=a.slice(9);model.phase='verify'}
else if(a==='switch')model.phase='signin';
else if(a==='verify'){model.verified=true;model.phase='confirm'}
else if(a==='deliver' && model.verified){model.messages.push(letter());model.phase='sent'}
else if(a==='recipient'){model.phase='waiting';model.who='Alex'}
else if(a==='later')model.phase='later';
else if(a==='resume')model.phase='choose';
else if(a==='open')model.phase='choose';else if(a==='see'){model.open=true;if(model.choice==='conditional')model.phase='decision'}else if(['agree','disagree','own'].includes(a)){if(model.decision!==a)model.answer='';model.decision=a;model.phase='decisionDraft'}else if(a==='rethink')model.phase='decision';else if(a==='receive')model.phase='resolved';else if(a==='back')model.phase='choose';else{if(model.choice!==a){model.note=a==='conditional'?'I’m sorry I told everyone. That news was yours to share.':'';model.condition=a==='conditional'?'I’d like us to talk privately about how the argument ended.':''}model.choice=a;model.phase='writing'}render()});start(true);
