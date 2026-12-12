(() => {
  const host = document.getElementById("account")
  if (!host) return
  const from = host.dataset.from
  const writer = document.getElementById("composer")
  const thread = document.getElementById("create")
  const change = "apolojee.account-change"
  const pending = "apolojee.thread.pending"
  const intent = new URLSearchParams(location.search).get("intent") === "request" ? "request" : "offer"
  const clean = {home: "/", letters: "/", writer: "/write?intent=" + intent, thread: "/thread?intent=" + intent}[from]

  if (from === "home") {
    document.addEventListener("DOMContentLoaded", () => {
      document.getElementById("public-links")?.append(document.createElement("appearance-switch"))
    })
  }

  function clearDrafts() {
    try {
      for (const key of ["apolojee.guest.offer", "apolojee.guest.request", pending]) sessionStorage.removeItem(key)
    } catch {}
  }

  // Never carry private invitation fragments to the identity provider.
  if (from === "thread") {
    if (location.hash || location.pathname.includes("/card/")) return
    try {
      const draft = JSON.parse(sessionStorage.getItem(pending))
      sessionStorage.removeItem(pending)
      if (draft?.until > Date.now() && draft.fields.kind === intent) {
        for (const field of ["sender_name", "recipient_name", "kind", "message", "card_theme"]) {
          thread.elements[field].value = draft.fields[field]
        }
        thread.elements.share_name.checked = draft.fields.share_name === "yes"
        thread.dispatchEvent(new Event("input"))
      }
    } catch {}
  }

  function goBack() {
    document.body.hidden = true
    location.replace(clean)
  }
  window.addEventListener("storage", event => {
    if (event.key !== change || location.hash && thread) return
    if (event.newValue?.startsWith("out:")) clearDrafts()
    goBack()
  })
  window.addEventListener("pageshow", event => {
    if (event.persisted) location.reload()
  })
  window.addEventListener("pagehide", event => {
    host.replaceChildren()
    if (event.persisted) document.body.hidden = true
  })

  function error(message) {
    let notice = host.querySelector('[role="alert"]')
    if (!notice) {
      notice = document.createElement("div")
      notice.setAttribute("role", "alert")
      host.append(notice)
    }
    notice.textContent = message
  }

  function guest() {
    const link = document.createElement("a")
    link.id = "account-login"
    link.textContent = "Sign in"
    link.href = "/write/auth?intent=" + (writer ? intent + "&from=writer" : thread ? intent + "&from=thread" : from)
    link.onclick = event => {
      if (writer && !window.dispatchEvent(new Event("account-signin", {cancelable:true}))) event.preventDefault()
      if (thread) {
        event.preventDefault()
        if (location.hash || !thread.isConnected) return
        const fields = Object.fromEntries(new FormData(thread))
        try {
          sessionStorage.setItem(pending, JSON.stringify({fields, until: Date.now() + 1800000}))
          location.assign("/write/auth?intent=" + fields.kind + "&from=thread")
        } catch { error("Allow tab storage to keep your draft while signing in.") }
      }
    }
    host.replaceChildren(link)
  }

  function member(account, csrf) {
    host.innerHTML = '<button type="button" id="account-toggle" aria-label="Account" aria-controls="account-panel" aria-expanded="false"><span></span><strong></strong></button>' +
      '<div id="account-panel" hidden><div><strong></strong><small></small></div><a href="/write?view=letters">My letters</a><button type="button" id="logout">Sign out</button></div>'
    const toggle = host.querySelector("#account-toggle")
    const panel = host.querySelector("#account-panel")
    const logout = host.querySelector("#logout")
    const name = account.name || account.email.split("@")[0]
    const parts = name.trim().split(/\s+/)
    toggle.firstChild.textContent = parts.slice(0,2).map(p => Array.from(p)[0]).join("").toUpperCase()
    toggle.lastChild.textContent = parts[0]
    panel.querySelector("strong").textContent = name
    panel.querySelector("small").textContent = account.email
    function open(value) {
      panel.hidden = !value
      toggle.setAttribute("aria-expanded", String(value))
    }
    toggle.onclick = () => {
      document.querySelector('#public-toggle[aria-expanded="true"]')?.click()
      open(panel.hidden)
    }
    for (const event of ["click", "focusin"]) {
      document.addEventListener(event, e => { if (!host.contains(e.target)) open(false) })
    }
    host.onkeydown = e => {
      if (e.key === "Escape") { open(false); toggle.focus() }
    }
    logout.onclick = async () => {
      host.querySelector('[role="alert"]')?.remove()
      logout.disabled = true
      try {
        const response = await fetch("/write/session", {method:"DELETE", headers:{"x-csrf-token":csrf}})
        if (!response.ok) throw new Error()
        clearDrafts()
        try { localStorage.setItem(change, "out:" + crypto.randomUUID()) } catch {}
        goBack()
      } catch {
        error("Sign-out failed. Try again.")
        logout.disabled = false
      }
    }
  }

  async function refresh() {
    try {
      const response = await fetch("/write/session", {cache:"no-store"})
      if (response.status === 404) return
      if (!response.ok) throw new Error()
      const {account, csrf} = await response.json()
      if (writer && (writer.dataset.owner || "") !== String(account?.id ?? "")) return goBack()
      if (account) member(account, csrf)
      else if (from === "letters") goBack()
      else guest()
    } catch {
      const retry = document.createElement("button")
      retry.textContent = "Retry account"
      retry.onclick = refresh
      host.replaceChildren(retry)
    }
  }
  refresh()
})()
