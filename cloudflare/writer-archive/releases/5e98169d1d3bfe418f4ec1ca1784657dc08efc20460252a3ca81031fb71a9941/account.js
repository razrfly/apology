(() => {
  const host = document.getElementById("account")
  if (!host) return
  const from = host.dataset.from
  const reader = from === "reader"
  const writer = document.getElementById("composer")
  const change = "apolojee.account-change"
  const pending = "apolojee.thread.pending"
  const intent = new URLSearchParams(location.search).get("intent") === "request" ? "request" : "offer"
  const clean = {home: "/", letters: "/", writer: "/write?intent=" + intent}[from]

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

  function goBack() {
    if (reader) return refresh()
    document.body.hidden = true
    location.replace(clean)
  }
  window.addEventListener("storage", event => {
    if (event.key !== change) return
    if (event.newValue?.startsWith("out:")) {
      clearDrafts()
      if (writer || from === "letters") return goBack()
    }
    refresh()
  })
  window.addEventListener("focus", refresh)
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
    link.href = "/write/auth?intent=" + (writer ? intent + "&from=writer" : from)
    if (reader) {
      link.href = "/write/auth?intent=letters&from=save"
      link.target = "_blank"
      link.rel = "noopener noreferrer"
    }
    link.onclick = event => {
      if (writer && !window.dispatchEvent(new Event("account-signin", {cancelable:true}))) event.preventDefault()
    }
    host.replaceChildren(link)
  }

  function member(account) {
    listeners = new AbortController()
    const {signal} = listeners
    host.innerHTML = '<button type="button" id="account-toggle" aria-label="Account" aria-controls="account-panel" aria-expanded="false"><span></span><strong></strong></button>' +
      '<div id="account-panel" hidden><div><strong></strong><small></small></div><a href="/write?view=letters">My letters</a><button type="button" id="logout">Sign out</button></div>'
    const toggle = host.querySelector("#account-toggle")
    const panel = host.querySelector("#account-panel")
    const logout = host.querySelector("#logout")
    if (reader) {
      const letters = panel.querySelector("a")
      letters.target = "_blank"
      letters.rel = "noopener noreferrer"
    }
    const name = account.name?.trim() || "Account"
    const parts = name.trim().split(/\s+/)
    toggle.firstChild.textContent = parts.slice(0,2).map(p => Array.from(p)[0]).join("").toUpperCase()
    toggle.lastChild.textContent = parts[0]
    toggle.setAttribute("aria-label", "Account · " + name)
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
      document.addEventListener(event, e => { if (!host.contains(e.target)) open(false) }, {signal})
    }
    host.addEventListener("keydown", e => {
      if (e.key === "Escape") { open(false); toggle.focus() }
    }, {signal})
    logout.onclick = async () => {
      host.querySelector('[role="alert"]')?.remove()
      logout.disabled = true
      try {
        const response = await fetch("/write/session", {method:"DELETE", headers:{"x-csrf-token":csrfToken}})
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

  let listeners
  let request = 0
  let csrfToken
  let displayed
  if (!host.firstElementChild) {
    host.textContent = "…"
    host.setAttribute("aria-busy", "true")
  }

  async function refresh() {
    const current = ++request
    try {
      const response = await fetch("/write/session", {cache:"no-store", referrerPolicy:"no-referrer"})
      if (current !== request) return
      if (response.status === 404) {
        listeners?.abort()
        displayed = undefined
        host.replaceChildren()
        return
      }
      if (!response.ok) throw new Error()
      const {account, csrf} = await response.json()
      if (current !== request) return
      if (from === "letters" && document.body.dataset.owner !== String(account?.id)) return goBack()
      if (writer && (writer.dataset.owner || "") !== String(account?.id ?? "")) return goBack()
      csrfToken = csrf
      const identity = JSON.stringify(account)
      if (identity === displayed) return
      listeners?.abort()
      displayed = identity
      if (reader) window.dispatchEvent(new Event("reader-account-change"))
      if (account) member(account)
      else if (from === "letters") goBack()
      else guest()
    } catch {
      if (current !== request) return
      displayed = undefined
      listeners?.abort()
      const retry = document.createElement("button")
      retry.textContent = "Retry account"
      retry.onclick = refresh
      host.replaceChildren(retry)
    } finally {
      if (current === request) host.removeAttribute("aria-busy")
    }
  }
  refresh()
})()
