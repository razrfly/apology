import {portraits} from "./reunion.js"

export async function reunionState(values, defaults) {
  const pair = (values.sender?.preset ?? defaults % 4) + 4 * (values.recipient?.preset ?? Math.floor(defaults / 4))
  const photos = await Promise.all(["sender", "recipient"].map(role => {
    const encoded = values[role]?.photo
    if (!encoded) return null
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
    return createImageBitmap(new Blob([bytes], {type:"image/jpeg"}))
  }))
  return {pair, photos}
}

export async function editAvatar({role, pair, photos, defaults, save, resume}) {
  const dialog = document.getElementById("avatar-editor")
  const el = id => dialog.querySelector("#avatar-" + id)
  const preview = el("preview")
  const ctx = preview.getContext("2d")
  const inputs = dialog.querySelectorAll("[data-preset]")
  const row = role === "sender" ? 0 : 1
  const column = value => row === 0 ? value % 4 : Math.floor(value / 4)
  const sheet = await portraits()
  const file = el("file")
  const zoom = el("zoom")
  const approve = el("approve")
  const apply = el("apply")
  let draft, source, drag, saving = false
  let x = 0, y = 0, size = 0, version = 0

  function paint() {
    size = Math.min(source.width, source.height) / Number(zoom.value)
    x = Math.max(size/2, Math.min(source.width-size/2, x))
    y = Math.max(size/2, Math.min(source.height-size/2, y))
    ctx.fillStyle = "#fff"
    ctx.fillRect(0,0,480,480)
    ctx.save()
    ctx.beginPath()
    ctx.arc(240,240,240,0,2*Math.PI)
    ctx.clip()
    ctx.drawImage(source, x-size/2,y-size/2,size,size,0,0,480,480)
    ctx.restore()
  }

  function show(choice) {
    version++
    draft = choice
    const editing = choice.operation === "photo"
    el("permission").hidden = el("crop").hidden = !editing
    el("error").textContent = ""
    approve.checked = false
    apply.disabled = editing || choice.operation === "unchanged"
    apply.textContent = editing ? "Save photo" : choice.operation === "reset" ? "Restore DiceBear avatar" : "Save avatar"
    preview.tabIndex = editing ? 0 : -1
    el("upload").textContent = editing || photos[row] ? "Choose another photo" : "Upload a photo"
    if (!editing) {
      source?.close()
      source = null
    }
    const selected = choice.operation === "reset" ? column(defaults) : choice.preset
    for (const button of inputs) button.setAttribute("aria-pressed", String(Number(button.dataset.preset) === selected))
    if (editing) paint()
    else if (selected !== undefined && sheet) ctx.drawImage(sheet,selected*480,row*480,480,480,0,0,480,480)
    else if (photos[row]) ctx.drawImage(photos[row],0,0)
    else ctx.clearRect(0,0,480,480)
  }

  for (const button of inputs) {
    const preset = Number(button.dataset.preset)
    button.disabled = !sheet
    if (sheet) button.querySelector("canvas").getContext("2d").drawImage(sheet,preset*480,row*480,480,480,0,0,96,96)
    button.onclick = () => show({operation:"preset", preset})
  }
  el("reset").onclick = () => show({operation:"reset"})
  el("upload").onclick = () => file.click()
  file.onchange = async () => {
    const image = file.files[0]
    file.value = ""
    if (!image) return
    const request = ++version
    apply.disabled = true
    try {
      if (!["image/jpeg","image/png","image/webp"].includes(image.type) || image.size > 10_000_000) throw Error()
      const bitmap = await createImageBitmap(image)
      if (request !== version || bitmap.width*bitmap.height > 25_000_000) {
        bitmap.close()
        if (request !== version) return
        throw Error()
      }
      source?.close()
      source = bitmap
      zoom.value = 1
      x = source.width/2
      y = source.height/2
      show({operation:"photo"})
    } catch {
      if (request === version) {
        el("error").textContent = "Choose a JPEG, PNG or WebP up to 10 MB and 25 megapixels."
        apply.disabled = draft.operation === "unchanged" || (!!source && !approve.checked)
      }
    }
  }
  zoom.oninput = () => paint()
  preview.onpointerdown = event => {
    if (!source) return
    preview.setPointerCapture(event.pointerId)
    drag = {x:event.clientX, y:event.clientY}
  }
  preview.onlostpointercapture = () => { drag = null }
  preview.onpointermove = event => {
    if (!drag || !source) return
    x -= (event.clientX-drag.x)*size/preview.clientWidth
    y -= (event.clientY-drag.y)*size/preview.clientHeight
    drag = {x:event.clientX, y:event.clientY}
    paint()
  }
  preview.onkeydown = event => {
    const delta = {ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[event.key]
    if (!source || !delta) return
    event.preventDefault()
    x += delta[0]*size/30
    y += delta[1]*size/30
    paint()
  }
  approve.onchange = () => { apply.disabled = !approve.checked }
  el("cancel").onclick = () => dialog.close()
  dialog.oncancel = event => { if (saving) event.preventDefault() }
  dialog.onclose = () => {
    version++
    source?.close()
    ctx.clearRect(0,0,480,480)
    file.value = ""
    resume()
  }
  apply.onclick = async () => {
    if (saving || draft.operation === "unchanged" || (source && !approve.checked)) return
    saving = true
    dialog.inert = true
    try {
      const change = source ? {operation:"photo", approved:true, portrait:preview.toDataURL("image/jpeg",.88).split(",")[1]} : draft
      await save(change)
      dialog.close()
    } catch {
      el("error").textContent = "Couldn’t save your avatar. Please try again."
    } finally {
      saving = false
      dialog.inert = false
    }
  }
  show({operation:"unchanged", preset:photos[row] ? undefined : column(pair)})
  dialog.showModal()
}
