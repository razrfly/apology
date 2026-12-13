const main = document.querySelector("main[data-study]")
const face = document.querySelector(".phone-content")
const companion = document.querySelector(".companion")
if (companion) companion.innerHTML = document.querySelector("#primary-phone").innerHTML
const chapters = ["Write", "Open", "Reply", "Return"]
const studies = {
  tilt: ["Say it<br><em>directly.</em>", "Write an apology to one person, or ask them to acknowledge something that hurt.", 0],
  pair: ["Both sides<br>of <em>a letter.</em>", "Jeff writes. Cindy decides how to respond. Follow the same exchange from both phones.", 1],
  guide: ["How a letter<br><em>travels.</em>", "Follow a private apology from the first draft to the reply. Choose a chapter to try it.", 0]
}
const reduced = matchMedia("(prefers-reduced-motion: reduce)")
let draft = "I shared your news before you were ready. It was yours to tell. I’m sorry."
let reply = "Thank you for saying that."
let step = 0, timer
const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
function screen(label, title, content) {
  return '<small>'+label+'</small><h3>'+title+'</h3>'+content
}
function message(text) { return '<p class="message">'+escape(text)+'</p>' }
function advance(label) { return '<button type="button" data-advance>'+label+' →</button>' }

  const screens = [
    () => screen("Jeff · Sample draft","Write an apology",'<label>Your message<textarea maxlength="2000">'+escape(draft)+'</textarea></label>'+advance("Preview as Cindy")),
    () => screen("Cindy · Private invitation","An apology from Jeff",message(draft)+advance("Respond")),
    () => screen("Cindy · Optional reply","Your response",'<label>Personal note<textarea maxlength="2000">'+escape(reply)+'</textarea></label>'+advance("Preview reply")),
    () => screen("Jeff · Return link","Cindy replied",message(reply || "Cindy acknowledged the letter.")+advance("Replay"))
  ]
const layers = screens.map(() => face.appendChild(document.createElement("section")))
layers.forEach(layer => layer.className = "screen-layer")
function render() {
  layers.forEach((layer, index) => {
    const active = index === step
    if (active) layer.innerHTML = screens[index]()
    layer.classList.toggle("is-active", active)
    layer.inert = !active
    layer.setAttribute("aria-hidden", String(!active))
  })
  if (companion) companion.querySelector(".phone-content").innerHTML = screen("Jeff · Sender","Your letter",message(draft)+'<p>'+ (step===3?"Reply received.":"Keep your return link.")+'</p>')
  document.querySelectorAll(".guide-steps button").forEach((b,i)=>b.setAttribute("aria-pressed",String(i===step)))
}
function schedule() {
  clearInterval(timer)
  if (reduced.matches || document.hidden || face.contains(document.activeElement)) return
  const guided = main.dataset.study === "guide"
  timer = setInterval(() => { step = (step + 1) % chapters.length; render() }, guided ? 3400 : 2800)
}
function select(i) {step=i%chapters.length;render();clearInterval(timer)}
function variation() {
  const key=location.hash.slice(1)
  const name=Object.hasOwn(studies,key)?key:"tilt"
  main.dataset.study=name
  const [title,intro,start]=studies[name]
  document.querySelector("#study-title").innerHTML=title
  document.querySelector("#study-intro").textContent=intro
  document.querySelectorAll(".study-nav a[href^='#']").forEach(a=>a.toggleAttribute("aria-current",a.hash==="#"+name))
  step=start;render();schedule()
}
const steps=document.querySelector(".guide-steps")
if (steps) {
  chapters.forEach((name,i)=>{
    const button=document.createElement("button")
    button.textContent=name
    button.onclick=button.onmouseenter=button.onfocus=()=>select(i)
    steps.append(button)
  })
  steps.onmouseleave=schedule
}
face.oninput=e=>{if(step===0)draft=e.target.value;else if(step===2)reply=e.target.value}
face.onclick=e=>{if(e.target.closest("[data-advance]")){select(step+1);schedule()}}
face.onfocusin=()=>clearInterval(timer)
face.onfocusout=()=>setTimeout(schedule,0)
document.addEventListener("visibilitychange",schedule)
reduced.onchange=schedule
if (steps) {
  window.addEventListener("hashchange",variation)
  variation()
} else {
  render()
  schedule()
}
