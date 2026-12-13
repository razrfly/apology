const assert = require("node:assert/strict")
const {openReader} = require("./reader.cjs")

async function verify(guest, sender, scenario, run, iteration) {
  const offer = scenario.kind === "offer"
  const choice = iteration === 0 ? "decline" : iteration === 2 ? "conditional" : offer ? "accept" : "reply"
  const title = {decline:"Declined", accept:"Accepted", reply:"Apology", conditional:"Conditional apology"}[choice]
  const note = ["reply", "conditional"].includes(choice) ? "I am sorry I left you waiting." : ""
  const condition = "Please call first."
  let writes = 0
  guest.on("request", r => {
    if (r.method() === "POST" && r.url().includes("/api/thread/")) writes++
  })
  await guest.click("#reply-start")
  const choices = await guest.locator("[data-choice]").evaluateAll(nodes => nodes.map(n => n.dataset.choice))
  assert.deepEqual(choices.sort(), offer ? ["accept","decline","reciprocal"] : ["conditional","decline","reply"])
  async function select() {
    await guest.click('[data-choice="' + choice + '"]')
    if (note) await guest.fill("[name=note]", note)
    if (choice === "conditional") await guest.fill("[name=condition]", condition)
    await guest.click("#review-reply")
  }
  await select()
  await guest.click("#review [data-panel=compose]")
  await guest.click("#review-reply")
  await guest.click("#review [data-panel=reader]")
  assert.equal(writes, 0)
  const alex = await sender()
  assert.equal(await alex.locator("#respond, #reply-start").count(), 0)
  assert.equal(await alex.locator(".message").count(), 1)
  assert.equal((await alex.locator(".bubble").textContent()).trim(), scenario.message)
  // Exercise an invalid turn using the actual sender context.
  const denied = await alex.request.post("/api/thread/" + run.id, {
    headers:{Authorization:"Bearer " + run.secret}, data:{choice:"accept"}
  })
  assert.equal(denied.status(), 409)
  await guest.bringToFront()
  await guest.click("#reply-start")
  await select()
  await guest.click("#review button[type=submit]")
  await guest.waitForSelector("#reader .message")
  assert.equal(writes, 1)
  await openReader(guest, run.invite, scenario.message)
  await sender()
  for (const [page, author] of [[guest,"You"], [alex,"Sam"]]) {
    const reply = page.locator(".message").last()
    assert.equal(await reply.locator("small").innerText(), author + " · " + title)
    const bubble = await reply.locator(".bubble").textContent()
    assert.equal(bubble.trim(), choice === "conditional" ? "What I acknowledge" + note + "What I need in return" + condition : note || title)
    assert.equal(await page.locator("#reply-start").count(), 0)
  }
  assert.equal(await guest.locator("#respond").count(), 0)
  assert.equal(await alex.locator("#respond").count(), choice === "conditional" ? 1 : 0)
  if (choice === "conditional") {
    await alex.selectOption("#respond select", "agree")
    await alex.click("#respond button")
    await alex.waitForSelector(".message:nth-of-type(3)")
    await openReader(guest, run.invite, scenario.message)
    assert.equal(await guest.locator(".message small").last().innerText(), "Alex · Accepted the conditional apology")
    assert.equal(await alex.locator("#respond").count(), 0)
  }
  console.log("Verified " + choice + " as Sam and Alex.")
  return iteration === 0 || (!offer && iteration === 1)
}

module.exports = {verify}
