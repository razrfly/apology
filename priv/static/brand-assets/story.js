// Both readers replace the exchange after a reply. Bind only the current dialog.
document.addEventListener("click", event => {
  if (!event.target.closest("#story-open")) return
  const picker = document.getElementById("story-picker")
  const cards = picker.querySelectorAll("[data-card]")
  const video = picker.querySelector("#story-video")
  const share = picker.querySelector("#story-share")
  const status = picker.querySelector("#story-status")
  const fallback = "This downloads the video. Save it to Photos, then open it in Instagram."
  const names = picker.querySelector("#story-names").textContent.trim()
  let pending
  let previewUrl

  function stop() {
    pending?.abort()
    video.pause()
    video.removeAttribute("src")
    video.load()
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    previewUrl = null
    share.onclick = null
  }

  async function select(card) {
    stop()
    pending = new AbortController()
    const {signal} = pending
    for (const option of cards) option.setAttribute("aria-pressed", String(card === option))
    share.disabled = true
    status.textContent = "Adding your first names…"
    video.setAttribute("aria-label", card.dataset.caption + " " + names)
    video.poster = card.querySelector("img").src
    video.muted = true

    let file
    try {
      const {renderStory} = await import("./story-render.js")
      signal.throwIfAborted()
      file = await renderStory(card.dataset.card, names, signal)
    } catch {
      if (!signal.aborted) status.textContent = "Couldn’t create this video. Try another style or a browser with H.264 encoding."
      return
    }
    if (signal.aborted) return
    previewUrl = URL.createObjectURL(file)
    video.removeAttribute("poster")
    video.src = previewUrl
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video.currentTime = 3.5
    } else {
      video.play().catch(() => {}) // Native controls remain available.
    }

    share.disabled = false
    const payload = {files: [file]}
    function offerDownload(message) {
      status.textContent = message
      share.onclick = () => {
        const link = document.createElement("a")
        link.href = previewUrl
        link.download = file.name
        link.click()
      }
    }
    if (!navigator.share || !navigator.canShare?.(payload)) return offerDownload(fallback)
    status.textContent = "Choose Instagram in the share sheet, then Story or Reel if available."
    share.onclick = async () => {
      share.disabled = true
      try {
        await navigator.share(payload)
      } catch (error) {
        if (!signal.aborted && error.name !== "AbortError") {
          offerDownload("Sharing failed. Tap again to download the video for Instagram.")
        }
      } finally {
        if (!signal.aborted) share.disabled = false
      }
    }
  }

  for (const card of cards) {
    card.querySelector("img").src = "/brand-assets/stories/" + card.dataset.card + ".png"
    card.onclick = () => select(card)
  }
  picker.querySelector("#story-close").onclick = () => picker.close()
  picker.onclose = () => { if (!picker.open) stop() }
  picker.showModal()
  select(cards[0])
})
