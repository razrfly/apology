// The files and object URLs belong to this page only, never to draft storage.
export function photoPicker(root) {
  if (!root) return null
  const picker = root.querySelector("input")
  const add = root.querySelector("#add-photos")
  const replace = root.querySelector("#photo-list")
  const error = root.querySelector("#photo-error")
  const without = root.querySelector("#without-photos")
  let items = []
  let replacing = null

  function oversized() {
    return Array.from(replace.querySelectorAll("img")).findIndex(image =>
      image.naturalWidth * image.naturalHeight > 25000000)
  }

  function checkSize() {
    const index = oversized()
    if (index >= 0) error.textContent = "Photo " + (index + 1) + " exceeds 25 megapixels. Replace it with a smaller image or a screenshot."
    return index < 0
  }

  function remove(index) {
    error.textContent = ""
    URL.revokeObjectURL(items[index].url)
    items.splice(index, 1)
    render()
  }

  function button(label, action) {
    const control = document.createElement("button")
    control.type = "button"
    control.textContent = label
    control.onclick = action
    return control
  }

  function render() {
    replace.replaceChildren()
    add.disabled = items.length >= 3
    root.querySelector("#photo-count").textContent = items.length + " of 3"
    root.querySelector("#photo-privacy").hidden = !items.length
    without.hidden = true
    items.forEach(({url}, i) => {
      const tile = document.createElement("div")
      const image = new Image()
      image.onload = checkSize
      image.src = url
      image.alt = "Photo " + (i+1)
      const change = button("Replace", () => { replacing = i; picker.click() })
      const drop = button("Remove", () => { remove(i); add.focus() })
      for (const control of [change,drop]) control.setAttribute("aria-label", control.textContent + " photo " + (i+1))
      tile.append(image,change,drop)
      replace.append(tile)
    })
  }
  add.onclick = () => { replacing = null; picker.click() }
  picker.oninput = event => event.stopPropagation()
  picker.onchange = () => {
    error.textContent = ""
    for (const file of picker.files) {
      if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
        error.textContent = "Choose a JPEG, PNG or WebP, or take a screenshot."
      } else if (file.size > 10000000 || !file.size) {
        error.textContent = "Choose a photo up to 10 MB."
      } else if (replacing !== null) {
        URL.revokeObjectURL(items[replacing].url)
        items[replacing] = {file,url:URL.createObjectURL(file)}
        break
      } else if (items.length < 3) {
        items.push({file,url:URL.createObjectURL(file)})
      } else {
        error.textContent = "You can attach up to three photos."
      }
    }
    picker.value = ""
    render()
  }

  function clear() {
    for (const item of items) URL.revokeObjectURL(item.url)
    items = []
    error.textContent = ""
    render()
  }
  window.addEventListener("pagehide",clear)
  return {
    clear,
    show(step, saved) {
      const slot = document.getElementById("photos-" + step)
      root.hidden = !slot || (step === "signin" && !saved)
      if (slot) slot.append(root)
    },
    selected: () => items.length > 0,
    async validSize() {
      // Let the server decide format support if the browser cannot preview a file.
      await Promise.allSettled(Array.from(replace.querySelectorAll("img"), image => image.decode()))
      return checkSize()
    },
    request(revision) {
      const body = new FormData()
      body.append("revision", String(revision))
      for (const {file} of items) body.append("photos[]", file, "photo")
      return body
    },
    failed(send) {
      without.hidden = false
      without.onclick = () => { clear(); send() }
    }
  }
}
