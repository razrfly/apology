const params = new URLSearchParams(location.search)
const base = '/brand/mockups/flows?flow=slice'
const steps = ['home', 'name', 'write', 'preview', 'delivery', 'signin']
const labels = ['Choose a path', 'Name the recipient', 'Write and sign', 'Preview the letter', 'Choose delivery', 'Sign in to send']
const request = params.get('intent') === 'request'
const kind = request ? 'request' : 'offer'
const embedded = params.has('board')
const url = step => base + '&intent=' + kind + '&step=' + step
const root = document.querySelector('.wrap')
const examples = {
  offer: 'I’m sorry I shared your news at dinner. It was yours to tell. Next time I’ll check with you first.',
  request: 'When you shared my news at dinner, I lost the chance to tell people myself. Could you acknowledge how that hurt me?'
}

function storyboard() {
  const title = document.querySelector('.journey-intro')
  title.querySelector('h1').textContent = 'From Home to sign-in'
  title.querySelector('p').textContent = 'Open a screen to try it, or start on Home with a blank letter. Use fictional details only.'
  title.querySelector('[href="?flow=slice"]').setAttribute('aria-current','page')
  const section = document.querySelector('#journey')
  section.className = 'compare-writing'
  section.innerHTML = '<div class="slice-options"><a href="'+base+'" aria-current="'+!request+'">Make an apology</a><a href="'+base+'&intent=request" aria-current="'+request+'">Request an apology</a></div><div class="journey-grid"></div>'
  const resize = new ResizeObserver(entries=>{
    for(const entry of entries) entry.target.firstChild.style.transform='scale('+entry.contentRect.width/360+')'
  })
  steps.forEach((step,i)=>{
    const link=document.createElement('a')
    link.href=url(step)
    link.innerHTML='<b><small>0'+(i+1)+'</small>'+labels[i]+' <span>↗</span></b><div><iframe inert tabindex="-1" title="'+labels[i]+'" src="'+url(step)+'&board=1"></iframe></div>'
    section.lastChild.append(link)
    resize.observe(link.lastChild)
  })
  window.addEventListener('apolojee:appearance',()=>{
    for(const frame of section.querySelectorAll('iframe')) frame.contentDocument.documentElement.dataset.mode=document.documentElement.dataset.mode
  })
  document.querySelector('.all-states').remove()
}
if(!steps.includes(params.get('step'))) storyboard()
else walkthrough()

function walkthrough(){
  let step = params.get('step')
  let intent = kind
  const key = 'apolojee.slice1'
  const blank = () => ({recipient:'',sender:'',letter:'',channel:'link',email:''})
  let data = step==='home'?blank():{recipient:'Cindy',sender:'Jeff',letter:examples[kind],channel:'link',email:''}
  const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  if(!embedded && performance.getEntriesByType('navigation')[0]?.type==='reload'){
    try{
      const saved = JSON.parse(sessionStorage.getItem(key))
      if(saved && saved.url===location.search && Date.now()-saved.time<1800000){
        data=saved.data
        intent=saved.intent
      }
    }catch{}
  }
  root.className='slice-shell'+(embedded?' embedded':'')
  function go(next, push=true){
    step=next
    if(!embedded){
      const path=base+'&intent='+intent+'&step='+step
      if(push) history.pushState({step},'',path)
      try{
        sessionStorage.setItem(key,JSON.stringify({data,intent,time:Date.now(),url:location.search}))
      }catch{}
    }
    draw()
    window.scrollTo(0,0)
    root.querySelector('h1').focus({preventScroll:true})
  }
  function draw(){
    const i=steps.indexOf(step)
    const name=escape(data.recipient)
    const from=escape(data.sender)
    const asking=intent==='request'
    const type=asking?'Apology request':'Apology'
    const noun=asking?'request':'apology'
    const letterhead='<div class="letterhead"><img src="/brand-assets/postscript.svg" width="36" height="36" alt=""><div><strong>'+type+'</strong><small>From '+from+' to '+name+'</small></div></div>'
    const email=data.channel==='email'
    const action=label=>'<button class="next-step">'+label+' →</button>'
    const button=(key,label)=>'<button type="button" data-go="'+key+'">'+label+'</button>'
    const heading=title=>'<h1 tabindex="-1">'+title+'</h1>'
    const input=(key,label,placeholder,type='text')=>'<label>'+label+'<input required type="'+type+'" name="'+key+'" value="'+escape(data[key])+'" maxlength="'+(type==='email'?254:60)+'" placeholder="'+placeholder+'"></label>'
    const screens={
      home:()=>heading('Say it<br><em>directly.</em>')+'<p>Write an apology to one person, or ask them to acknowledge something that hurt.</p><div class="slice-choices">'+button('offer','Make an apology →')+button('request','Request an apology →')+'</div><p class="hint">Write and preview first. Sign in when you’re ready to send.</p>',
      name:()=>heading(asking?'Who are you asking?':'Who are you apologizing to?')+'<p>Use the name you’d write at the top of their letter.</p>'+input('recipient','Their first name or nickname','Cindy')+'<p class="hint">You’ll choose how to reach them later.</p>',
      write:()=>heading(asking?'Ask '+name+' for an apology':'Write to '+name)+'<p>'+(asking?'What happened, and what would you like them to acknowledge?':'What are you sorry for? What will you do differently?')+'</p><label class="paper"><span>'+name+',</span><textarea required maxlength="2000" name="letter" aria-label="Letter" placeholder="'+(asking?'When you…':'I’m sorry I…')+'">'+escape(data.letter)+'</textarea></label>'+input('sender','Sign your name','Jeff'),
      preview:()=>heading('Letter preview')+'<p>Here’s what '+name+' will see.</p><article class="paper">'+letterhead+name+',<p>'+escape(data.letter)+'</p>'+from+'</article><div class="edits">'+button('write','Edit '+noun)+button('name','Change recipient')+'</div>',
      delivery:()=>letterhead+heading('Choose delivery')+'<p>'+(asking?'You’re asking '+name+' for an apology.':'You’re apologizing to '+name+'.')+' Choose how they’ll receive it.</p>'+[['link','Private link','Copy or share it yourself. Anyone with the link can open it.'],['email','Email','Send an invitation to one address.']].map(([value,label,help])=>'<label class="method"><input type="radio" name="channel" value="'+value+'" '+(data.channel===value?'checked':'')+'><span>'+label+'<small>'+help+'</small></span></label>').join('')+(email?input('email','Recipient email','cindy@example.com','email'):'')+['Physical letter','Handwritten letter'].map(label=>'<label class="method postal"><input type="radio" disabled><span>'+label+'</span><small>Coming soon</small></label>').join(''),
      signin:()=>heading('Sign in to send')+'<p>Your '+(asking?'request':'apology')+' for '+name+' is ready. You’ll confirm before anything is '+(email?'sent to '+escape(data.email):'shared')+'.</p><div class="slice-choices">'+['Google','Apple','Facebook','email'].map(p=>button('end','Continue with '+p)).join('')+'</div><p role="status" class="hint">Preview only. Sign-in starts in Slice 2.</p>'+button('preview','Review letter')
    }
    const header=i?button(steps[i-1],'← Back')+'<strong>'+type+'</strong><span>'+(step==='preview'?'Preview · ':step==='delivery'?'Delivery · ':'')+i+'/5</span>':'<span class="slice-mark">apolojee</span>'
    root.innerHTML='<main class="slice-page"><div class="slice-nav">'+header+'</div><form>'+screens[step]()+(i&&i<5?'<footer>'+action(['','Continue','Preview '+noun,'Choose delivery','Continue to sign in'][i])+'</footer>':'')+'</form></main>'+(embedded?'':'<div class="slice-review"><a href="'+base+'&intent='+intent+'">All six screens</a><span>Demo only</span><appearance-switch></appearance-switch></div>')
  }
  root.addEventListener('input',e=>{
    const el=e.target
    if(!Object.hasOwn(data,el.name))return
    data[el.name]=el.value
    el.setCustomValidity(el.required&&!el.value.trim()?'Enter a name or message to continue.':'')
    if(el.name==='channel'){
      draw()
      root.querySelector('input:checked').focus()
    }
  })
  root.addEventListener('submit',e=>{
    e.preventDefault()
    const next=steps[steps.indexOf(step)+1]
    if(step!=='home'&&next)go(next)
  })
  root.addEventListener('click',e=>{
    const target=e.target.closest('[data-go]')?.dataset.go
    if(!target)return
    if(target==='end'){
      root.querySelector('[role=status]').textContent='That’s the end of Slice 1. Nothing was sent.'
    }else if(target==='offer'||target==='request'){
      if(target!==intent)data=blank()
      intent=target
      go('name')
    }else go(target)
  })
  window.addEventListener('popstate',()=>{
    const target=new URLSearchParams(location.search).get('step')
    if(steps.includes(target))go(target,false)
  })
  draw()
}
