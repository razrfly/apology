const mailbox = document.getElementById("mailbox")
const layoutKey = "apolojee.letters.layout"
const toggles = mailbox.querySelectorAll("[data-layout]")
function layout(value) {
  mailbox.dataset.layout = value === "list" ? "list" : "cards"
  for (const button of toggles) button.setAttribute("aria-pressed", String(button.dataset.layout === mailbox.dataset.layout))
}
try { layout(localStorage.getItem(layoutKey)) } catch { layout("cards") }
for (const button of toggles) button.onclick = () => {
  layout(button.dataset.layout)
  try { localStorage.setItem(layoutKey, button.dataset.layout) } catch {}
}
const menu = document.getElementById("new-letter")
document.addEventListener("click", event => { if (!menu.contains(event.target)) menu.open = false })
document.addEventListener("keydown", event => { if (event.key === "Escape") menu.open = false })
const form = document.getElementById("respond")
if (form) {
  const update = () => {
    const choice = form.elements.choice.value
    const conditional = choice === "conditional"
    form.elements.note.required = !["agree","disagree","accept","decline"].includes(choice)
    document.getElementById("prompt").textContent = conditional ? "What I acknowledge" : form.elements.note.required ? "Your message" : "Note (optional)"
    document.getElementById("condition").hidden = !conditional
    form.elements.condition.disabled = !conditional
    form.elements.condition.required = conditional
  }
  form.onchange = update
  update()
  form.onsubmit = async event => {
    event.preventDefault()
    const status = document.getElementById("reply-status")
    const send = form.querySelector("button")
    send.disabled = true
    try {
      const response = await fetch("/write", {method:"POST", headers:{
        "Content-Type":"application/json","x-csrf-token":document.querySelector("meta[name=csrf-token]").content
      },body:JSON.stringify({...Object.fromEntries(new FormData(form)), action:"reply", owner:document.body.dataset.owner,
        box:document.body.dataset.box,letter:document.getElementById("reader").dataset.letter})})
      if(response.ok) return location.reload()
      if(response.status===401) return location.replace("/write/auth?intent=letters")
      status.textContent = response.status===422 ? "Check your reply and try again." : "Refresh the letter to see its current status."
    } catch { status.textContent = "Couldn’t confirm your reply. Refresh before trying again." }
    send.disabled = false
  }
}
