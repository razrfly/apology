const assert = require("node:assert/strict")
const {readFileSync} = require("node:fs")
const {createHash} = require("node:crypto")

// Keep the OS share sheet and external apps outside the isolated lab.
function simulateSharing(interactive) {
  const createURL = URL.createObjectURL.bind(URL)
  URL.createObjectURL = blob => {
    const url = createURL(blob)
    if (blob.type === "video/mp4") window.storyPreview = {url, blob}
    return url
  }
  Object.defineProperties(navigator, {
    canShare: {value: data => data.url ? !window.noLinkShare : !window.noFileShare && data.files?.[0]?.type === "video/mp4"},
    share: {value: async data => {
      if (window.shareError) throw new DOMException("Simulated", window.shareError)
      if (data.url) {
        const invite = document.querySelector("#invite")?.value || document.querySelector("#private-url")?.textContent || document.querySelector("#share-invite")?.dataset.invitation
        window.inviteOnly = Object.keys(data).length === 1 && data.url === invite &&
          new URL(data.url).pathname.startsWith("/letter/") && !new URL(data.url).hash
        if (interactive) alert("Screen Lab received the invitation. Nothing was sent.")
        return
      }
      const [file] = data.files
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer())
      window.storyShare = {keys:Object.keys(data), count:data.files.length, name:file.name,
        hash:Array.from(new Uint8Array(digest))}
      if (interactive) alert("Screen Lab received " + file.name + ". Nothing was sent.")
    }}
  })
}

async function verifyStories(page) {
  page.setDefaultTimeout(20000)
  await page.setViewportSize({width:390,height:844})
  await page.click("#story-open")
  const picker = page.locator("#story-picker")
  assert(await page.isVisible("#story-video"))
  assert.equal(await page.innerText("#story-share"), "Share video")
  await verifyVideos(page, picker)
  await verifyDownload(page, "fresh-start.mp4")
  const status = page.locator("#story-status")
  const before = await status.innerText()
  await page.evaluate(() => { window.shareError = "AbortError" })
  await page.tap("#story-share")
  assert.equal(await status.innerText(), before)
  await page.evaluate(() => { window.shareError = "NotAllowedError" })
  await page.tap("#story-share")
  assert.match(await status.innerText(), /Try again/)
  await page.evaluate(() => { window.shareError = null; window.storyShare = null })
  await page.tap("#story-share")
  await page.waitForFunction(() => window.storyShare)
  await verifyDownload(page, "fresh-start.mp4")
  await page.keyboard.press("Escape")
  assert(await picker.isHidden())
  await page.evaluate(() => { window.noFileShare = true })
  await page.emulateMedia({reducedMotion:"reduce"})
  await page.click("#story-open")
  await page.waitForSelector("#story-save:enabled")
  assert(await page.isHidden("#story-share"))
  assert(await page.locator("#story-video").evaluate(v => v.paused))
  await page.tap("#story-playback")
  await page.waitForFunction(() => !document.querySelector("#story-video").paused)
  await page.tap("#story-playback")
  assert(await page.locator("#story-video").evaluate(v => v.paused && !v.controls))
  assert.match(await status.innerText(), /Save the video/)
  await verifyDownload(page, "halfway.mp4")
  await page.click("#story-close")
  assert(await picker.isHidden())
}

async function previewHash(page) {
  return page.locator("#story-video").evaluate(async video => {
    if (window.storyPreview.url !== video.src) throw Error("Unexpected preview")
    const bytes = await window.storyPreview.blob.arrayBuffer()
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))
  })
}

async function verifyDownload(page, file) {
  const download = page.waitForEvent("download")
  await page.tap("#story-save")
  const saved = await download
  assert.equal(saved.suggestedFilename(), "apolojee-" + file)
  assert.deepEqual([...createHash("sha256").update(readFileSync(await saved.path())).digest()], await previewHash(page))
}

async function verifyVideos(page, picker) {
  assert.equal(await picker.locator("#story-names").innerText(), "Cindy & Jeff")
  for (const id of ["halfway","reunion","starlight","fresh-start"]) {
    await page.click("#story-" + id)
    await page.waitForSelector("#story-share:enabled")
    assert.equal(await picker.locator("[data-card][aria-pressed=true]").getAttribute("id"), "story-" + id)
    const file = id + ".mp4"

    await page.waitForFunction(() => document.querySelector("#story-video").currentTime > .1)
    assert.deepEqual(await page.locator("#story-video").evaluate(v =>
      [v.videoWidth,v.videoHeight,v.duration,v.loop,v.muted,v.paused,new URL(v.src).protocol]),
      [1080,1920,6,true,true,false,"blob:"])
    assert(await picker.evaluate(el => el.scrollWidth <= el.clientWidth))
    if (id === "reunion") {
      assert(await page.isVisible("#story-reunion canvas"))
      assert(await page.locator("#story-video").evaluate(video => {
        const canvas = document.createElement("canvas")
        canvas.height = 384
        const ctx = canvas.getContext("2d")
        ctx.drawImage(video, 0, 0, 216, 384)
        function face(x, warm) {
          const pixels = ctx.getImageData(x, 120, 56, 48).data
          let ink = 0, color = 0
          for (let i=0; i<pixels.length; i+=4) {
            if (pixels[i]+pixels[i+1]+pixels[i+2] < 150) ink++
            if ((pixels[i]-pixels[i+2]) * (warm ? 1 : -1) > 60) color++
          }
          return ink > 15 && color > 1000
        }
        return face(38, true) && face(122, false)
      }))
    }
    const expected = await previewHash(page)
    const template = readFileSync("priv/static/brand-assets/stories/" + file)
    assert.notDeepEqual(expected, [...createHash("sha256").update(template).digest()])
    assert(await page.locator("#story-video").evaluate(video => {
      // Check the signature and sticker lettering separately in the exported video.
      const canvas = document.createElement("canvas")
      canvas.width = 1080
      canvas.height = 120
      const ctx = canvas.getContext("2d")
      function edgesIn(y, height) {
        ctx.drawImage(video, 0, -y)
        const pixels = ctx.getImageData(0,0,1080,height).data
        let edges = 0
        for (let i=4; i<pixels.length; i+=4) {
          if (Math.abs(pixels[i]-pixels[i-4]) > 75) edges++
        }
        return edges
      }
      return edgesIn(1420, 100) > 350 && edgesIn(1560, 84) > 500
    }))
    const name = "apolojee-" + file
    await page.evaluate(() => { window.storyShare = null })
    await page.tap("#story-share")
    await page.waitForFunction(() => window.storyShare)
    assert.deepEqual(await page.evaluate(() => window.storyShare), {
      keys:["files"], count:1, name, hash:expected
    })
  }
}

async function verifyAvatars(guest, sender) {
  async function edit(page, role) {
    await page.click("#story-open")
    await page.click("#story-reunion")
    await page.click("#avatar-edit:enabled")
    await page.waitForSelector("#avatar-editor[open]")
    assert.equal(await page.getAttribute("#story-picker","data-avatar-role"), role)
  }
  async function save(page) {
    const saved = page.waitForResponse(r => r.request().method() === "POST" &&
      r.request().postDataJSON()?.operation === "photo")
    await page.click("#avatar-apply")
    const response = await saved
    assert.equal(response.status(),200)
    await page.waitForSelector("#avatar-editor", {state:"hidden"})
    return response.json()
  }
  async function upload(page, file) {
    await page.setInputFiles("#avatar-file", "priv/static/brand-assets/" + file)
    await page.waitForSelector("#avatar-crop")
    assert(await page.isDisabled("#avatar-apply"))
    await page.focus("#avatar-zoom")
    await page.keyboard.press("ArrowRight")
    await page.check("#avatar-approve")
    return save(page)
  }
  await edit(guest,"recipient")
  await guest.setInputFiles("#avatar-file", {name:"broken.jpg", mimeType:"image/jpeg", buffer:Buffer.from("invalid")})
  await guest.waitForSelector("#avatar-error:not(:empty)")
  await guest.click("#avatar-1")
  await guest.click("#avatar-apply")
  await guest.waitForSelector("#avatar-editor", {state:"hidden"})
  await guest.click("#avatar-edit:enabled")
  assert.equal(await guest.getAttribute("#avatar-1","aria-pressed"),"true")
  const first = await upload(guest,"demo-1.webp")
  assert(first.recipient.photo && !first.sender)
  await guest.click("#story-close")
  await edit(sender,"sender")
  const both = await upload(sender,"demo-2.webp")
  assert(both.sender.photo && both.recipient.photo === first.recipient.photo)
  await sender.waitForSelector("#story-share:enabled",{timeout:20000})
  // Simulate transient activation expiring during the permission request.
  await sender.evaluate(() => Object.defineProperty(navigator, "userActivation", {
    configurable:true, value:{isActive:false}
  }).userActivation.isActive)
  await sender.tap("#story-share")
  await sender.waitForFunction(() => document.querySelector("#story-status").textContent.includes("Tap Share video again"))
  assert(await sender.evaluate(() => !window.storyShare))
  await sender.evaluate(() => delete navigator.userActivation)
  await sender.tap("#story-share")
  await sender.waitForFunction(() => window.storyShare?.name === "apolojee-reunion.mp4")
  assert.deepEqual(await sender.evaluate(() => window.storyShare.hash), await previewHash(sender))
  await sender.click("#avatar-edit")
  await sender.click("#avatar-reset")
  const reset = sender.waitForResponse(r => r.request().method() === "POST" && r.request().postDataJSON()?.operation === "reset")
  await sender.click("#avatar-apply")
  const remaining = await (await reset).json()
  assert(!remaining.sender && remaining.recipient.photo === first.recipient.photo)
  await sender.waitForSelector("#avatar-editor",{state:"hidden"})
  await sender.click("#story-close")
}

module.exports = {simulateSharing, verifyStories, verifyAvatars}
