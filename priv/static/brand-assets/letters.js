import {bindInviteShare} from "/brand-assets/share-invite.js"
import {bindPhotos} from "/brand-assets/private-photos.js"
import {bindReply} from "/brand-assets/reply.js"
const mailbox = document.getElementById("mailbox")
const shareInvite = mailbox.querySelector("#share-invite")
if (shareInvite) {
  bindInviteShare(shareInvite, shareInvite.dataset.invitation, mailbox.querySelector("#reply-status"))
}
bindPhotos(mailbox)
import("/brand-assets/story.js").then(({bindStory}) => bindStory(mailbox, params =>
  fetch("/write", {
    method:"POST", cache:"no-store",referrerPolicy:"no-referrer",
    headers:{"Content-Type":"application/json","x-csrf-token":document.querySelector("meta[name=csrf-token]").content},
    body:JSON.stringify({...params,action:"story_avatar",owner:document.body.dataset.owner,
      box:document.body.dataset.box,letter:document.getElementById("reader").dataset.letter})
  })
))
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
  bindReply(document.getElementById("reader"),document.getElementById("reply-status"))
  form.onsubmit = async event => {
    event.preventDefault()
    const status = document.getElementById("reply-status")
    const send = form.querySelector("button[type=submit]")
    if (send.disabled || form.querySelector("#review").hidden) return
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

const preference = document.getElementById("reply-emails")
preference.onchange = async () => {
  const status = document.getElementById("preference-status")
  preference.disabled = true
  try {
    const response = await fetch("/write", {method:"POST", headers:{
      "Content-Type":"application/json","x-csrf-token":document.querySelector("meta[name=csrf-token]").content
    }, body:JSON.stringify({action:"reply_emails",owner:document.body.dataset.owner,enabled:preference.checked})})
    if(!response.ok) throw new Error()
    status.textContent = "Saved."
  } catch {
    preference.checked = !preference.checked
    status.textContent = "Couldn’t save. Refresh and try again."
  } finally {preference.disabled = false}
}

for (const time of document.querySelectorAll("time[data-local]")) {
  time.textContent = new Date(time.dateTime).toLocaleString(undefined, {dateStyle:"medium", timeStyle:"short"})
}

const dialog = document.getElementById("delete-dialog")
if (dialog) {
  const confirm = document.getElementById("confirm-delete")
  const cancel = document.getElementById("cancel-delete")
  const error = document.getElementById("delete-error")
  document.getElementById("delete-letter").onclick = () => {
    error.textContent = ""
    dialog.showModal()
  }
  cancel.onclick = () => dialog.close()
  dialog.oncancel = event => { if (confirm.disabled) event.preventDefault() }
  confirm.onclick = async () => {
    const {owner, box} = document.body.dataset
    confirm.disabled = cancel.disabled = true
    try {
      const response = await fetch("/write", {
        method:"POST", headers:{"Content-Type":"application/json",
          "x-csrf-token":document.querySelector("meta[name=csrf-token]").content},
        body:JSON.stringify({action:"delete", owner, box, letter:document.getElementById("reader").dataset.letter})
      })
      if (response.status !== 204) throw new Error()
      location.replace("/write?view=letters&box=" + box)
    } catch {
      error.textContent = "Couldn’t confirm deletion. Refresh or try again."
      confirm.disabled = cancel.disabled = false
    }
  }
}
