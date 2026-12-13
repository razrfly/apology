// Run from the checkout root after mix playground setup. Never echo a child's logs.
const test = require("node:test")
const assert = require("node:assert/strict")
const {spawnSync} = require("node:child_process")
const {readFileSync} = require("node:fs")
const {createServer} = require("node:http")
const {once} = require("node:events")
const {chromium} = require("playwright")
const {guard, watchSession} = require("./guard.cjs")

function lab(args, env = {}, status = 0) {
  const r = spawnSync("mix", ["playground", ...args], {
    encoding:"utf8", timeout:60000, env:{...process.env,...env}
  })
  const log = r.stdout + r.stderr
  assert(!/\/(?:invite|letter)\/[\w-]{43}|\/thread#[\w-]{36}\.[\w-]{43}|Bearer [\w-]{43}/i.test(log), "Sensitive browser output")
  assert.equal(r.status, status)
  return log
}

test("debug output stays private across both participants", () => {
  const log = lab(["verify","recipient.read"], {DEBUG:"pw:api,pw:protocol"})
  assert(log.includes("Verified accept"))
})

test("rejected capture marks previous files stale until successful retry", () => {
  const args = ["capture","recipient.read"]
  const file = name => readFileSync("tmp/screen_lab/recipient.read/" + name)
  const status = () => JSON.parse(file("manifest.json")).result
  lab(args)
  const previous = [file("390.png"),file("1240.png")]
  lab(args,{DATABASE_URL:"synthetic"},1)
  assert.equal(status(),"failed")
  assert(file("index.html").includes("Capture failed"))
  assert(previous[0].equals(file("390.png")) && previous[1].equals(file("1240.png")))
  lab(args)
  assert.equal(status(),"passed")
  assert(!file("index.html").includes("Capture failed"))
})

test("guest close and browser disconnect interrupt idle input, sender close does not", {timeout:15000}, async t => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const guest = await browser.newPage()
  const sender = await browser.newPage()
  let ended = false
  const stop = watchSession(browser,guest).then(() => {ended=true})
  await sender.close()
  assert(!ended)
  await guest.close()
  await stop
  const disconnected = watchSession(browser,await browser.newPage())
  await browser.close()
  await disconnected
})

test("CSP and routing both flag attempted connections without hitting another listener", {timeout:15000}, async t => {
  let hits = 0
  const other = createServer()
  other.on("connection", socket => {hits++;socket.destroy()})
  const local = createServer((req,res) => {
    if (req.url === "/strict") res.setHeader("Content-Security-Policy","default-src 'self'")
    res.end("<html>Screen Lab network check</html>")
  })
  for (const server of [other,local]) {
    server.listen(0,"127.0.0.1")
    await once(server,"listening")
    t.after(() => server.close())
  }
  const base = "http://127.0.0.1:" + local.address().port
  const browser = await chromium.launch()
  t.after(() => browser.close())
  for (const path of ["/strict","/permissive"]) {
    const context = await browser.newContext()
    let reject
    const blocked = new Promise(resolve => {reject = resolve})
    await guard(context,base,reject)
    const page = await context.newPage()
    await page.goto(base+path)
    await page.evaluate(port => {new WebSocket("ws://127.0.0.1:"+port)},other.address().port)
    await blocked
    await context.close()
    assert.equal(hits,0)
  }
})
