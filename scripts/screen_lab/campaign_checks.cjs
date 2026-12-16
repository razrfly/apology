const assert = require("node:assert/strict")
const {guard} = require("./guard.cjs")

// Both connections must reach PostgreSQL before the fixture releases the lock.
async function race(read, action, clients) {
  console.log("RACE " + action)
  assert.equal(await read(), "LOCKED")
  await Promise.all(clients.map(page => page.click("#submit-signature")))
  assert.equal(await read(), "RELEASED")
}

async function disconnect(page) {
  await page.evaluate(() => new Promise(resolve => window.liveSocket.disconnect(resolve)))
}
async function reconnect(page) {
  await page.evaluate(() => window.liveSocket.connect())
}

async function concurrency({pages, browser, base, read, visit, check, action, fixture}) {
  const [first, spectator] = pages
  await first.click("#join")
  await first.waitForSelector(".phx-connected #signature")
  const context = await browser.newContext({storageState: await first.context().storageState(), serviceWorkers:"block"})
  let blocked = false
  await guard(context, base, () => { blocked = true })
  const other = await context.newPage()
  other.setDefaultTimeout(12000)
  await visit(other)
  for (const [page, name] of [[first,"River"],[other,"Lake"]]) {
    await page.uncheck("#signature [type=checkbox]")
    await page.fill("#signature input[name*=display_name]", name)
  }
  await race(read,"duplicate",[first,other])
  await check(1)
  for (const page of [first,other,spectator]) {
    await page.waitForSelector("#supporters b")
    assert.equal(await page.locator("#supporters b").innerText(), await first.locator("#supporters b").innerText())
    if (page !== spectator) await page.waitForSelector("#withdraw")
  }
  await visit(other)
  await other.click("#withdraw")
  await check(0)
  await first.waitForSelector("#submit-signature")
  await action("sign")
  await disconnect(other)
  await action("batch 50")
  await reconnect(other)
  await other.waitForFunction(() => document.querySelector(".phx-connected #count")?.textContent === "51")
  assert.equal(await other.locator("progress").evaluate(p => p.value),10)
  assert.equal(await other.locator("#withdraw").count(),1)
  assert.deepEqual(await other.locator("#supporters b").allTextContents(),await first.locator("#supporters b").allTextContents())
  await action("withdraw")
  await other.waitForSelector("#signature")
  await disconnect(other)
  await first.check("#signature_is_anonymous")
  await first.getByRole("button",{name:"Sign privately"}).waitFor()
  await race(read,"pause",[first])
  for (const page of pages) await page.waitForURL(base + "/campaigns")
  await reconnect(other)
  await other.waitForFunction(() => !document.querySelector("#sign"))
  assert.equal((await other.goto(base+"/i/anthropic")).status(),404)
  assert.equal(await fixture("resume"),50)
  await context.close()
  assert(!blocked)
  await action("reset")
  console.log("Independent signers, reconnect, withdrawal and pause during signing passed")
}

async function fallback({browser, base, visit, action, pages}) {
  const context = await browser.newContext({serviceWorkers:"block"})
  let blocked = false, polls = 0, rejected = 0
  await guard(context,base,()=>{ blocked = true })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  // Finish the demo login redirect before forcing a transport failure.
  await visit(page)
  await page.click("#join")
  await page.waitForSelector(".phx-connected #signature")
  await page.routeWebSocket("**/live/websocket*", socket => {
    rejected++
    return socket.close()
  })
  page.on("response",response => {
    if (new URL(response.url()).pathname === "/live/longpoll") polls++
  })
  await page.reload()
  await page.waitForSelector(".phx-connected #signature")
  await page.check("#signature_is_anonymous")
  await page.getByRole("button",{name:"Sign privately"}).click()
  await page.waitForSelector("#withdraw")
  await pages[0].waitForFunction(()=>document.querySelector("#count").textContent === "1")
  await action("batch 9")
  await page.waitForFunction(()=>document.querySelector("#count").textContent === "10")
  await page.reload()
  await page.waitForSelector(".phx-connected #withdraw")
  assert.equal(await page.locator("#count").innerText(),"10")
  await page.click("#withdraw")
  await page.waitForSelector("#signature")
  await pages[1].waitForFunction(()=>document.querySelector("#count").textContent === "9")
  assert(rejected > 0 && polls > 0 && !blocked)
  await context.close()
  await action("reset")
  console.log("Forced WebSocket failure and long-poll sign, refresh and withdrawal passed")
}

module.exports = { concurrency, fallback }
