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
  // Native controls cover the sticker on small previews. Keep playback in the heading.
  const playback = picker.querySelector("#story-playback")
  if (playback) {
    video.controls = false
    playback.hidden = false
    video.onplay = () => { playback.textContent = "Pause" }
    video.onpause = () => { playback.textContent = "Play" }
    playback.onclick = video.onclick = () => {
      if (video.paused) video.play().catch(() => { playback.textContent = "Play" })
      else video.pause()
    }
  }
  const share = picker.querySelector("#story-share")
  const status = picker.querySelector("#story-status")
  const save = picker.querySelector("#story-save")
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
    share.onclick = save.onclick = null
    if (playback) playback.disabled = true
  }

  async function select(card) {
    stop()
    const isReunion = card === reunion
    edit.hidden = !isReunion
    edit.disabled = true
    pending = new AbortController()
    const {signal} = pending
    for (const option of cards) option.setAttribute("aria-pressed", String(card === option))
    share.disabled = save.disabled = true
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
    if (playback) playback.disabled = false
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video.currentTime = 3.5
    } else {
      video.play().catch(() => {}) // The Play button remains available.
    }

    const payload = {files: [file]}
    share.hidden = !navigator.share || !navigator.canShare?.(payload)
    share.disabled = save.disabled = false
    const hint = share.hidden
      ? "Save the video to your photos, then choose it in Instagram Stories."
      : "Choose Instagram, then Stories if available. If it’s missing, save the video and import it in Instagram."
    status.textContent = hint
    async function unchanged() {
      try {
        const latest = await avatars()
        if (signal.aborted || !picker.open) return false
        if (["sender","recipient"].every(role => latest[role]?.photo === values[role]?.photo)) return true
        select(card)
      } catch {
        status.textContent = "Couldn’t confirm photo permissions. Please try again."
      }
      return false
    }
    // Keep the native call in the tap handler unless a portrait requires a fresh check.
    let confirmedUntil = 0
    async function exportVideo(native) {
      if (save.disabled || signal.aborted) return
      share.disabled = save.disabled = true
      const previous = status.textContent
      status.textContent = hint
      try {
        const confirmed = native && performance.now() < confirmedUntil
        confirmedUntil = 0
        if (isReunion && state.photos.some(Boolean) && !confirmed) {
          status.textContent = "Checking photo permissions…"
          if (!await unchanged()) return
          if (native && navigator.userActivation?.isActive === false) {
            // One fresh tap for this exact preview after a slow permission check.
            confirmedUntil = performance.now() + 3000
            status.textContent = "Photos confirmed. Tap Share video again."
            return
          }
          status.textContent = hint
        }
        if (native) {
          await navigator.share(payload)
        } else {
          const link = document.createElement("a")
          link.href = previewUrl
          link.download = file.name
          link.click()
          status.textContent = "Open the saved video in Instagram Stories. If it’s in Files, save it to Photos first."
        }
      } catch (error) {
        if (signal.aborted) return
        if (error.name === "AbortError") status.textContent = previous
        else {
          status.textContent = native ? "Couldn’t share. Try again or save the video." : "Couldn’t save the video. Try again."
        }
      } finally {
        if (!signal.aborted) share.disabled = save.disabled = false
      }
    }
    share.onclick = () => exportVideo(true)
    save.onclick = () => exportVideo(false)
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
