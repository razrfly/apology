// The guest letter never leaves this tab. Only the step goes into browser history.
const composer = document.getElementById("composer")
if (composer) startComposer(composer)

function startComposer(root) {
  try { document.documentElement.dataset.mode = localStorage.getItem("apolojee.appearance") || "" } catch {}
  const byId = id => document.getElementById(id)
  const form = byId("letter")
  const steps = ["name", "write", "preview", "delivery", "signin"]
  const fields = ["recipient", "message", "sender", "email"].map(key => byId("letter_" + key))
  const [recipient, message, sender, email] = fields
  const key = "apolojee.guest." + root.dataset.intent
  const lifetime = 30 * 60 * 1000
  let step = "name"
  let trail = history.state?.trail || []
  let deadline
  let warning
  let expiry

  function notice(text) {
    byId("draft-notice").textContent = text
    byId("draft-notice").hidden = !text
  }

  function storageError() {
    byId("retention").textContent = "Storage unavailable. Refreshing will clear your draft."
  }

  function schedule(end) {
    deadline = end
    clearTimeout(warning)
    clearTimeout(expiry)
    warning = setTimeout(() => {
      byId("extend").hidden = false
      notice("Your draft will expire soon. Continue editing to keep it.")
    }, Math.max(0, end - Date.now() - 120000))
    expiry = setTimeout(checkExpiry, Math.max(0, end - Date.now()))
  }

  function checkExpiry() {
    if (deadline && Date.now() >= deadline) {
      clear("Your draft expired after 30 minutes of inactivity.")
      return true
    }
    return false
  }

  function save() {
    if (!byId("extend").hidden) {
      notice("")
      byId("extend").hidden = true
    }
    schedule(Date.now() + lifetime)
    const draft = {step, deadline, channel: form.elements.channel.value}
    for (const field of fields) draft[field.id] = field.value
    try {
      sessionStorage.setItem(key, JSON.stringify(draft))
    } catch { storageError() }
  }

  function clear(reason) {
    clearTimeout(warning)
    clearTimeout(expiry)
    deadline = null
    try { sessionStorage.removeItem(key) } catch { storageError() }
    byId("clear-dialog").close()
    byId("extend").hidden = true
    form.reset()
    for (const field of fields) field.setCustomValidity("")
    show("name")
    trail = []
    history.replaceState({step, trail}, "")
    notice(reason)
  }

  function delivery() {
    const link = byId("link-method").checked
    byId("address").hidden = link
    email.disabled = link
    byId("destination").textContent = link
      ? "You’ll confirm before a link is created."
      : "You’ll confirm before anything is sent to " + email.value + "."
  }

  function validate(field) {
    field.setCustomValidity(field.value && !field.value.trim() ? "Please enter more than spaces." : "")
  }

  function show(target, focus = true) {
    const index = steps.indexOf(target)
    step = index < 0 ? "name" : target
    // A user may go forward after clearing a draft or editing an earlier field.
    delivery()
    for (const id of steps) {
      const section = byId(id)
      section.disabled = false
      if (id === step) break
      if ([...section.elements].some(input => input.willValidate && !input.validity.valid)) {
        step = id
        break
      }
    }
    for (const id of steps) {
      byId(id).disabled = id !== step
      byId(id).hidden = id !== step
    }
    const section = step === "preview" ? "Preview · " : step === "delivery" ? "Delivery · " : ""
    byId("progress").textContent = section + (steps.indexOf(step) + 1) + "/" + steps.length
    root.querySelectorAll("[data-recipient]").forEach(node => node.textContent = recipient.value.trim())
    root.dataset.current = step
    root.querySelectorAll("[data-body]").forEach(node => node.textContent = message.value.trim())
    root.querySelectorAll("[data-sender]").forEach(node => node.textContent = sender.value.trim())
    root.querySelectorAll("[data-jump]").forEach(button => {
      const current = button.dataset.jump === step
      const completed = steps.indexOf(button.dataset.jump) < steps.indexOf(step)
      button.disabled = !completed
      button.setAttribute("aria-current", current ? "step" : "false")
    })
    byId("summary").hidden = step !== "signin"
    byId("summary-channel").textContent = email.disabled ? "Private link" : "Email"
    byId("count").textContent = message.value.length + " / 2,000"
    if (focus) {
      byId(step).querySelector("h1").focus({preventScroll:true})
      window.scrollTo(0, 0)
    }
  }

  function go(target) {
    if (checkExpiry()) return
    const previous = step
    show(target)
    if (previous !== step) {
      trail = [...trail, previous]
      history.pushState({step, trail}, "")
    }
    save()
  }

  form.addEventListener("submit", event => {
    event.preventDefault()
    if (step !== "signin") go(steps[steps.indexOf(step) + 1])
  })
  form.addEventListener("input", event => {
    if (checkExpiry()) return
    validate(event.target)
    if (event.target.name === "channel") delivery()
    byId("count").textContent = message.value.length + " / 2,000"
    notice("")
    save()
  })
  root.querySelectorAll("[data-step]").forEach(button => {
    button.addEventListener("click", () => go(button.dataset.step))
  })
  // Back and the desktop progress rail revisit earlier entries instead of
  // creating a second copy of the previous screen in the browser history.
  function revisit(target) {
    if (checkExpiry()) return
    const index = trail.lastIndexOf(target)
    if (index >= 0) {
      history.go(index - trail.length)
    } else {
      show(target)
      history.replaceState({step, trail}, "")
      save()
    }
  }
  root.querySelectorAll("[data-jump]").forEach(button => {
    button.addEventListener("click", () => revisit(button.dataset.jump))
  })
  byId("back").addEventListener("click", event => {
    if (step === "name") return
    event.preventDefault()
    revisit(steps[steps.indexOf(step) - 1])
  })
  byId("discard").onclick = () => byId("clear-dialog").showModal()
  byId("keep").onclick = () => byId("clear-dialog").close()
  byId("confirm-clear").onclick = () => clear("Draft cleared.")
  byId("extend").onclick = () => { if (!checkExpiry()) save() }
  window.addEventListener("popstate", event => {
    if (!checkExpiry()) {
      trail = event.state?.trail || []
      show(event.state?.step)
      if (deadline) save()
    }
  })
  document.addEventListener("visibilitychange", checkExpiry)
  window.addEventListener("pageshow", checkExpiry)

  let saved
  try { saved = JSON.parse(sessionStorage.getItem(key)) } catch { storageError() }
  if (saved && saved.deadline > Date.now() && steps.includes(saved.step)) {
    for (const field of fields) {
      field.value = String(saved[field.id] ?? "").slice(0, field.maxLength)
      validate(field)
    }
    byId("email-method").checked = saved.channel === "email"
    byId("link-method").checked = saved.channel !== "email"
    schedule(saved.deadline)
    show(saved.step, false)
  } else if (saved) {
    clear("Your draft expired. You can start again.")
  } else {
    show("name", false)
  }
  history.replaceState({step, trail}, "")
}
