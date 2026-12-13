// Only the dedicated authentication page loads Clerk. The draft stays in tab storage.
const page = document.getElementById("writer-auth")
if (page) {
  const {issuer, key, intent} = page.dataset
  const status = document.getElementById("auth-status")
  const retry = document.getElementById("auth-retry")
  const target = "/write?intent=" + intent
  const saving = intent === "letters" && new URLSearchParams(location.search).get("from") === "save"
  const callback = location.origin + "/write/auth?intent=" + intent +
    (saving ? "&from=save" : "") +
    (page.dataset.destination?.startsWith("/write?intent=") ? "&from=writer" : "") +
    (intent === "letters" ? page.dataset.destination.slice("/write?view=letters".length) : "")

  function load(path, publishableKey) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script")
      script.src = issuer + "/npm/@clerk/" + path
      script.crossOrigin = "anonymous"
      if (publishableKey) script.dataset.clerkPublishableKey = publishableKey
      script.onload = resolve
      script.onerror = reject
      document.head.append(script)
    })
  }

  async function authenticate() {
    await Promise.all([
      load("ui@1/dist/ui.browser.js"),
      load("clerk-js@6/dist/clerk.browser.js", key),
    ])
    const clerk = window.Clerk
    await clerk.load({ui: {ClerkUI: window.__internal_ClerkUICtor}})
    if (!clerk.session) {
      status.hidden = true
      clerk.mountSignIn(document.getElementById("clerk-signin"), {
        routing: "hash", withSignUp: true, forceRedirectUrl: callback,
        signUpForceRedirectUrl: callback,
      })
      return
    }
    status.textContent = "Verifying your account…"
    const token = await clerk.session.getToken()
    const response = await fetch("/write/session", {method:"POST", headers:{
      "x-csrf-token": document.querySelector("meta[name=csrf-token]").content,
      authorization: "Bearer " + token,
    }})
    if (!response.ok) throw new Error()
    try { localStorage.setItem("apolojee.account-change", crypto.randomUUID()) } catch {}
    if (saving) {
      // The private address stays in the original tab, away from the auth provider.
      status.hidden = false
      status.textContent = "Signed in. Return to the letter tab to confirm your save."
      window.close()
      return
    }
    location.replace(page.dataset.destination || target + "&resume=1")
  }

  retry.onclick = () => location.replace(callback)
  authenticate().catch(() => {
    status.hidden = false
    status.textContent = "We couldn’t verify your account. Try again or go back."
    retry.hidden = false
  })
}
