// Only the recipient invitation belongs in the share sheet. Never use location.href.
export function bindInviteShare(button, url, status) {
  const payload = {url}
  button.hidden = true
  if (!url || !navigator.share || (navigator.canShare && !navigator.canShare(payload))) return
  button.hidden = false
  button.onclick = async () => {
    if (button.disabled) return
    button.disabled = true
    status.textContent = ""
    try {
      await navigator.share(payload)
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = "Couldn’t share. Try again or copy the private link."
    } finally {
      button.disabled = false
    }
  }
}
