const view=document.querySelector('#view'),statusEl=document.querySelector('#status');
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let id,secret,current,choice='',busy=false;
const fmt={accept:'Accept the apology',decline:'Decline',reciprocal:'Accept and apologize back',reply:'Write an apology',conditional:'Offer a conditional apology',agree:'Accept the conditional apology',disagree:'Decline the conditional apology',own:'Reply in my own words'};
const past={accept:'Accepted',decline:'Declined',reciprocal:'Accepted and apologized back',reply:'Apology',conditional:'Conditional apology',agree:'Accepted the conditional apology',disagree:'Declined the conditional apology',own:'Reply'};
const link=t=>location.origin+'/private.html#'+id+'.'+t;
async function api(method,body){const r=await fetch('/api/exchange/'+id,{method,headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},cache:'no-store',body:body?JSON.stringify(body):undefined});const v=await r.json();if(!r.ok)throw Error(v.error||'Unable to reach Apolojee.');return v}
function render(){
 const {role,data:d,revision,invite}=current,sender=role==='sender';
 const theirs=escape(sender?d.to:d.from),mine=escape(sender?d.from:d.to);
 function bubble(name,title,text,own){return '<small>'+escape(name)+' · '+escape(title)+'</small><div class="bubble '+(own?'mine':'')+'">'+escape(text)+'</div>'}
 let html='<small>Viewing as '+mine+'</small><h1>Exchange with '+theirs+'</h1>'+bubble(d.from,d.kind==='offer'?'Apology':'Apology request',d.message,sender);
 for(const [m,name,own] of [[d.response,d.to,!sender],[d.answer,d.from,sender]])if(m){html+=bubble(name,past[m.choice],m.note||past[m.choice],own);if(m.condition)html+=bubble(name,'What I need in return',m.condition,own)}
 if(sender){html+='<details '+(revision===0?'open':'')+'><summary>Your private links</summary><label>Share only this invitation with '+theirs+'<input readonly id="invite" value="'+link(invite)+'"></label><button data-copy="invite">Copy invitation</button><label>Keep this return link for yourself<input readonly id="return" value="'+link(secret)+'"></label><button data-copy="return">Copy my return link</button></details>'}
 const canReply=!sender&&revision===0,canAnswer=sender&&revision===1&&d.response.choice==='conditional';
 if(canReply||canAnswer){
 const choices=canAnswer?['agree','disagree','own']:d.kind==='request'?['reply','conditional','decline']:['accept','reciprocal','decline'];
 html+='<h2>Your response</h2>';
 if(!choice)html+=choices.map(k=>'<button data-choice="'+k+'">'+fmt[k]+'</button>').join('');
 else{const optional=['agree','disagree','decline','accept'].includes(choice);html+='<form id="respond"><strong>'+fmt[choice]+'</strong><label>'+(choice==='conditional'?'What I acknowledge':optional?'Note (optional)':'Your message')+'<textarea name="note" maxlength="2000" '+(optional?'':'required')+'></textarea></label>'+(choice==='conditional'?'<label>What I need in return<textarea name="condition" maxlength="2000" required></textarea></label>':'')+'<button type="submit">Send to '+theirs+'</button><button type="button" data-choice="">Change response</button></form>'}
 }else if(!revision||revision===1&&d.response.choice==='conditional'){html+='<p>Waiting for '+theirs+' to respond.</p><button id="refresh">Check for reply</button>'}else html+='<p>This exchange is complete.</p>';
 html+='<p class="hint">Links expire '+new Date(current.expires).toLocaleDateString()+'.</p>';view.innerHTML=html
}
async function load(force=false){const value=await api('GET');if(force||!current||value.revision!==current.revision){current=value;choice='';render()}}
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||busy)return;try{if(b.dataset.copy){const input=document.getElementById(b.dataset.copy);try{await navigator.clipboard.writeText(input.value);statusEl.textContent='Link copied.'}catch{input.select();statusEl.textContent='Copy the selected link.'}}else if('choice' in b.dataset){choice=b.dataset.choice;render()}else if(b.id==='refresh'){await load(true);statusEl.textContent='Up to date.'}}catch(err){statusEl.textContent=err.message}});
document.addEventListener('submit',async e=>{e.preventDefault();if(busy||e.target.id!=='respond')return;busy=true;const form=e.target,b=form.querySelector('button[type=submit]');b.disabled=true;const fields=Object.fromEntries(new FormData(form));try{await api('POST',{choice,...fields});await load(true);statusEl.textContent='Response sent.'}catch(err){statusEl.textContent=err.message}finally{busy=false;b.disabled=false}});
const parts=/^#([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(location.hash);if(parts){[,id,secret]=parts;load(true).catch(e=>statusEl.textContent=e.message)}else if(location.hash){statusEl.textContent='This link is incomplete. Ask for the full private link.'}else location.replace("/write?intent=offer");
setInterval(()=>{if(current&&!busy&&!choice&&!document.hidden)load().catch(()=>{})},10000);
