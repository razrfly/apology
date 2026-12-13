// Blob URLs are short-lived browser handles. Never put a letter key in an image URL.
export function bindPhotos(view, credential) {
  let cleanup = () => {}
  function refresh() {
    cleanup()
    const block = view.querySelector("[data-photos]")
    if (!block) return
    const time = block.querySelector("time")
    const deadline = Date.parse(time.dateTime)
    time.textContent = new Date(deadline).toLocaleString(undefined, {dateStyle:"medium",timeStyle:"short"})
    const button = block.querySelector("button")
    const gallery = block.querySelector("[data-gallery]")
    const label = button.textContent
    const status = block.querySelector("[role=status]")
    let request
    function hide() {
      request?.abort()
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
      block.textContent = "Photos expired · " + time.textContent
    }
    if (deadline <= Date.now()) return expire()
    const timer = setTimeout(expire,deadline-Date.now())
    cleanup = () => { clearTimeout(timer); hide() }
    button.onclick = async () => {
      if (!gallery.hidden) return hide()
      if (Date.now() >= deadline) return expire()
      request = new AbortController()
      const {signal} = request
      const token = credential?.()
      gallery.hidden = false
      button.setAttribute("aria-expanded","true")
      button.textContent = "Hide photos"
      status.textContent = "Loading photos…"
      try {
        for (const image of gallery.querySelectorAll("img")) {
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
        }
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
