// Handle both cached failures before deferred scripts and LiveView replacements.
function checkArtwork(image) {
  if (image.matches?.(".poster img") && image.complete) image.hidden = !image.naturalWidth
}
document.addEventListener("error", event => checkArtwork(event.target), true)
document.addEventListener("load", event => checkArtwork(event.target), true)
document.querySelectorAll(".poster img").forEach(checkArtwork)

document.addEventListener("click", async event => {
  if (event.target.id !== "share") return
  const link = location.origin + location.pathname
  try {
    await navigator.clipboard.writeText(link)
    event.target.textContent = "Campaign link copied"
  } catch {
    const field = document.getElementById("fallback")
    field.value = link
    field.hidden = false
    field.select()
  }
})

// A restored page must check the current session and campaign visibility again.
window.addEventListener("pagehide", event => {
  if (event.persisted) document.body.hidden = true
})
window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload()
})
window.addEventListener("storage", event => {
  if (event.key === "apolojee.account-change" || event.key === "apolojee.demo-logout") {
    document.body.hidden = true
    location.reload()
  }
})


// Notify other demo tabs only after the server has invalidated the session.
if (document.querySelector("[data-demo-logout]")) {
  try { localStorage.setItem("apolojee.demo-logout", crypto.randomUUID()) } catch {}
}
