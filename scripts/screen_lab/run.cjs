// The parent supplies private credentials only through a pipe. Never log browser URLs or errors.
const {chromium} = require("playwright")
const assert = require("node:assert/strict")
const {createInterface} = require("node:readline")
const {openReader} = require("./reader.cjs")
const {capture} = require("./capture.cjs")
const lines = createInterface({input: process.stdin})
const input = lines[Symbol.asyncIterator]()
let stage = "reading launcher input"

async function main() {
  const {base, run, scenario, mode, iteration, stageDir} = JSON.parse((await input.next()).value)
  stage = "starting Chromium (check the browser installation)"
  const browser = await chromium.launch({headless: mode !== "launch"})
  let external = false
  async function page() {
    const context = await browser.newContext({baseURL: base, colorScheme: "light", serviceWorkers: "block"})
    await context.route("**/*", route => {
      if (new URL(route.request().url()).origin === base) return route.continue()
      external = true
      return route.abort()
    })
    const p = await context.newPage()
    p.setDefaultTimeout(7500)
    return p
  }

  try {
    stage = "opening the guest reader"
    const guest = await page()
    await openReader(guest, run.invite)
    await guest.waitForSelector(scenario.ready)
    assert.equal(await guest.locator(scenario.forbidden).count(), 0)
    assert((await guest.innerText("#reader article")).includes(scenario.message.split("\n")[0]))
    assert(!external)
    let alex
    async function sender() {
      stage = "opening the sender return view"
      if (!alex || alex.isClosed()) {
        alex = await page()
        await alex.goto("/thread#" + run.id + "." + run.secret)
      } else await alex.reload()
      await alex.waitForSelector("[role=log]")
      assert.equal(await alex.locator("#reply-start").count(), 0)
      await alex.bringToFront()
      assert(!external)
    }
    if (mode === "capture") {
      stage = "capturing the reader"
      await capture(guest, scenario, stageDir, () => assert(!external))
    } else if (mode === "verify") {
      stage = "reviewing a reply"
      const offer = scenario.kind === "offer"
      const choice = iteration === 0 ? "decline" : offer ? "accept" : "reply"
      let writes = 0
      guest.on("request", r => {
        if (r.method() === "POST" && r.url().includes("/api/thread/")) writes++
      })
      await guest.click("#reply-start")
      const choices = await guest.locator("[data-choice]").evaluateAll(nodes => nodes.map(n => n.dataset.choice))
      assert.deepEqual(choices.sort(), offer ? ["accept","decline","reciprocal"] : ["conditional","decline","reply"])
      const select = async () => {
        await guest.click('[data-choice="' + choice + '"]')
        if (choice === "reply") await guest.fill("[name=note]", "I am sorry I left you waiting.")
        await guest.click("#review-reply")
      }
      await select()
      await guest.click("#review [data-panel=compose]")
      await guest.click("#review-reply")
      await guest.click("#review [data-panel=reader]")
      assert.equal(writes, 0)
      await guest.click("#reply-start")
      await select()
      await guest.click("#review button[type=submit]")
      await guest.waitForSelector("#reader .message")
      assert.equal(writes, 1)
      await sender()
      stage = "checking Alex's outcome"
      const response = await alex.locator(".message").last().innerText()
      assert(response.includes({decline:"Declined", accept:"Accepted", reply:"I am sorry"}[choice]))
      console.log("Verified " + choice + " as Sam and Alex.")
      if (iteration === 0) process.exitCode = 42
    } else {
      console.log("Sam’s guest reader is open.")
      while (!guest.isClosed()) {
        console.log("READY")
        const {value} = await input.next()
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
