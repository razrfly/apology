// The parent supplies private credentials only through a pipe. Never log browser URLs or errors.
const {chromium} = require("playwright")
const assert = require("node:assert/strict")
const {createInterface} = require("node:readline")
const {openReader} = require("./reader.cjs")
const {guard, watchSession} = require("./guard.cjs")
const {verify} = require("./verify.cjs")
const {capture} = require("./capture.cjs")
const lines = createInterface({input: process.stdin})
const input = lines[Symbol.asyncIterator]()
let stage = "reading launcher input"

async function main() {
  const {base, run, scenario, mode, iteration, stageDir} = JSON.parse((await input.next()).value)
  stage = "starting Chromium (check the browser installation)"
  const browser = await chromium.launch({headless: mode !== "launch"})
  let external = false
  let signalBlocked
  const blocked = new Promise(resolve => { signalBlocked = resolve })
  async function page() {
    const context = await browser.newContext({
      baseURL: base, colorScheme: "light", serviceWorkers: "block",
      isMobile: mode === "verify", hasTouch: mode === "verify"
    })
    await guard(context, base, () => {
      external = true
      signalBlocked()
    })
    await context.addInitScript(require("./story.cjs").simulateSharing, mode === "launch")
    const p = await context.newPage()
    if (mode === "launch") {
      p.on("download", async download => {
        if (!/^apolojee-(halfway|reunion|starlight|fresh-start)\.mp4$/.test(download.suggestedFilename())) return
        if (await download.failure() === null) {
          await p.evaluate(() => {
            const status = document.getElementById("story-status")
            if (status) status.textContent = "Screen Lab downloaded this file to temporary storage. It will be removed when you quit."
          }).catch(() => {})
        }
      })
    }
    p.setDefaultTimeout(7500)
    return p
  }

  try {
    stage = "opening the guest reader"
    const guest = await page()
    await openReader(guest, run.invite, scenario.message)
    await guest.waitForSelector(scenario.ready)
    assert.equal(await guest.locator(scenario.forbidden).count(), 0)
    assert((await guest.innerText("#reader .original")).includes(scenario.message.split("\n")[0]))
    assert(!external)
    let cindy
    async function sender() {
      stage = "opening the sender return view"
      if (!cindy || cindy.isClosed()) {
        cindy = await page()
        await cindy.goto("/thread#" + run.id + "." + run.secret)
      } else await cindy.reload()
      await cindy.waitForSelector("[role=log]")
      assert.equal(await cindy.locator("#save-slot").count(), 0)
      assert.equal(await cindy.locator("header small").innerText(), "Viewing as Cindy")
      await cindy.bringToFront()
      assert(!external)
      return cindy
    }
    if (mode === "capture") {
      stage = "capturing the reader"
      await capture(guest, scenario, stageDir, () => assert(!external))
    } else if (mode === "verify") {
      stage = "reviewing a reply"
      if (await verify(guest, sender, scenario, run, iteration)) process.exitCode = 42
    } else {
      const closed = watchSession(browser, guest)
      console.log("Jeff’s guest reader is open.")
      while (!guest.isClosed()) {
        console.log("READY")
        const {value} = await Promise.race([input.next(), closed, blocked]).then(result => result || {})
        if (!value || value === "quit") break
        if (value === "reset") { process.exitCode = 42; break }
        if (value === "sender") await sender()
        if (value === "guest") await guest.bringToFront()
        assert(!external)
      }
    }
    assert(!external)
  } finally {
    await browser.close()
  }
}
main().catch(() => {
  console.error("Screen Lab failed while " + stage + ".")
  process.exitCode = 1
}).finally(() => {lines.close(); process.stdin.destroy()})
