const byId = id => document.getElementById(id)
const signature = byId("signature")
const mine = byId("mine")
const join = byId("join")
const meter = byId("meter")
const initial = meter.value

function setSigned(signed) {
  meter.value = initial + Number(signed)
  byId("count").textContent = meter.value.toLocaleString("en-US")
  byId("remaining").textContent = signed
    ? "You signed. Your name appears under Supporters."
    : (meter.max - initial).toLocaleString("en-US") + " more to reach the next milestone."
  mine.hidden = !signed
  join.textContent = signed ? "Remove my signature" : "Sign the open letter"
}

join.onclick = () => mine.hidden ? signature.showModal() : setSigned(false)
byId("anon").onchange = event => {
  byId("name").disabled = event.target.checked
}

byId("form").onsubmit = event => {
  event.preventDefault()
  const reason = byId("reason").value.trim()
  mine.querySelector("p").textContent = reason ? "“" + reason + "”" : "Signed the open letter"
  mine.querySelector("b").textContent = byId("anon").checked ? "Anonymous" : byId("name").value.trim()
  setSigned(true)
  signature.close()
}

byId("share").onclick = () => {
  byId("copy").textContent = "Copy invitation"
  byId("sharing").showModal()
}
byId("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(byId("message").value)
    byId("copy").textContent = "Copied"
  } catch {
    byId("message").select()
    byId("copy").textContent = "Selected — copy with ⌘C or Ctrl+C"
  }
}
document.querySelectorAll("[data-close]").forEach(button => {
  button.onclick = () => button.closest("dialog").close()
})
