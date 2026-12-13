import {bindPhotos} from "/brand-assets/private-photos.js"
import {bindReply} from "/brand-assets/reply.js"
const sharedPath = /^\/(letter|invite)\//.test(location.pathname)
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

bindReply(view,status)
let id, key, revision, pending = false;
import("/brand-assets/story.js").then(({bindStory}) => bindStory(view, params =>
  fetch("/api/thread/" + id, {
    method:"POST", cache:"no-store", referrerPolicy:"no-referrer",
    headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify({...params,action:"story_avatar"})
  })
))
const refreshPhotos = bindPhotos(view,()=>key)
async function request(method, body) {
  const response = await fetch("/api/thread/" + id, {method,cache:"no-store",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:body && JSON.stringify(body)});
  await display(response);
}
async function display(response){
  if(response.status === 404){
    revision = undefined
    view.replaceChildren()
    refreshPhotos()
    const saved = document.createElement("a")
    saved.href = "/write?view=letters"
    saved.textContent = "Open My letters"
    view.append("This link is no longer available. If you saved it, ", saved)
    throw new Error("Ask the sender for a new link.")
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to open the exchange.");
  if (revision === undefined || data.revision > revision) {
    id=data.exchange.id;
    revision=data.revision;
    view.innerHTML=data.html;
    refreshPhotos()
    if(data.role==="recipient"){
      view.querySelector("#save-slot")?.append(savePanel)
      savePanel.hidden=false
      const deadline = new Date(data.exchange.expires_at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})
      document.getElementById("guest-deadline").textContent = "This link expires on " + deadline + "."
      if (!info.textContent) info.textContent = accountLink.textContent === "My letters"
        ? "Save this letter before then to keep it and its replies."
        : "To keep this letter and its replies, create an account or sign in and save it before then."
      const close=view.querySelector("#close-letter")
      if(close)close.hidden=!sharedPath
      view.querySelector("#reader")?.focus()
    }
    if(data.invite){document.querySelector("#invite").value=data.invitation_url;document.querySelector("#return").value=location.href;}
    view.querySelector("[data-letter-panel]")?.focus()
  }
}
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
    status.textContent="";
  }catch(err){status.textContent=err.message;}finally{pending=false;button.disabled=false;}
});
// Only the browser can distinguish a bare /thread visit from a private fragment link.
if(!location.hash && /^\/thread\/?$/.test(location.pathname)){
  location.replace("/write?intent=offer");
}
if(sharedPath){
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
      info.textContent = "Create an account or sign in, then return to this tab to save the letter before the link expires."
      saveStart.textContent = "Check sign-in"
      return
    }
    saveStart.hidden = true
    info.textContent = "Save to " + account.email + " to keep this letter and replies after the link expires."
    confirmSave.hidden = false
    confirmSave.onclick = async () => {
      confirmSave.disabled = true
      try {
        const response = await fetch("/write", {method:"POST", headers:{"Content-Type":"application/json","x-csrf-token":csrf},
          body:JSON.stringify({action:"save",owner:String(account.id),letter:id,key})})
        if(response.status===401) return checkAccount()
        if(!response.ok) throw new Error()
        confirmSave.hidden = true
        info.textContent = "Saved in My letters → Received. You can read it there until you delete it."
        const link = document.getElementById("saved-letter")
        link.href = "/write?view=letters&box=received&letter=" + id
        link.hidden = false
      } catch {
        info.textContent = "This letter couldn’t be saved to this account. Check the link and try again."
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
    if (id && !savePanel.hidden) checkAccount()
  })
}
