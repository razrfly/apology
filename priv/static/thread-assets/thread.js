const view = document.querySelector("#view");
const status = document.querySelector("#status");
const savePanel = document.getElementById("save-invitation")
const accountLink = document.getElementById("account-link")
async function refreshAccount(){
  if(!accountLink)return
  try {
    const response = await fetch("/write/session",{cache:"no-store",referrerPolicy:"no-referrer"})
    if(!response.ok)return
    const {account} = await response.json()
    accountLink.href = account ? "/write?view=letters" : "/write/auth?intent=letters"
    accountLink.textContent = account ? "My letters" : "Sign in"
  } catch { /* Reading does not depend on sign-in. */ }
}
refreshAccount()
window.addEventListener("focus",refreshAccount)

function panel(name){
  for(const node of view.querySelectorAll("#reader,#choices,#compose,#review"))node.hidden=node.id!==name
  status.textContent=""
  document.getElementById(name).focus()
}
view.addEventListener("click",event=>{
  const button=event.target.closest("button")
  if(!button || pending)return
  if(button.id==="close-letter")return location.reload()
  if(button.dataset.panel)return panel(button.dataset.panel)
  const form=view.querySelector("#respond")
  if(button.dataset.choice){
    if(form.elements.choice.value!==button.dataset.choice){
      form.reset()
      form.elements.choice.value=button.dataset.choice
    }
    updateFields()
    const title=button.querySelector("strong").textContent
    document.getElementById("reply-title").textContent=title
    document.getElementById("decision").textContent=title
    panel("compose")
  }
  if(button.id==="review-reply"){
    for(const field of form.querySelectorAll("textarea")){
      field.setCustomValidity(field.required&&!field.value.trim()?"Please add a message.":"")
      field.oninput=()=>field.setCustomValidity("")
    }
    if(!form.reportValidity())return
    document.getElementById("review-note").textContent=form.elements.note.value.trim()
    const condition=document.getElementById("review-condition")
    condition.hidden=form.elements.condition.disabled
    condition.querySelector("article").textContent=form.elements.condition.value.trim()
    panel("review")
  }
})
let id, key, revision, pending = false;
async function request(method, body) {
  const response = await fetch("/api/thread/" + id, {method,cache:"no-store",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:body && JSON.stringify(body)});
  await display(response);
}
async function display(response){
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to open the exchange.");
  if (revision === undefined || data.revision > revision) {
    id=data.exchange.id;
    revision=data.revision;
    view.innerHTML=data.html;
    if(data.role==="recipient"){
      view.querySelector("#save-slot")?.append(savePanel)
      savePanel.hidden=false
      const close=view.querySelector("#close-letter")
      if(close)close.hidden=!location.pathname.startsWith("/invite/")
      view.querySelector("#reader")?.focus()
    }
    if(data.invite){document.querySelector("#invite").value=data.invitation_url;document.querySelector("#return").value=location.href;}
    updateFields();
  }
}
function updateFields(){
  const form=document.querySelector("#respond");
  if(!form)return;
  const choice=form.elements.choice.value, conditional=choice==="conditional";
  form.elements.note.required=!["agree","disagree","accept","decline"].includes(choice);
  document.querySelector("#prompt").textContent=conditional?"What I acknowledge":form.elements.note.required?"Your message":"Note (optional)";
  document.querySelector("#condition").hidden=!conditional;
  form.elements.condition.disabled=!conditional;
  form.elements.condition.required=conditional;
}
view.addEventListener("change",updateFields);
view.addEventListener("click",async e=>{
  if(!e.target.dataset.copy)return;
  const input=document.getElementById(e.target.dataset.copy);
  try{await navigator.clipboard.writeText(input.value);status.textContent="Link copied.";}catch{input.select();status.textContent="Copy the selected link.";}
});
view.addEventListener("submit",async e=>{
  e.preventDefault();if(pending)return;
  const form=e.target,button=form.querySelector("button[type=submit]");
  if(form.querySelector("#review")?.hidden)return;
  pending=true;button.disabled=true;
  try{
    await request("POST",Object.fromEntries(new FormData(form)));
    status.textContent="Response sent.";
  }catch(err){status.textContent=err.message;}finally{pending=false;button.disabled=false;}
});
// Only the browser can distinguish a bare /thread visit from a private fragment link.
if(!location.hash && /^\/thread\/?$/.test(location.pathname)){
  location.replace("/write?intent=offer");
}
if(location.pathname.startsWith("/invite/")){
  const open=document.querySelector("#open-letter");
  if(open)open.onclick=async()=>{
    open.disabled=true;
    key=location.pathname.split("/")[2];
    try{
      await display(await fetch(location.pathname,{method:"POST",cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"}));
      status.textContent="";
    }catch{status.textContent="Couldn’t open this invitation. Try again or ask the sender for a fresh link.";open.disabled=false;}
  };
}else if(!location.hash && location.pathname.startsWith("/thread/card/")){
  view.innerHTML='<h1>Part of the link is missing</h1><p>Ask the sender to open Sent in My letters and copy the invitation again.</p><a href="/write?view=letters&box=sent">Go to Sent →</a>';
}else if(location.hash){
  view.replaceChildren();
  const match=/^#([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(location.hash);
  if(match){[,id,key]=match;request("GET").catch(e=>status.textContent=e.message);}
  else status.textContent="This link is incomplete.";
}
setInterval(()=>{if(revision!==undefined&&!pending&&!document.hidden)request("GET").catch(e=>status.textContent=e.message);},10000);

// A second participant link can open in the same tab with only the fragment changed.
window.addEventListener("hashchange", () => location.reload());

// Reading and replying work without saving. Keep the invitation in this tab during sign-in.
const saveStart = document.getElementById("save-start")
const confirmSave = document.getElementById("save-confirm")
const signIn = document.getElementById("save-login")
const info = document.getElementById("save-info")
async function checkAccount() {
  saveStart.disabled = true
  confirmSave.hidden = true
  try {
    const session = await fetch("/write/session",{cache:"no-store"})
    if(!session.ok) throw new Error()
    const {account,csrf} = await session.json()
    signIn.hidden = !!account
    if(!account){
      info.textContent = "Sign in, then come back here to confirm. You can also reply without saving."
      saveStart.textContent = "Check sign-in"
      return
    }
    saveStart.hidden = true
    info.textContent = "Save this invitation to " + account.email + "? Only save letters intended for you."
    confirmSave.hidden = false
    confirmSave.onclick = async () => {
      confirmSave.disabled = true
      try {
        const response = await fetch("/write", {method:"POST", headers:{"Content-Type":"application/json","x-csrf-token":csrf},
          body:JSON.stringify({action:"save",owner:String(account.id),letter:id,key})})
        if(response.status===401) return checkAccount()
        if(!response.ok) throw new Error()
        confirmSave.hidden = true
        info.textContent = "Saved to My letters."
        const link = document.getElementById("saved-letter")
        link.href = "/write?view=letters&box=received&letter=" + id
        link.hidden = false
      } catch {
        info.textContent = "This invitation couldn’t be saved to this account. You can still use the original link."
        confirmSave.hidden = true
        saveStart.hidden = false
      } finally { confirmSave.disabled = false }
    }
  } catch { info.textContent = "Couldn’t check your account. Please try again." }
  finally { saveStart.disabled = false }
}
if(saveStart) {
  saveStart.onclick = checkAccount
  window.addEventListener("focus",()=>{if(!signIn.hidden) checkAccount()})
  window.addEventListener("storage",event=>{
    if(event.key!=="apolojee.account-change") return
    info.textContent=""
    confirmSave.hidden=true
    document.getElementById("saved-letter").hidden=true
    saveStart.hidden=false
    saveStart.textContent="Save to My letters"
    if(!signIn.hidden)checkAccount()
  })
}
