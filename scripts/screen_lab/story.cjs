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
    canShare: {value: data => !window.noFileShare && data.files?.[0]?.type === "video/mp4"},
    share: {value: async data => {
      if (window.shareError) throw new DOMException("Simulated", window.shareError)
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
  assert.equal(await page.innerText("#story-share"), "Share to Instagram")
  await verifyVideos(page, picker)
  const status = page.locator("#story-status")
  const before = await status.innerText()
  await page.evaluate(() => { window.shareError = "AbortError" })
  await page.click("#story-share")
  assert.equal(await status.innerText(), before)
  await page.evaluate(() => { window.shareError = "NotAllowedError" })
  await page.click("#story-share")
  assert.match(await status.innerText(), /Tap again/)
  await verifyDownload(page, "fresh-start.mp4")
  await page.keyboard.press("Escape")
  assert(await picker.isHidden())
  await page.evaluate(() => { window.noFileShare = true })
  await page.emulateMedia({reducedMotion:"reduce"})
  await page.click("#story-open")
  await page.waitForSelector("#story-share:enabled")
  assert(await page.locator("#story-video").evaluate(v => v.paused))
  assert.match(await status.innerText(), /downloads the video/)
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
  await page.click("#story-share")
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
    const expected = await previewHash(page)
    const template = readFileSync("priv/static/brand-assets/stories/" + file)
    assert.notDeepEqual(expected, [...createHash("sha256").update(template).digest()])
    assert(await page.locator("#story-video").evaluate(video => {
      // All templates reserve this strip above the wordmark for the signature.
      const canvas = document.createElement("canvas")
      canvas.width = 1080
      canvas.height = 120
      const ctx = canvas.getContext("2d")
      ctx.drawImage(video, 0, -1440)
      const pixels = ctx.getImageData(0,0,1080,120).data
      let edges = 0
      for (let i=4; i<pixels.length; i+=4) {
        if (Math.abs(pixels[i]-pixels[i-4]) > 75) edges++
      }
      return edges > 350
    }))
    const name = "apolojee-" + file
    await page.evaluate(() => { window.storyShare = null })
    await page.click("#story-share")
    await page.waitForFunction(() => window.storyShare)
    assert.deepEqual(await page.evaluate(() => window.storyShare), {
      keys:["files"], count:1, name, hash:expected
    })
  }
}

module.exports = {simulateSharing, verifyStories}
