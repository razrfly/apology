if(new URLSearchParams(location.search).get("flow")==="slice"){
  import("./slice.js")
}else{
const groups = {
  'Sender · Write and preview': {
    blank:'Blank letter', compose:'Write', discard:'Discard draft', preview:'Delivery and preview', neutral:'Neutral chat preview'
  },
  'Sender · Account': {
    returning:'Sign in from Home', signin:'Sign in to send', register:'Create account', verify:'Email verification', consent:'Provider consent', identity:'Display name', confirm:'Final review', inbox:'Sent letters'
  },
  'Sender · Delivery': {
    pending:'Sending', queued:'Email queued', delivered:'Delivered', bounced:'Bounced', link:'Link ready', copied:'Copied', dismissed:'Share cancelled', copyFailed:'Copy failed', tracking:'Waiting for reply'
  },
  'Recipient · Invitation and reply': {
    recipient:'Invitation', letter:'Read and choose', later:'Return later', writing:'Write reply', review:'Preview reply', receipt:'Reply sent', answered:'Already answered', report:'Report or block', reported:'Report received', blocked:'Blocked'
  },
  'Sender · Response': {result:'Read response', decision:'Conditional apology', decisionDraft:'Write final answer', finalReview:'Review answer', resolved:'Recipient sees answer'},
  'Recovery': {expiredCode:'Expired code', denied:'Consent denied', popup:'Popup blocked', mismatch:'Switch account', signedOut:'Sign in again', offline:'Offline', timeout:'Check send status', replyTimeout:'Check reply status', expiredDraft:'Draft expired', invalid:'Invalid link', expired:'Expired link', revoked:'Revoked link', wrong:'Wrong account'}
}
// What each simulated group corresponds to in the live application.
const status = {
  'Sender · Write and preview': 'Simulation · Live at /write',
  'Sender · Account': 'Simulation · Live with sign-in and My letters',
  'Sender · Delivery': 'Simulation · Live for email and link',
  'Recipient · Invitation and reply': 'Simulation · Reading and replies are live. Reporting and blocking are proposed.',
  'Sender · Response': 'Simulation · Live in My letters',
  'Recovery': 'Simulation · Recovery varies by screen. The offline screen is proposed.'
}
const inventory=document.querySelector('#inventory')
for(const [title, stages] of Object.entries(groups)){
  const section=document.createElement('section')
  section.className='flow-row'
  section.innerHTML='<h2>'+title+'</h2><p class="fine">'+status[title]+'</p>'
  for(const [stage,label] of Object.entries(stages)){
    const row=document.createElement('div')
    row.className='screen-row'
    row.innerHTML='<strong>'+label+'</strong>'
    for(const kind of ['offer','request']){
      if(kind==='offer' && ['decision','decisionDraft','finalReview','resolved'].includes(stage))continue
      const link=document.createElement('a')
      link.href='/brand/mockups/thread?intent='+kind+'&stage='+stage
      link.textContent=kind==='offer'?'Apology':'Request'
      link.setAttribute('aria-label',label+' · '+link.textContent)
      row.append(link)
    }
    section.append(row)
  }
  inventory.append(section)
}

const selected = new URLSearchParams(location.search).get('flow')
const flow = ['request','email','write'].includes(selected) ? selected : 'offer'
const request = flow === 'request'
const email = flow === 'email'
const kind = request ? 'request' : 'offer'
const delivery = email ? 'email' : 'link'
document.querySelector('.journey-tabs a[href="?flow='+flow+'"]').setAttribute('aria-current','page')
const comparing = flow === 'write'
if(comparing){
  document.querySelector('.journey-intro h1').textContent='Write an apology'
  document.querySelector('.journey-intro p').textContent='Choose a layout to try writing, previewing and editing the same letter.'
  document.querySelector('#journey').classList.add('compare-writing')
}
const paths = comparing ? [['Jeff','Writing screen',[
  ['compose','Letter','letter'],['compose','Simple form','simple'],['compose','Message first','message']
]]] : [
  ['Jeff', request ? 'Ask for an apology' : 'Make an apology', [
    ['home','Choose a path'],['compose', request?'Explain what happened':'Write the apology'],
    ['preview',email?'Preview the email':'Preview the link'],['signin','Sign in to send'],
    ['verify','Verify by email'],['identity','Confirm your name'],['confirm','Review and send'],
    ...(email ? [['queued','Email queued'],['delivered','Email delivered']] : [['link','Share the link']])
  ]],
  ['Cindy','Read and respond',[
    ['recipient','Open invitation'],['letter','Read and choose'],
    ['writing',request?'Write an apology':'Accept with a note'],['review','Review reply'],['receipt','Reply sent']
  ]],
  ['Jeff','See the response',[['result',request?'Read the apology':'Read the acceptance']]]
]
const sizeScreens = new ResizeObserver(entries=>{
  for(const entry of entries){
    entry.target.firstElementChild.style.transform='scale('+entry.contentRect.width/360+')'
  }
})
let count=0
for(const [actor,title,steps] of paths){
  const section=document.createElement('section')
  section.className='journey-part'
  section.innerHTML='<h2><span>'+actor+'</span>'+title+'</h2><div class="journey-grid"></div>'
  for(const [stage,label,layout] of steps){
    const href=stage==='home'?'/brand/mockups/home':'/brand/mockups/thread?'+new URLSearchParams({intent:kind,stage,delivery,...(layout?{layout}:{})})
    const link=document.createElement('a')
    link.href=href
    link.innerHTML='<b><small>'+String(++count).padStart(2,'0')+'</small>'+label+' <span aria-hidden="true">↗</span></b>'
    const frame=document.createElement('iframe')
    frame.title=actor+' · '+label
    frame.tabIndex=-1
    frame.inert=true
    frame.src=href+(stage==='home'?'?':'&')+'board=1'
    const screen=document.createElement('div')
    screen.append(frame)
    sizeScreens.observe(screen)
    link.append(screen)
    section.lastElementChild.append(link)
  }
  document.querySelector('#journey').append(section)
}
window.addEventListener('apolojee:appearance',()=>{
  for(const frame of document.querySelectorAll('#journey iframe')){
    frame.contentDocument.documentElement.dataset.mode=document.documentElement.dataset.mode
  }
})
}
