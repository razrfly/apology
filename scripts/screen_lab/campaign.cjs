const {chromium} = require("playwright")
const assert = require("node:assert/strict")
const fs = require("node:fs/promises")
const path = require("node:path")
const {guard} = require("./guard.cjs")
const lines = require("node:readline").createInterface({input: process.stdin})
const input = lines[Symbol.asyncIterator]()
const read = async () => (await input.next()).value ?? "quit"

async function run() {
  const {base, mode, stageDir, privateSlug, nginx} = JSON.parse(await read())
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/)
  const interactive = mode === "launch"
  const browser = await chromium.launch({headless: !interactive})
  const pages = []
  const url = base + "/i/anthropic"
  let active = 0, paused = false, blocked = false
  const files = []
  async function visit(page) {
    await page.goto(url)
    await page.waitForSelector(".phx-connected #count")
  }
  async function fixture(command) {
    console.log("FIXTURE " + command)
    const n = Number(await read())
    assert(Number.isInteger(n))
    return n
  }
  async function check(n) {
    await Promise.all(pages.map(async page => {
      await page.waitForFunction(count =>
        document.querySelector("#count")?.textContent === String(count) &&
        document.querySelectorAll("#supporters b").length === Math.min(count - Number(document.querySelector("#private-count")?.dataset.count || 0), 50), n)
      const progress = await page.locator("progress").evaluate(p => [p.max,p.value])
      assert.deepEqual(progress, [10, Math.min(n,10)])
      assert.match(await page.locator("#sign .row").innerText(), n === 1 ? /signature\b/ : /signatures\b/)
      assert.equal(await page.locator("#sign").innerText().then(s => s.includes("We reached")), n >= 10)
    }))
    console.log(n + (n === 1 ? " signature" : " signatures") + " · both profiles")
  }
  async function action(command) {
    const page = pages[active]
    if (command === "reset" || command === "resume" || command === "pause") {
      const n = await fixture(command)
      paused = command === "pause"
      if (paused) {
        for (const p of pages) await p.waitForURL(base + "/campaigns")
        return
      }
      await Promise.all(pages.map(visit))
      await check(n)
    } else if (paused) {
      console.log("Use resume or reset first.")
    } else if (command === "reload") {
      await Promise.all(pages.map(visit))
    } else if (command === "switch") {
      active = 1 - active
      await pages[active].bringToFront()
      console.log("Profile " + (active + 1))
    } else if (/^batch ([1-9]\d{0,3}|10000|10001)$/.test(command)) {
      await check(await fixture(command))
    } else if (command === "withdraw" || command === "sign" || /^name [^@\r\n]{1,48}$/u.test(command)) {
      if (await page.locator("#join").count()) {
        await page.locator("#join").click()
        await page.waitForSelector(".phx-connected #signature")
      }
      const signed = await page.locator("#withdraw").count()
      const before = Number(await page.locator("#count").innerText())
      if ((command === "withdraw") !== Boolean(signed)) {
        console.log(signed ? "Already signed." : "No signature to withdraw.")
        return
      }
      if (signed) {
        await page.locator("#withdraw").click()
        await page.waitForSelector("#signature")
      } else {
        const anonymous = command === "sign"
        await page.locator("#signature [type=checkbox]").setChecked(anonymous)
        if (!anonymous) await page.locator("#signature input[name*=display_name]").fill(command.slice(5))
        await page.getByRole("button",{name:anonymous ? "Sign privately" : "Sign publicly as "+command.slice(5).trim(),exact:true}).waitFor()
        await page.locator("#submit-signature").click()
        await page.waitForSelector("#withdraw")
      }
      await check(before + (signed ? -1 : 1))
    } else {
      console.log("Use a fictional name (1–48 characters without @) or batch 1–10001.")
    }
  }
  async function capture(n, label = String(n)) {
    if (!stageDir) return
    const page = pages[1]
    assert(!/Private lab canary|draft-[a-f0-9-]{36}/.test(await page.content()))
    for (const width of [390,1240]) {
      await page.setViewportSize({width,height:900})
      const file = (label === "0" ? "" : label + "-") + width + ".png"
      await page.screenshot({path:path.join(stageDir,file),fullPage:true})
      files.push({file,n,width})
    }
  }
  async function layouts(page) {
    for (const width of [320,390,620,768,850,1024,1440]) {
      await page.setViewportSize({width,height:900})
      await page.evaluate(() => document.fonts.ready)
      const valid = await page.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect()
        const title = rect(".poster h1"), image = rect(".poster img")
        return document.documentElement.scrollWidth <= innerWidth &&
          rect(".word").right <= rect(".campaign-head a:nth-child(2)").left &&
          (title.right <= image.left + 1 || title.top >= image.bottom) &&
          rect("#join").right <= innerWidth
      })
      assert(valid, "Campaign overflow at " + width)
      if (stageDir) {
        const file = "header-"+width+".png"
        await page.screenshot({path:path.join(stageDir,file)})
        files.push({file,n:0,width})
      }
    }
    await page.keyboard.press("Tab")
    assert(await page.locator(".word").evaluate(link => link === document.activeElement))
    await page.route("**/claw.svg", route => route.abort())
    await visit(page)
    await page.waitForSelector(".poster img[hidden]",{state:"attached"})
    await page.unroute("**/claw.svg")
    await fixture("stress")
    await page.waitForSelector(".poster:not(:has(img))")
    await page.setViewportSize({width:320,height:900})
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await fixture("restore")
    await page.waitForSelector(".poster img")
    await page.goto(base + "/brand/mockups/anthropic")
    for (const width of [390, 1240]) {
      await page.setViewportSize({width, height: 900})
      const logo = await page.locator("header .word img").boundingBox()
      assert.equal(logo.width, 36)
      assert.equal((await page.locator("header").boundingBox()).height, width === 390 ? 64 : 80)
    }
    await page.goto(base + "/campaigns")
    assert(!/Private lab canary|draft-[a-f0-9-]{36}/.test(await page.content()))
    assert.equal((await page.goto(base + "/i/" + privateSlug)).status(),404)
    await visit(page)
  }
  try {
    for (let i=0;i<2;i++) {
      const context = await browser.newContext({serviceWorkers:"block"})
      await guard(context,base,()=>{ blocked = true })
      const page = await context.newPage()
      page.setDefaultTimeout(10000)
      pages.push(page)
      await visit(page)
    }
    await check(0)
    if (interactive) {
      for (const page of pages) page.once("close", () => lines.close())
      console.log(url + " · profile 1 · sign is private")
      await pages[0].bringToFront()
      for (;;) {
        console.log("READY")
        const command = await read()
        if (command === "quit") break
        await action(command)
      }
    } else {
      if (mode === "verify") {
        const {concurrency, fallback} = require("./campaign_checks.cjs")
        const run = {pages, browser, base, read, visit, check, action, fixture}
        await concurrency(run)
        if (nginx) await require("./campaign_proxy.cjs").rehearsal(nginx,{base,browser,first:pages[0]})
        await fallback(run)
        // The layout check starts signed out.
        await pages[0].context().clearCookies()
        await visit(pages[0])
      }
      await layouts(pages[0])
      await capture(0)
      await action("name Alex River")
      assert.equal(await pages[1].locator("#supporters b").first().innerText(),"Alex River")
      await capture(1)
      await action("batch 8")
      await capture(9)
      await action("switch")
      await action("sign")
      assert.equal(await pages[0].locator("#private-count").getAttribute("data-count"),"1")
      assert.equal(await pages[0].locator("#supporters b").count(),9)
      await capture(10)
      await action("withdraw")
      await capture(9,"below-goal")
      await action("sign")
      for (const [amount,n] of [[1,11],[38,49],[1,50],[1,51],[9950,10001]]) {
        await action("batch " + amount)
        await capture(n)
      }
      const wall = pages[0].locator("#supporters b")
      const before = await wall.allTextContents()
      await visit(pages[0])
      await check(10001)
      assert.deepEqual(await wall.allTextContents(),before)
      const tab = await pages[0].context().newPage()
      await visit(tab)
      await Promise.all([
        pages[0].waitForEvent("framenavigated", frame => frame === pages[0].mainFrame()),
        tab.locator("#leave").click()
      ])
      await pages[0].waitForSelector(".phx-connected #join")
      await check(10001)
      await tab.close()
      await action("pause")
      assert.equal((await pages[0].goto(url)).status(),404)
      await action("reset")
      await action("name " + "X".repeat(48))
      await pages[0].setViewportSize({width:320,height:900})
      assert(await pages[0].evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await action("withdraw")
      if (stageDir) {
        await fs.writeFile(path.join(stageDir,"manifest.json"),JSON.stringify({result:"passed",files}))
        await fs.writeFile(path.join(stageDir,"index.html"),'<!doctype html><title>Dario</title><h1>Campaign milestones</h1>'+files.map(({file,n,width})=>`<p><a href="${file}">${n} · ${width}px · ${file}</a></p>`).join(""))
      }
      console.log("Dario campaign verified")
    }
    assert(!blocked, "Unexpected external request")
  } finally { await browser.close() }
}
run().catch(error => { console.error(error.message.slice(0,350)); process.exitCode = 1 }).finally(()=>lines.close())
