import {artwork} from "./celebration.js"

// The simulated recipient never contacts the thread API.
const story = document.querySelector(".story-summary")
const intro = story.querySelector(".story-intro")
const quote = story.querySelector("blockquote")
const sender = intro.querySelector(".sender").textContent
const recipient = intro.querySelector(".recipient").textContent
const translation = story.querySelector(".translation")
const translated = translation || intro.querySelector(".medium").textContent.startsWith("Translated ")
const wording = translated ? "English translation" : "Excerpt"
const words = (translation || quote.querySelector(".excerpt") || quote).textContent.trim()
const css = document.createElement("link")
css.rel = "stylesheet"
css.href = new URL("phone-study.css", import.meta.url)
document.head.append(css)

const study = document.createElement("section")
study.id = "phone-study"
study.setAttribute("aria-label", "Recipient phone preview")
study.innerHTML = `
  <div class="phone-caption">What if it arrived today?</div>
  <div class="phone-context"></div>
  <button class="phone-alert" aria-haspopup="dialog">
    <i class="aj" aria-hidden="true"></i>
    <span><span class="alert-app">Apolojee <span>now</span></span><strong></strong></span>
    <span aria-hidden="true">›</span>
  </button>
  <div class="phone-stage">
    <div class="story-device">
      <div class="story-status" aria-hidden="true">9:41<i></i><b></b></div>
      <div class="story-brand"><i class="aj" aria-hidden="true"></i>apolojee</div>
      <div class="story-screen" aria-live="polite">
        <div class="story-to"></div>
        <strong></strong>
        <div class="story-message"></div>
        <div class="story-note"></div>
      </div>
      <button class="phone-action"></button>
    </div>
  </div>
  <button class="phone-expand" aria-controls="phone-body"></button>
  <dialog aria-label="Apolojee recipient preview">
    <button class="phone-close">Close ×</button>
  </dialog>`
const find = selector => study.querySelector(selector)
const stage = find(".phone-stage")
const device = find(".story-device")
const alert = find(".phone-alert")
const expand = find(".phone-expand")
const dialog = find("dialog")
const action = find(".phone-action")
const originalScreen = find(".story-screen").cloneNode(true)
let celebration

async function prepareCelebration() {
  const base = new URL("portraits/", import.meta.url)
  const response = await fetch(new URL("people.json", base))
  if (!response.ok) return
  const people = await response.json()
  if (!people[sender] || !people[recipient]) return

  const card = document.createElement("div")
  card.className = "imagined-ending"
  const photos = [sender, recipient].map(name => new URL(people[name].file, base).href)
  card.innerHTML = '<div class="ending-caption">An imagined ending</div>' + artwork(photos, [
    [9,14],[83,15],[15,19],[92,25],[5,30],[87,20],[91,48],[10,46],[20,47],[86,46],
    [6,55],[93,54],[9,72],[90,69],[15,78],[87,78],[62,77],[39,81],[74,10],[3,64]
  ])
  const names = [sender, recipient]
  const label = names.map(name => name.split(" ").pop())
  const short = label[0] === label[1] ? names.map(name => name.split(" ")[0]) : label
  card.querySelector(".reunion-names").textContent = short.join(" & ")
  card.querySelector(".reunion").setAttribute("aria-label", names.join(" and ") + ". We’re good again.")
  await Promise.all([...card.querySelectorAll("img")].map((image, index) => {
    const person = people[names[index]]
    image.style.objectPosition = person.position
    return image.decode()
  }))
  celebration = card
  for (const phone of study.querySelectorAll('[data-step="reply"]')) screen("reply", phone)
}

// A missing portrait should never interrupt the original letter and reply flow.
prepareCelebration().catch(() => {})
device.id = "phone-body"
find(".phone-context").textContent = "A preview of what " + recipient + " could see on Apolojee."
find(".story-to").textContent = "For " + recipient
find(".phone-alert strong").textContent = sender + " sent you an apology."
alert.setAttribute("aria-label", "Open the notification from " + sender)
const screens = {
  invite: [sender + " sent you an apology", "You can read it whenever you’re ready.", "No account needed. A reply is optional.", "Read the apology →", "read"],
  read: ["An apology from " + sender, "“" + words + "”", wording + " · " + intro.querySelector(".year").textContent, "Response options →", "reply"],
  reply: ["Would you like to reply?", "You can acknowledge the apology, write a personal note or leave it here.", "This is a historical preview. Nothing will be sent.", "Back to invitation ↺", "invite"]
}
function screen(key, handset = device) {
  handset.dataset.step = key
  const body = handset.querySelector(".story-screen")
  const advance = handset.querySelector(".phone-action")
  handset.querySelector(".phone-back")?.remove()
  if (key === "celebrate") {
    body.replaceChildren(celebration.cloneNode(true))
    advance.textContent = "Back to invitation ↺"
    advance.onclick = () => screen("invite", handset)
    return
  }
  if (body.querySelector(".imagined-ending")) {
    body.replaceChildren(...originalScreen.cloneNode(true).childNodes)
    body.querySelector(".story-to").textContent = "For " + recipient
  }
  const [title, message, note, label, next] = screens[key]
  body.querySelector("strong").textContent = title
  body.querySelector(".story-message").textContent = message
  body.querySelector(".story-note").textContent = note
  advance.textContent = label
  advance.onclick = () => screen(next, handset)
  if (key === "reply" && celebration) {
    const back = document.createElement("button")
    back.className = "phone-back"
    back.type = "button"
    back.textContent = label
    back.onclick = () => {
      screen(next, handset)
      advance.focus({preventScroll:true})
    }
    advance.after(back)
    advance.textContent = "Imagine both accept →"
    advance.onclick = () => screen("celebrate", handset)
  }
}
function unfold(open) {
  stage.classList.toggle("folded", !open)
  device.inert = !open
  expand.setAttribute("aria-expanded", String(open))
  expand.textContent = open ? "Collapse preview ↑" : "Open the phone ↓"
}
expand.onclick = () => {
  const open = device.inert
  unfold(open)
  if (open) action.focus({preventScroll:true})
  stage.scrollIntoView({block:"start"})
}
alert.onclick = () => {
  const invitation = device.cloneNode(true)
  invitation.removeAttribute("id")
  invitation.inert = false
  screen("invite", invitation)
  dialog.append(invitation)
  dialog.showModal()
}
find(".phone-close").onclick = () => dialog.close()
dialog.onclick = event => {
  if (event.target === dialog) dialog.close()
}
dialog.onclose = () => dialog.querySelector(".story-device")?.remove()

unfold(false)
screen("read")

const letter = story.querySelector(".story-document")
const delivery = document.createElement("section")
delivery.className = "delivery-preview"
const label = document.createElement("div")
label.textContent = "On " + recipient + "’s lock screen"
delivery.append(label, alert)

const compact = matchMedia("(max-width:959px)")
function place() {
  if (dialog.open) dialog.close()
  if (compact.matches) {
    letter.after(study, delivery)
  } else {
    intro.querySelector("small").after(delivery)
    intro.append(study)
  }
}
place()
compact.addEventListener("change", place)
