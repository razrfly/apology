
const names=['Jeff','Cindy'];
const samples={request:'When you shared my news at dinner, I lost the chance to tell people myself. Could you acknowledge that?',offer:'I’m sorry I shared your news at dinner. It was yours to tell. Next time I’ll check with you first.'};
const replies={request:[['reply','Write an apology'],['conditional','Offer a conditional apology'],['decline','Decline the request']],offer:[['accept','Accept the apology'],['reciprocal','Accept and apologize back'],['decline','Decline the apology']]};
const labels={reply:'Apology',conditional:'Conditional apology',decline:'Declined',accept:'Accepted',reciprocal:'Accepted · Apology in return'};
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const avatar=n=>'<span class="avatar av'+n+'">'+n[0]+'</span>';
const shell=n=>{const other=n==='Jeff'?'Cindy':'Jeff';return '<section class="stage" data-owner="'+n+'"><div class="caption">'+avatar(n)+n+'’s phone</div><article class="device" aria-label="'+n+'’s phone"><div class="glass"><div class="os" aria-hidden="true">9:41<i></i>5G ▰</div><div class="thread-sign"><span class="aj-sign"><img src="/brand-assets/postscript.svg" alt="" width="40" height="40">apolojee</span><small>Thread</small></div><header>'+avatar(other)+'<div><b>'+other+'</b><small>Private exchange · Viewing as '+n+'</small></div></header><div class="log" role="log" aria-label="Messages for '+n+'"></div><div class="panel"></div><div class="bottom"></div></div></article></section>'};
document.querySelector('.pair').innerHTML=names.map(shell).join('');
function perspective(n){document.querySelectorAll('[data-owner]').forEach(x=>x.hidden=x.dataset.owner!==n);document.querySelectorAll('[data-person]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.person===n)))}
function message(m,n){return '<div class="msg '+(m.from===n?'mine':'')+'"><div class="tag">'+(m.from===n?'You':m.from)+' · '+m.label+'</div><div class="bubble">'+m.parts.map(([title,text])=>'<div class="part">'+(title?'<b>'+title+'</b>':'')+esc(text)+'</div>').join('')+'</div></div>'}
function field(key,label,value,optional=false){return '<label for="'+key+'">'+label+'</label><textarea id="'+key+'" name="'+key+'" maxlength="2000" '+(optional?'':'required')+'>'+esc(value)+'</textarea>'}
const btn=(a,t,cls='')=>'<button type="button" class="'+cls+'" data-act="'+a+'">'+t+'</button>';
const params=new URLSearchParams(location.search)
const board=params.has('board')
if(board)document.documentElement.classList.add('story-frame')
const initial=params.get('stage')||'compose'
const kind=params.get('intent')==='request'?'request':'offer'
const storage='thread-demo'
const recipientStages='recipient letter later writing review receipt answered report reported blocked invalid expired revoked resolved replyTimeout'.split(' ')
const decisions=['decision','decisionDraft','finalReview','resolved']
const terminal=['expired','invalid','revoked','blocked','wrong','expiredDraft']
const delivery=['pending','queued','delivered','bounced','link','copied','dismissed','copyFailed','tracking','timeout']
const primary=(a,t)=>btn(a,t,'send')
const home='<a href="/brand/mockups/home">Back to Home</a>'
const text=(name,title,optional=false,type='text')=>'<label for="'+name+'">'+title+'</label><input id="'+name+'" name="'+name+'" type="'+type+'" maxlength="'+(type==='email'?254:60)+'" '+(optional?'':'required')+' value="'+esc(m[name])+'">'
const form=(next,body,title)=>'<form data-next="'+next+'">'+body+'<button class="send">'+title+'</button></form>'
const copy=t=>'<p class="draft-preview">'+esc(t)+'</p>'
function fixture(stage){
  const blank=stage==='blank'
  const returning=stage==='returning'
  const conditional=decisions.includes(stage)
  return {stage:blank?'compose':returning?'signin':stage,kind,returning,
    sender:blank?'':'Jeff',recipient:blank?'':'Cindy',draft:blank?'':samples[kind],
    channel:['neutral','link','copied','dismissed','copyFailed'].includes(stage)?'link':
      ['queued','delivered','bounced'].includes(stage)?'email':kind==='offer'?'email':'link',
    email:blank?'':'cindy@example.com',neutral:stage==='neutral',provider:stage==='consent'?'Google':'Email',
    verified:stage==='confirm'||stage==='inbox'||delivery.includes(stage),
    choice:conditional?'conditional':kind==='offer'?'accept':'reply',
    note:kind==='offer'?'Thank you for saying that.':'I’m sorry I shared your news.',
    condition:'Could we talk privately about how the argument ended?',decision:'agree',answer:''}
}
let m=fixture(initial)
if(params.get('delivery')==='link'||params.get('delivery')==='email')m.channel=params.get('delivery')
const reload=performance.getEntriesByType('navigation')[0]?.type==='reload'
if(!board)try{
  const saved=JSON.parse(sessionStorage.getItem(storage))
  if(reload&&saved?.path===location.search&&Date.now()-saved.time<1800000)m=saved.data
  else {
    if(reload&&saved?.path===location.search)m=fixture('expiredDraft')
    sessionStorage.removeItem(storage)
  }
}catch{}
function go(stage){
  m.stage=stage
  try{
    if(delivery.includes(stage)||recipientStages.includes(stage)||terminal.includes(stage)||decisions.includes(stage)||['result','inbox','signedOut'].includes(stage))sessionStorage.removeItem(storage)
    else sessionStorage.setItem(storage,JSON.stringify({path:location.search,time:Date.now(),data:m}))
  }catch{document.querySelector('.foot').textContent='Temporary storage unavailable. Stay on this page to keep your demo.'}
  render()
}
const layout=['simple','message'].includes(params.get('layout'))?params.get('layout'):'letter'
function writer(request){
  const title=request?'Request an apology':'Write an apology'
  const prompt=request?'What would you like them to acknowledge?':'What do you take responsibility for?'
  const sender=text('sender',layout==='simple'?'Your display name':'From')
  const recipient=text('recipient',layout==='simple'?'Recipient name':'To')
  const draft=field('draft',layout==='simple'?prompt:'Your message',m.draft)
  const fields={
    letter:recipient+draft+sender,
    simple:sender+recipient+draft,
    message:draft+recipient+sender
  }
  return '<form class="writer '+layout+'" data-next="preview">'+
    '<div class="write-heading"><h2>'+title+'</h2>'+btn('discard','Clear draft','clear')+'</div>'+
    (layout==='simple'?'':'<p>'+prompt+'</p>')+
    '<div class="writing-fields">'+fields[layout]+'</div>'+
    '<div class="write-actions"><button class="send">Preview letter →</button>'+
    '<p>Sign in when you’re ready to send.</p></div></form>'
}
function panel(){
  const sender=esc(m.sender.trim()||'Sender'),to=esc(m.recipient.trim()||'Recipient')
  const email=m.channel==='email',request=m.kind==='request'
  const headline=sender+(request?' is requesting an apology':' sent you an apology')
  const methods=['Google','Apple','Facebook','Email'].map(p=>btn('via-'+p,'Continue with '+p,'option')).join('')
  const optional=['accept','decline'].includes(m.choice)
  const open=primary('recipient','View invitation')
  const later=btn('tracking','Check response status')
  const back=btn('preview','Back to preview')
  const edit=btn('compose','Edit letter')
  switch(m.stage){
    case 'compose':return writer(request)
    case 'discard':return 'Clear this letter from this tab?'+primary('clear','Clear draft')+btn('compose','Keep editing')
    case 'preview':return '<strong>From '+sender+' to '+to+'</strong>'+copy(m.draft)+form(m.verified?'confirm':'signin','<label for="channel">Delivery</label><select id="channel"><option value="email">Email</option><option value="link" '+(!email?'selected':'')+'>Private link</option><option disabled>Physical letter · Coming soon</option><option disabled>Handwritten letter · Coming soon</option></select>'+(email?text('email','Recipient email',false,'email'):'<label for="card">Chat preview</label><select id="card"><option>Show name and type</option><option '+(m.neutral?'selected':'')+'>Neutral</option></select>')+'<p class="silent">'+(email?'Inbox':'Chat')+' · '+(!email&&m.neutral?'A private letter for you':headline)+'</p>','Ready to send →')+edit
    case 'signin':case 'register':return '<strong>'+(m.stage==='register'?'Create your account':m.returning?'Welcome back':'Sign in to send')+'</strong><p class="silent">Simulation only. No credentials needed.</p>'+methods+btn(m.stage==='register'?'signin':'register',m.stage==='register'?'Already registered? Sign in':'New here? Create account')+(m.returning?home:back)
    case 'verify':case 'consent':return '<strong>'+esc(m.provider)+'</strong>'+copy(m.stage==='verify'?'Check your email for a verification code. Demo code · 246810':'Allow Apolojee to use your demo account?')+primary('verified',m.stage==='verify'?'Verify demo code':'Allow')+btn('signin','Choose another method')+btn(m.stage==='verify'?'expiredCode':'denied',m.stage==='verify'?'Code expired':'Cancel')
    case 'expiredCode':return 'That code has expired.'+primary('verify','Resend demo code')+btn('signin','Change method')
    case 'denied':case 'popup':case 'mismatch':case 'signedOut':return copy({denied:'Sign-in cancelled.',popup:'Sign-in window blocked.',mismatch:'This is a different account. Switch back to continue.',signedOut:'Your session ended. Sign in again.'}[m.stage])+primary('signin','Choose sign-in method')+(m.returning?home:back)
    case 'identity':return form('confirm',text('sender','Name shown on your letter'),'Review letter')+btn('switch','Switch account')
    case 'confirm':return '<strong>'+headline+'</strong>'+copy(m.draft)+copy(email?'To '+to+' · '+m.email:'For '+to+' · Anyone with a forwarded link can open it. '+(m.neutral?'Neutral preview.':'Preview shows your name and letter type.'))+primary('pending',email?'Send demo email':'Create demo link')+back+btn('switch','Switch account')
    case 'pending':return 'Sending… Please wait.'+primary('status','Simulate completion')+btn('timeout','Simulate timeout')
    case 'timeout':return 'Delivery uncertain. Check before trying again.'+primary('status','Check status')
    case 'queued':return 'Email queued for '+esc(m.email)+primary('delivered','Simulate delivery')+btn('bounced','Simulate bounce')
    case 'bounced':return 'Email bounced. Check the address.'+primary('preview','Correct email')
    case 'delivered':return 'Delivered to '+esc(m.email)+open+later
    case 'link':case 'copied':case 'dismissed':case 'copyFailed':return copy({link:'Private link ready. Anyone with this link can open it.',copied:'Demo link copied.',dismissed:'Sharing cancelled. Your link is still ready.',copyFailed:'Copy failed. Select the sample link below.'}[m.stage])+'<p>example.invalid/letter</p>'+btn('copied','Simulate copy')+btn('dismissed','Dismiss share sheet')+open+later
    case 'tracking':return 'Waiting for an optional reply.'+open+btn('inbox','Sent letters')
    case 'inbox':return '<strong>Sent letters</strong>'+btn('tracking','To Cindy · Waiting','option')+btn('result','From Cindy · Replied','option')+primary('new','Write another letter')+btn('logout','Sign out')
    case 'recipient':return '<strong>'+headline+'</strong><p>No account needed. Anyone with this invitation can open it for 90 days.</p>'+primary('letter','Open letter')+btn('report','Report or block')
    case 'letter':return 'Reply only if you want to.'+replies[m.kind].map(([a,t])=>btn('choice-'+a,t,'option')).join('')+btn('later','Leave for now')+btn('report','Report or block')
    case 'later':return 'No response sent.'+primary('letter','Return to letter')
    case 'writing':return form('review',field('note',optional?'Personal note (optional)':'My apology',m.note,optional)+(m.choice==='conditional'?field('condition','What I need in return',m.condition):''),'Preview reply')+btn('letter','Change response')
    case 'review':return '<strong>'+labels[m.choice]+'</strong>'+copy(m.note)+(m.choice==='conditional'?copy(m.condition):'')+primary('receipt','Send reply to '+sender)+btn('writing','Edit reply')
    case 'replyTimeout':return 'Your reply may have been sent.'+primary('answered','Check status')
    case 'receipt':case 'answered':return 'Your reply has been recorded.'+primary('result','View as sender')
    case 'result':return m.choice==='conditional'?primary('decision','Respond to condition'):'This exchange is complete.'+btn('inbox','Sent letters')
    case 'decision':return ['agree','disagree','own'].map((a,i)=>btn('answer-'+a,['Accept','Decline','Reply in my own words'][i],'option')).join('')
    case 'decisionDraft':return form('finalReview',field('answer',m.decision==='own'?'Your reply':'Note (optional)',m.answer,m.decision!=='own'),'Review answer')+btn('decision','Change decision')
    case 'finalReview':return copy(answer())+primary('resolved','Send final answer')+btn('decisionDraft','Edit')
    case 'resolved':return 'This exchange is complete.'
    case 'report':return 'Report this invitation or stop access to this exchange?'+primary('reported','Report invitation')+btn('blocked','Block exchange')+btn('letter','Cancel')
    case 'reported':return 'Report received.'+btn('blocked','Block exchange')+btn('letter','Return')
    case 'offline':return 'Offline. Nothing sent.'+primary('preview','Simulate reconnect')
    case 'expiredDraft':return 'Your draft has expired.'+primary('clear','Start again')
    case 'expired':return 'This invitation has expired. '+home
    default:return 'This exchange is unavailable. '+home
  }
}
function answer(){
  return [{agree:'I accept your conditional apology.',disagree:'I decline your conditional apology.',own:''}[m.decision],m.answer].filter(Boolean).join('\n')
}
function render(){
  const recipient=recipientStages.includes(m.stage)
  const actor=recipient?'Cindy':'Jeff'
  const read=['letter','writing','review','receipt','answered','result','tracking',...decisions].includes(m.stage)
  const replied=['receipt','answered','result',...decisions].includes(m.stage)
  const messages=[]
  if(read)messages.push({from:'Jeff',label:m.kind==='request'?'Apology request':'Apology',parts:[['',m.draft]]})
  if(replied)messages.push({from:'Cindy',label:labels[m.choice],parts:[['',m.note],...(m.choice==='conditional'?[['Condition',m.condition]]:[])]})
  if(m.stage==='resolved')messages.push({from:'Jeff',label:'Answer',parts:[['',answer()]]})
  for(const name of names){
    const stage=document.querySelector('[data-owner="'+name+'"]')
    const active=name===actor
    const log=stage.querySelector('.log')
    const controls=stage.querySelector('.panel')
    const other=name==='Jeff'?m.recipient:m.sender
    stage.querySelector('header .avatar').textContent=terminal.includes(m.stage)?'–':other.trim().slice(0,1)||'?'
    stage.classList.toggle('composing',active&&m.stage==='compose')
    controls.classList.toggle('solo',!messages.length&&active)
    stage.querySelector('header b').textContent=terminal.includes(m.stage)?'Private letter':other||'Private letter'
    const display=name==='Jeff'?m.sender:m.recipient
    stage.querySelector('header small').textContent=terminal.includes(m.stage)?'Private exchange':'Viewing as '+(display||(name==='Jeff'?'sender':'recipient'))
    const caption=(name==='Jeff'?'Sender':'Recipient')+'’s phone'
    document.querySelector('[data-person="'+name+'"]').textContent=caption
    stage.querySelector('.caption').textContent=caption
    stage.querySelector('.device').setAttribute('aria-label',caption)
    log.innerHTML=messages.length?messages.map(msg=>message(msg,name)).join(''):''
    controls.innerHTML=active?panel():'<p class="silent">'+(messages.length?'Follow the other phone for the next step.':recipient?'Private exchange':'No letter open.')+'</p>'
    controls.scrollTop=0
    log.scrollTop=log.scrollHeight
  }
  perspective(actor)
}
document.addEventListener('input',e=>{
  const input=e.target
  if(['sender','recipient','draft','email','note','condition','answer'].includes(input.name)){
    m[input.name]=input.value
    input.setCustomValidity(input.required&&!input.value.trim()?'Enter a value to continue.':'')
  }
})
document.addEventListener('change',e=>{
  if(e.target.id==='channel')m.channel=e.target.value
  else if(e.target.id==='card')m.neutral=e.target.selectedIndex===1
  else return
  go(m.stage)
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  go(e.target.dataset.next)
})
document.addEventListener('click',e=>{
  const button=e.target.closest('button')
  if(!button)return
  if(button.dataset.person)return perspective(button.dataset.person)
  const a=button.id==='restart'?'clear':button.dataset.act
  if(!a)return
  if(a==='clear'||a==='new'||a==='logout'){
    try{sessionStorage.removeItem(storage)}catch{}
    m=fixture(a==='logout'?'returning':'blank')
    m.verified=a==='new'
    return render()
  }
  if(a.startsWith('via-')){
    m.provider=a.slice(4)
    return go(m.provider==='Email'?'verify':'consent')
  }
  if(a==='verified'){
    m.verified=true
    const destination=m.returning?'inbox':'identity'
    m.returning=false
    return go(destination)
  }
  if(a==='inbox')m.returning=false
  if(a==='switch'){m.verified=false;return go('signin')}
  if(a==='status')return go(m.channel==='email'?'queued':'link')
  if(a.startsWith('choice-')){
    if(m.choice!==a.slice(7)||!m.startedReply){m.note='';m.condition=''}
    m.startedReply=true; m.choice=a.slice(7)
    return go('writing')
  }
  if(a.startsWith('answer-')){
    m.decision=a.slice(7)
    return go('decisionDraft')
  }
  go(a)
})
render()
