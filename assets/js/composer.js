import {photoPicker} from "./photo_picker"
import { updateShareSample } from "../../priv/static/brand-assets/share-sample.js"
// Keep guest content in tab storage until the writer signs in and saves.
const composer = document.getElementById("composer")
if (composer) startComposer(composer)

function startComposer(root) {
  try { document.documentElement.dataset.mode = localStorage.getItem("apolojee.appearance") || "" } catch {}
  const byId = id => document.getElementById(id)
  const form = byId("letter")
  const photos = photoPicker(byId("photo-picker"))
  const steps = ["name", "write", "preview", "delivery", "signin"]
  const fields = ["recipient", "message", "sender", "email"].map(key => byId("letter_" + key))
  const [recipient, message, sender, email] = fields
  function explainPrivacy(group) {
    const personal = form.elements[group].value === "personal"
    byId(group + "-hint").textContent = personal
      ? "Chat previews and emails show your name and letter type. Chat apps may keep a copy."
      : "Chat previews and emails hide your name and letter type. Your signature appears inside the letter."
    return personal
  }
  const key = "apolojee.guest." + root.dataset.intent
  const lifetime = 30 * 60 * 1000
  const remember = byId("remember-signature")
  let signatureEdited = false

  function suggestSignature() {
    const name = root.dataset.signature
    if (!signatureEdited && !sender.value && name && name.length <= sender.maxLength) {
      sender.value = name
      validate(sender)
    }
  }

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
    const draft = {rememberSignature: remember?.checked, signatureEdited, owner: root.dataset.owner, step, draftId, deadline, share_name: form.elements.visibility.value === "personal", email_style: form.elements.email_style.value, channel: form.elements.channel.value}
    for (const field of fields) draft[field.id] = field.value
    try {
      sessionStorage.setItem(key, JSON.stringify(draft))
      return true
    } catch { storageError(); return false }
  }

  function clear(reason) {
    clearTimeout(warning)
    clearTimeout(expiry)
    deadline = null
    draftId = null
    try { sessionStorage.removeItem(key) } catch { storageError() }
    byId("clear-dialog").close()
    byId("extend").hidden = true
    photos?.clear()
    form.reset()
    signatureEdited = false
    suggestSignature()
    for (const field of fields) field.setCustomValidity("")
    show("name")
    trail = []
    history.replaceState({step, trail}, "")
    notice(reason)
  }

  function delivery() {
    const link = byId("link-method").checked
    byId("address").hidden = link
    updateShareSample(sender.value, explainPrivacy("visibility"), root.dataset.intent)
    email.disabled = link
    byId("destination").textContent = link
      ? "You’ll confirm before a link is created."
      : "You’ll confirm before anything is sent to " + email.value + "."
  }

  function validate(field) {
    field.setCustomValidity(field.value && !field.value.trim() ? "Please enter more than spaces." : "")
  }

  function show(target, focus = true) {
    if (persisted && target !== "signin") {
      persisted = false
      history.replaceState({step,trail},"",base)
    }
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
    renderSave()
    photos?.show(step, persisted)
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
    if (step !== "signin") {
      go(steps[steps.indexOf(step) + 1])
      if (enabled && step === "signin") submitDraft()
    }
  })
  form.addEventListener("input", event => {
    if (completed || checkExpiry()) return
    if (event.target === sender) signatureEdited = true
    validate(event.target)
    if (["channel","visibility"].includes(event.target.name)) delivery()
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
    if (busy) return event.preventDefault()
    if (step === "name") return
    event.preventDefault()
    revisit(steps[steps.indexOf(step) - 1])
  })
  byId("discard").onclick = () => byId("clear-dialog").showModal()
  byId("keep").onclick = () => byId("clear-dialog").close()
  byId("confirm-clear").onclick = () => clear("Draft cleared.")
  byId("extend").onclick = () => { if (!checkExpiry()) save() }
  window.addEventListener("popstate", event => {
    if (completed || busy) return location.reload()
    if (!checkExpiry()) {
      trail = event.state?.trail || []
      show(event.state?.step)
      if (deadline) save()
    }
  })
  document.addEventListener("visibilitychange", checkExpiry)
  window.addEventListener("pageshow", checkExpiry)

  const params = new URLSearchParams(location.search)
  const enabled = root.dataset.auth === "enabled"
  const signed = root.dataset.signed === "yes"
  const intent = root.dataset.intent
  const base = "/write?intent=" + intent
  const csrf = document.querySelector("meta[name=csrf-token]")?.content
  let draftId
  let busy = false
  let persisted = false
  let revision
  let completed = false
  const canSend = root.dataset.delivery === "enabled"

  function renderSave() {
    if (!enabled) return
    const noun = intent === "request" ? "apology request" : "apology"
    byId("signin").querySelector("h1").textContent = persisted
      ? "Your " + noun + " is ready" : signed ? "Save your " + noun : "Sign in to save your " + noun
    byId("save-status").textContent = persisted
      ? "Saved privately. Nothing has been sent." : "Nothing has been sent."
    byId("saved-preview").hidden = !persisted
    byId("delivery-next").hidden = !persisted
    byId("review").textContent = persisted ? "Edit " + noun : "Review " + noun
    byId("review").dataset.step = persisted ? "write" : "preview"
    if (persisted) byId("destination").textContent = email.disabled ? "Delivery by private link." : "Private link and email to " + email.value + "."
    byId("delivery-next").disabled = !canSend
    byId("delivery-next").textContent = (email.disabled ? "Create private link" : "Create link & send email") + (canSend ? "" : " · Coming soon")
    if (persisted) {
      const theme = form.elements.email_style.value === "dark" ? "Dark" : "Light"
      byId("destination").textContent += " " + theme + " theme. " + (form.elements.visibility.value === "personal" ? "Personal invitation." : "Private invitation. Your signature appears inside.")
    }
    byId("save-letter").hidden = persisted
    byId("save-letter").textContent = signed ? "Save privately" : "Sign in to save"
    byId("retention").textContent = persisted ? "Saved to your account" : "This tab only · 30 min idle limit"
    byId("discard").hidden = persisted
  }

  function lock(value) {
    busy = value
    form.inert = value
    byId("journey").inert = value
    byId("discard").disabled = value
    if (byId("logout")) byId("logout").disabled = value
  }

  function authenticate() {
    if (!save()) {
      notice("Allow tab storage before signing in so your draft can be restored.")
      return
    }
    location.assign("/write/auth?intent=" + intent)
  }

  async function submitDraft() {
    if (busy || checkExpiry() || step !== "signin" || persisted) return
    if (!signed) return authenticate()
    draftId ||= crypto.randomUUID()
    save()
    lock(true)
    byId("save-status").textContent = "Saving privately…"
    try {
      const draft = {intent, share_name: form.elements.visibility.value === "personal", email_style: form.elements.email_style.value, channel: form.elements.channel.value, recipient: recipient.value,
        sender: sender.value, message: message.value, email: email.disabled ? null : email.value}
      const response = await fetch("/write/drafts/" + draftId, {
        method:"PUT", headers:{"content-type":"application/json","x-csrf-token":csrf},
        body: JSON.stringify({draft, owner: root.dataset.owner, remember_signature: remember?.checked === true}),
      })
      if (response.status === 401) {
        byId("save-letter").textContent = "Sign in again"
        byId("save-letter").onclick = authenticate
        byId("save-status").textContent = "Please sign in again to save this draft."
        return
      }
      if (!response.ok) throw new Error()
      if (remember) remember.checked = false
      if (photos?.selected()) {
        history.replaceState({}, "", base + "&draft=" + draftId)
        await restoreDraft(draftId)
      } else location.replace(base + "&draft=" + draftId)
    } catch {
      byId("save-status").textContent = "Couldn’t save. Review your letter or try again."
    } finally { lock(false) }
  }

  async function restoreDraft(id) {
    lock(true)
    const opening = byId("opening-letter")
    if (!opening) notice("Opening your letter…")
    try {
      if (!signed || !/^[0-9a-f-]{36}$/.test(id)) throw new Error()
      const response = await fetch("/write/drafts/" + id)
      if (!response.ok) throw new Error()
      const draft = await response.json()
      if (draft.intent !== intent) throw new Error()
      draftId = draft.id
      revision = draft.revision
      form.elements.visibility.value = draft.share_name ? "personal" : "private"
      form.elements.email_style.value = draft.email_style || "lime"
      for (const field of fields) field.value = draft[field.id.slice(7)] || ""
      byId("email-method").checked = draft.channel === "email"
      byId("link-method").checked = draft.channel === "link"
      persisted = true
      trail = []
      show("signin", false)
      history.replaceState({step,trail},"")
      notice("")
      if (draft.status) receipt(draft)
      root.hidden = false
      if (opening) opening.hidden = true
      try {
        if (JSON.parse(sessionStorage.getItem(key))?.draftId === id) sessionStorage.removeItem(key)
      } catch {}
    } catch {
      const error = "This saved letter is unavailable. Check your account and try again."
      if (opening) opening.querySelector("p").textContent = error
      else notice(error)
    } finally { lock(false) }
  }

  function manageAppearance(result) {
    const card = byId("sent-card")
    const visibility = form.elements.new_visibility
    const theme = form.elements.new_style
    const title = byId("signin").querySelector("h1")
    const heading = title.textContent
    const status = byId("copy-status")
    const draw = () => {
      const named = explainPrivacy("new_visibility")
      updateShareSample(sender.value, named, intent)
      const sample = byId("share-picker").querySelector(theme.value === "dark" ? ".sample-dark" : ".sample-light")
      card.replaceChildren(sample.cloneNode(true))
      card.toggleAttribute("data-personalized", named)
      card.setAttribute("aria-label", byId("share-caption").textContent)
    }
    function panel(edit) {
      title.textContent = edit ? "Edit appearance" : heading
      byId("appearance-panel").hidden = !edit
      card.hidden = !edit
      for (const id of ["link-actions","mail-again","sender-access"]) byId(id).hidden = edit
      status.textContent = ""
      theme.value = result.email_style || form.elements.email_style.value || "lime"
      visibility.value = (result.share_name ?? (form.elements.visibility.value === "personal")) ? "personal" : "private"
      byId("signature-note").textContent = "Your letter stays signed by " + sender.value.trim() + ". Your message is locked."
      byId("appearance-summary").textContent = (theme.value === "dark" ? "Dark" : "Light") +
        (visibility.value === "personal" ? " · Personal" : " · Private")
      if (edit) draw()
    }
    for (const input of [...theme, ...visibility]) input.onchange = draw
    root.querySelectorAll("[data-panel]").forEach(button => button.onclick = () => {
      if (busy) return
      panel(button.dataset.panel === "appearance")
      title.focus()
    })
    byId("save-appearance").onclick = async () => {
      if (busy) return
      lock(true)
      try {
        const response = await fetch("/write/drafts/" + draftId, {
          method:"POST", headers:{"content-type":"application/json","x-csrf-token":csrf},
          body:JSON.stringify({action:"appearance",revision:result.revision ?? revision,
            email_style:theme.value,share_name:visibility.value === "personal"})
        })
        if (!response.ok) {
          status.textContent = response.status === 409 ? "An email is queued or the invitation changed. Refresh and try again." : "Couldn’t save. Refresh and try again."
          return
        }
        receipt(await response.json())
        status.textContent = "Appearance saved."
      } catch { status.textContent = "Check your connection and refresh before retrying." }
      finally { lock(false) }
    }
    panel(false)
  }

  function receipt(result) {
    photos?.clear()
    photos?.show("sent",false)
    completed = true
    if (byId("sent-state")) {
      root.querySelector("footer").hidden = true
      root.querySelector("nav").hidden = true
      byId("sent-state").hidden = false
      byId("address-entry").hidden = !!result.email
      byId("delivered-to").textContent = result.email || ""
      byId("mail-again").classList.toggle("has-email", !!result.email)
      byId("expiry-note").hidden = !result.link
    }
    for (const id of ["delivery-next","review","back","journey","save-status","summary","saved-preview","destination"]) byId(id).hidden = true
    byId("destination").parentElement.hidden = true
    byId("receipt").hidden = false
    byId("signin").querySelector("h1").textContent = result.link ? "Your invitation is ready" : "This invitation has expired"
    const messages = {
      queued:"Your invitation is queued. Refresh this page to check delivery.",
      sent:"Your invitation was sent. Delivery hasn’t been confirmed yet.",
      delivered:"Email delivered",
      bounced:"The invitation bounced. Check the address before starting again.",
      failed:"We couldn’t confirm delivery. Check with the recipient before starting again.",
      complained:"Further invitations to this address are blocked.",
      suppressed:"We can’t deliver to this address."
    }
    byId("receipt-status").textContent = messages[result.status] || ""
    const status = byId("copy-status")
    const address = byId("mail-address")
    const review = byId("email-review")
    const confirm = byId("email-confirm")
    const cancel = byId("email-cancel")
    const note = byId("mail-note")
    byId("mail-again").hidden = !result.link
    address.value = result.email || ""
    review.textContent = result.email ? "Resend email" : "Add email delivery"
    review.disabled = ["queued","bounced","complained","suppressed"].includes(result.status)
    function resetMail() {
      address.readOnly = !!result.email
      review.hidden = false
      cancel.hidden = confirm.hidden = true
      note.textContent = result.email ? "" : "This shares the same conversation with one person."
    }
    resetMail()
    cancel.onclick = resetMail
    review.onclick = () => {
      if (!address.value.trim() || !address.reportValidity()) return address.focus()
      address.readOnly = true
      review.hidden = true
      cancel.hidden = confirm.hidden = false
      note.textContent = "Send this invitation to " + address.value.trim() + "?"
      confirm.focus()
    }
    confirm.onclick = async () => {
      if (busy || confirm.hidden) return
      lock(true)
      note.textContent = "Confirming…"
      try {
        const response = await fetch("/write/drafts/" + draftId, {
          method:"POST", headers:{"content-type":"application/json","x-csrf-token":csrf},
          body:JSON.stringify({action:"email", address:address.value.trim(), email_version:result.email_version})
        })
        if (response.ok) return receipt(await response.json())
        note.textContent = response.status === 429 ? "Please wait a minute. Resends are limited." :
          response.status === 422 ? "We can’t deliver to this address." : "Refresh to check delivery before trying again."
      } catch { note.textContent = "Refresh to check delivery before trying again." }
      finally { lock(false) }
    }
    if (result.return_link) {
      byId("return-link").href = result.return_link
      byId("sender-access").hidden = false
    }
    if (!result.link) return
    manageAppearance(result)
    byId("link-actions").hidden = false
    byId("private-url").textContent = result.link
    byId("copy-invite").onclick = async () => {
      try {
        await navigator.clipboard.writeText(result.link)
        status.textContent = "Link copied."
      } catch { byId("private-url").hidden = false; status.textContent = "Select the link above and copy it manually." }
    }
    byId("share-invite").hidden = !navigator.share
    byId("share-invite").onclick = async () => {
      try { await navigator.share({url: result.link}) }
      catch (error) { status.textContent = error.name === "AbortError" ? "Sharing cancelled." : "Copy the link to share it." }
    }
  }

  async function confirmDelivery() {
    if (!persisted || !canSend || busy || completed) return
    lock(true)
    const status = byId("save-status")
    const uploading = photos?.selected()
    if (uploading && !await photos.validSize()) {
      status.textContent = "Check your selected photos before sending."
      photos.failed(confirmDelivery)
      lock(false)
      return
    }
    let rejected
    status.textContent = uploading ? "Preparing and uploading photos…" : "Confirming…"
    try {
      const headers = {"x-csrf-token":csrf}
      if (!uploading) headers["content-type"] = "application/json"
      const response = await fetch("/write/drafts/" + draftId, {
        method:"POST", headers, body: uploading ? photos.request(revision) : JSON.stringify({revision})
      })
      if (response.ok) return receipt(await response.json())
      if (response.status === 415) rejected = (await response.json().catch(() => ({}))).photo
      const errors = {401:uploading ? "Sign in again and reselect your photos before sending." : "Sign in again before sending.",409:"This draft changed. Refresh and review it again.",422:"We can’t deliver to this address.",429:"Please wait a minute and try again."}
      if (errors[response.status]) return void (status.textContent = errors[response.status])
      throw new Error(String(response.status))
    } catch (error) {
      status.textContent = "Checking delivery…"
      try {
        const check = await fetch("/write/drafts/" + draftId, {cache:"no-store"})
        if (!check.ok) throw new Error()
        const draft = await check.json()
        if (draft.status) return receipt(draft)
        if (draft.revision !== revision) throw new Error()
        if (uploading && ["413","415","503"].includes(error.message)) {
          status.textContent = error.message === "415"
            ? (rejected ? "Check photo " + rejected + ". " : "Check your photos. ") + "Choose a still JPEG, PNG or WebP up to 25 megapixels, or take a screenshot."
            : "Photo upload failed. Try again or send without photos."
          byId("delivery-next").textContent = "Try again"
          photos.failed(confirmDelivery)
        } else status.textContent = "Delivery isn’t confirmed. Retry to check the same letter."
      } catch {
        status.textContent = "Couldn’t verify delivery. Refresh this page before trying again."
      }
    }
    finally { lock(false) }
  }

  if (enabled) {
    byId("delivery-next").onclick = confirmDelivery
    byId("save-letter").onclick = submitDraft

    window.addEventListener("account-signin", event => {
      if (!root.hidden && !completed && !save()) {
        event.preventDefault()
        notice("Allow tab storage to keep your draft while signing in.")
      }
    })
  }


  if (enabled && params.has("draft")) {
    restoreDraft(params.get("draft"))
    return
  }
  let saved
  try { saved = JSON.parse(sessionStorage.getItem(key)) } catch { storageError() }
  if (saved?.owner && saved.owner !== root.dataset.owner) {
    saved = null
    try { sessionStorage.removeItem(key) } catch { storageError() }
  }
  if (saved && saved.deadline > Date.now() && steps.includes(saved.step)) {
    for (const field of fields) {
      field.value = String(saved[field.id] ?? "").slice(0, field.maxLength)
      validate(field)
    }
    form.elements.visibility.value = saved.share_name ? "personal" : "private"
    form.elements.email_style.value = saved.email_style || "lime"
    byId("email-method").checked = saved.channel === "email"
    byId("link-method").checked = saved.channel !== "email"
    if (remember) remember.checked = saved.rememberSignature === true
    signatureEdited = saved.signatureEdited === true
    suggestSignature()
    draftId = saved.draftId
    if (root.dataset.owner && !saved.owner) {
      // Bind the restored guest draft before a subsequent account switch.
      saved.owner = root.dataset.owner
      try { sessionStorage.setItem(key, JSON.stringify(saved)) } catch { storageError() }
    }
    schedule(saved.deadline)
    show(enabled && params.has("cancel") ? "delivery" : saved.step, false)
    if (enabled && params.has("cancel")) save()
  } else if (saved) {
    clear("Your draft expired. You can start again.")
  } else {
    suggestSignature()
    show("name", false)
  }
  history.replaceState({step, trail}, "")
  if (enabled && (params.has("resume") || params.has("cancel"))) {
    history.replaceState({step,trail},"",base)
    if (params.has("resume") && signed && step === "signin") submitDraft()
  }
}
