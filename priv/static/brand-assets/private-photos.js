// Blob URLs are short-lived browser handles. Never put a letter key in an image URL.
export function bindPhotos(view, credential) {
  let cleanup = () => {}
  let concealed = false
  function refresh() {
    cleanup()
    const expired = view.querySelector("#photos-expired time")
    if (expired) expired.textContent = new Date(expired.dateTime).toLocaleString(undefined, {dateStyle:"medium",timeStyle:"short"})
    const block = view.querySelector("#photo-viewer")?.closest("[data-photos]")
    if (!block) return
    const time = block.querySelector("time")
    const deadline = Date.parse(time.dateTime)
    time.textContent = new Date(deadline).toLocaleString(undefined, {dateStyle:"medium",timeStyle:"short"})
    const button = block.querySelector("button")
    const gallery = block.querySelector("[data-gallery]")
    const label = button.textContent
    const status = block.querySelector("[role=status]")
    const viewer = block.querySelector("dialog")
    const large = viewer.querySelector("img")
    const tiles = Array.from(gallery.querySelectorAll("button"))
    const prev = viewer.querySelector("#photo-prev")
    const next = viewer.querySelector("#photo-next")
    let index = 0
    function show(i) {
      if (Date.now() >= deadline) return expire()
      const tile = tiles[i]
      if (!tile || tile.disabled) return
      index = i
      large.src = tile.querySelector("img").src
      large.alt = "Attached photo " + (i + 1)
      viewer.querySelector("#photo-counter").textContent = "Photo " + (i + 1) + " of " + tiles.length
      viewer.querySelector("a").href = tile.dataset.report
      prev.disabled = i === 0
      next.disabled = i === tiles.length - 1
      if (!viewer.open) viewer.showModal()
    }
    tiles.forEach((tile,i) => { tile.onclick = () => show(i) })
    prev.hidden = next.hidden = tiles.length === 1
    prev.onclick = () => show(index - 1)
    next.onclick = () => show(index + 1)
    viewer.querySelector("#photo-close").onclick = () => viewer.close()
    viewer.onclose = () => { if (!viewer.open) large.removeAttribute("src") }
    viewer.onkeydown = event => {
      if (event.key === "ArrowLeft") show(index - 1)
      if (event.key === "ArrowRight") show(index + 1)
    }
    let request
    function hide() {
      request?.abort()
      viewer.close()
      large.removeAttribute("src")
      for (const tile of tiles) tile.disabled = true
      for (const img of gallery.querySelectorAll("img")) {
        URL.revokeObjectURL(img.src)
        img.removeAttribute("src")
      }
      gallery.hidden = true
      status.textContent = ""
      button.textContent = label
      button.setAttribute("aria-expanded","false")
    }
    function expire() {
      hide()
      block.removeAttribute("data-photos")
      block.textContent = "Photos expired · " + time.textContent
    }
    if (deadline <= Date.now()) return expire()
    const timer = setTimeout(expire,deadline-Date.now())
    cleanup = () => { clearTimeout(timer); hide() }
    button.onclick = () => {
      concealed = !gallery.hidden
      if (concealed) hide()
      else load()
    }
    if (!concealed) load()
    async function load() {
      if (Date.now() >= deadline) return expire()
      request = new AbortController()
      const {signal} = request
      const token = credential?.()
      gallery.hidden = false
      button.setAttribute("aria-expanded","true")
      button.textContent = "Hide photos"
      status.textContent = "Loading photos…"
      try {
        await Promise.all(tiles.map(async tile => {
          const image = tile.querySelector("img")
          const response = await fetch(image.dataset.source, {
            signal, cache:"no-store", referrerPolicy:"no-referrer",
            credentials:token ? "omit" : "same-origin",
            headers:token ? {Authorization:"Bearer "+token} : {}
          })
          if (!response.ok || response.headers.get("content-type") !== "image/jpeg") throw new Error()
          const blob = await response.blob()
          if (signal.aborted || !image.isConnected) return
          if (Date.now() >= deadline) return expire()
          image.src = URL.createObjectURL(blob)
          await image.decode()
        }))
        if (signal.aborted) return
        if (Date.now() >= deadline) return expire()
        for (const tile of tiles) tile.disabled = false
        status.textContent = ""
      } catch {
        if (signal.aborted) return
        hide()
        status.textContent = "Photos unavailable. You can still read the letter."
      }
    }
  }
  refresh()
  window.addEventListener("pagehide",()=>cleanup())
  window.addEventListener("pageshow",event=>{ if(event.persisted) refresh() })
  return refresh
}
