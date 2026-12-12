import { updateShareSample } from "/brand-assets/share-sample.js"
const view = document.querySelector("#view");
const status = document.querySelector("#status");
let id, key, revision, pending = false;
function link(secret,card) {return location.origin + "/thread" + (card ? "/card/"+card : "") + "#" + id + "." + secret;}
async function request(method, body) {
  const response = await fetch("/api/thread/" + id, {method,cache:"no-store",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:body && JSON.stringify(body)});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to open the exchange.");
  if (revision === undefined || data.revision > revision) {
    revision=data.revision;
    view.innerHTML=data.html;
    if(data.invite){document.querySelector("#invite").value=link(data.invite,data.card_id);document.querySelector("#return").value=link(key);}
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
  const form=e.target,creating=form.id==="create",button=form.querySelector("button[type=submit]");
  pending=true;button.disabled=true;
  try{
    if(creating&&!id){id=crypto.randomUUID();key=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");}
    await request(creating?"PUT":"POST",Object.fromEntries(new FormData(form)));
    if(creating){
      history.replaceState(null,"",link(key));
      document.getElementById("account")?.setAttribute("hidden", "");
    }
    status.textContent=creating?"Save your return link before sharing the invitation.":"Response sent.";
  }catch(err){status.textContent=err.message;}finally{pending=false;button.disabled=false;}
});
const create = document.querySelector("#create");
if(create) {
  create.addEventListener("input",()=>{
    const fields=create.elements;
    updateShareSample(fields.sender_name.value, fields.share_name.checked, fields.kind.value);
  });
}
if(!location.hash && location.pathname.startsWith("/thread/card/")){
  view.replaceChildren();
  status.textContent="Open the full invitation link to read this letter.";
}
if(location.hash){
  view.replaceChildren();
  const match=/^#([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(location.hash);
  if(match){[,id,key]=match;request("GET").catch(e=>status.textContent=e.message);}
  else status.textContent="This link is incomplete.";
}
setInterval(()=>{if(revision!==undefined&&!pending&&!document.hidden)request("GET").catch(e=>status.textContent=e.message);},10000);

// A second participant link can open in the same tab with only the fragment changed.
window.addEventListener("hashchange", () => location.reload());
