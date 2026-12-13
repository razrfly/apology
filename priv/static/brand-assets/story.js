import {editAvatar, reunionState} from "./avatar-editor.js"
import {reunionThumbnail} from "./reunion.js"

// Both readers replace the exchange after a reply. Bind only the current dialog.
export function bindStory(view, request) {
  view.addEventListener("click", event => {
    if (event.target.closest("#story-open")) openStory(request)
  })
}

function openStory(request) {
  async function avatars(change = {operation:"read"}) {
    const response = await request(change)
    if (!response.ok) throw Error("Portraits unavailable")
    return response.json()
  }
  const picker = document.getElementById("story-picker")
  const cards = picker.querySelectorAll("[data-card]")
  const video = picker.querySelector("#story-video")
  const share = picker.querySelector("#story-share")
  const status = picker.querySelector("#story-status")
  const fallback = "This downloads the video. Save it to Photos, then open it in Instagram."
  const names = picker.querySelector("#story-names").textContent.trim()
  const defaults = Number(picker.dataset.avatarPair ?? 0)
  const edit = picker.querySelector("#avatar-edit")
  const reunion = picker.querySelector("#story-reunion")
  let state, values
  async function thumbnail() {
    const current = state
    const image = reunion.querySelector("img")
    const canvas = await reunionThumbnail(image, current?.pair ?? defaults, current?.photos)
    if (state !== current || !picker.open) return
    canvas.setAttribute("aria-hidden", "true")
    reunion.querySelector("canvas")?.remove()
    image.hidden = true
    image.after(canvas)
  }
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
    const isReunion = card === reunion
    edit.hidden = !isReunion
    edit.disabled = true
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
      if (isReunion) {
        const latest = await avatars()
        signal.throwIfAborted()
        const next = await reunionState(latest, defaults)
        signal.throwIfAborted()
        values = latest
        state = next
        edit.disabled = false
        thumbnail().catch(() => {})
      }
      file = await renderStory(card.dataset.card, names, signal, state?.pair ?? defaults, state?.photos)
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
    async function unchanged() {
      if (!isReunion || !state.photos.some(Boolean)) return true
      try {
        const latest = await avatars()
        if (signal.aborted) return false
        if (["sender","recipient"].every(role => latest[role]?.photo === values[role]?.photo)) return true
        select(card)
      } catch {
        status.textContent = "Couldn’t confirm photo permissions. Please try again."
      }
      return false
    }
    function offerDownload(message) {
      status.textContent = message
      share.onclick = async () => {
        if (!await unchanged()) return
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
        if (await unchanged()) await navigator.share(payload)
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
  edit.onclick = () => {
    video.pause()
    editAvatar({
      role:picker.dataset.avatarRole, defaults, ...state, save:avatars,
      resume:() => { if (picker.open) select(reunion) }
    })
  }
  // Refresh after the other participant makes a change in a separate window.
  async function refreshPair() {
    if (!picker.open || !state || share.disabled || edit.hidden || document.querySelector("#avatar-editor[open]")) return
    const previous = values
    try {
      const current = await avatars()
      if (picker.open && !edit.hidden && !share.disabled && previous === values &&
          JSON.stringify(current) !== JSON.stringify(previous)) select(reunion)
    } catch { /* Sharing a photo still requires a successful recheck. */ }
  }
  window.addEventListener("focus", refreshPair)
  picker.querySelector("#story-close").onclick = () => picker.close()
  picker.onclose = () => {
    if (picker.open) return
    stop()
    window.removeEventListener("focus", refreshPair)
    state = values = null
    reunion.querySelector("canvas")?.remove()
    reunion.querySelector("img").hidden = false
  }
  picker.showModal()
  thumbnail().catch(() => {})
  select(cards[0])
}
