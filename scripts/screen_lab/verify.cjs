const assert = require("node:assert/strict")
const {openReader} = require("./reader.cjs")

async function verify(guest, sender, scenario, run, iteration) {
  const offer = scenario.kind === "offer"
  const choice = (offer ? ["decline","accept","reciprocal"] : ["decline","reply","conditional","conditional","conditional"])[iteration]
  const title = {reciprocal:"Accepted and apologized back", decline:"Declined", accept:"Accepted", reply:"Apology", conditional:"Conditional apology"}[choice]
  const note = ["reply", "conditional","reciprocal"].includes(choice) ? "I am sorry I left you waiting." : ""
  const condition = "Please call first."
  let writes = 0
  guest.on("request", r => {
    if (r.method() === "POST" && r.url().includes("/api/thread/") && r.postDataJSON().action !== "story_avatar") writes++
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
  const cindy = await sender()
  assert.equal(await guest.locator("#share-invite").count(), 0)
  await cindy.setViewportSize({width:360,height:800})
  await cindy.tap("#share-invite")
  assert.equal(await cindy.evaluate(() => window.inviteOnly), true)
  assert(await cindy.evaluate(() => document.querySelector("#invite").value !== location.href))
  await cindy.evaluate(() => { window.shareError = "AbortError" })
  await cindy.tap("#share-invite")
  assert.equal(await cindy.innerText("#status"), "")
  await cindy.evaluate(() => { window.shareError = null })
  if (iteration === 0) {
    await cindy.addInitScript(() => { window.noLinkShare = true })
    await cindy.reload()
    await cindy.waitForSelector("#invite", {state:"attached"})
    assert(await cindy.isHidden("#share-invite"))
    await cindy.tap("details:has(#invite) summary")
    assert(await cindy.isVisible('[data-copy="invite"]'))
  }
  assert.equal(await cindy.locator("#respond, #reply-start").count(), 0)
  assert.equal(await cindy.locator(".message").count(), 0)
  assert.equal((await cindy.locator(".original p").nth(1).textContent()).trim(), scenario.message)
  // Exercise an invalid turn using the actual sender context.
  const denied = await cindy.request.post("/api/thread/" + run.id, {
    headers:{Authorization:"Bearer " + run.secret}, data:{choice:"accept"}
  })
  assert.equal(denied.status(), 409)
  await guest.bringToFront()
  await guest.click("#reply-start")
  await select()
  await guest.click("#review button[type=submit]")
  await guest.waitForSelector("#reader .message")
  const accepted = ["accept","reciprocal","reply"].includes(choice)
  assert.equal(await guest.isVisible("#story-open"), accepted)
  if (choice === "accept") await require("./story.cjs").verifyStories(guest)
  if (choice === "accept") await require("./story.cjs").verifyAvatars(guest, cindy)
  assert.equal(writes, 1)
  await openReader(guest, run.invite, scenario.message)
  await sender()
  for (const [page, author] of [[guest,"You"], [cindy,"Jeff"]]) {
    assert.equal(await page.isVisible("#story-open"), accepted)
    const reply = page.locator(".message").last()
    assert.equal(await reply.locator("small").innerText(), author + " · " + title)
    if (note) assert.equal(await reply.locator(".words").first().innerText(), note)
    if (choice==="conditional") assert.equal(await reply.locator(".terms .words").innerText(), condition)
    assert.equal(await reply.locator("h1").innerText(), page===guest ? "You’ve replied to Cindy" : {
      reciprocal:"Jeff accepted and apologized back", accept:"Jeff accepted your apology", decline: offer ? "Jeff declined your apology" : "Jeff declined your request",
      reply:"Jeff sent you an apology", conditional:"Jeff offered a conditional apology"
    }[choice])
    assert.equal(await page.locator("#reply-start").count(), page === cindy && choice === "conditional" ? 1 : 0)
  }
  assert.equal(await guest.locator("#respond").count(), 0)
  assert.equal(await cindy.locator("#respond").count(), choice === "conditional" ? 1 : 0)
  if (choice === "decline") {
    await cindy.setViewportSize({width:390,height:844})
    assert(!(await cindy.isVisible(".original")))
    assert((await cindy.locator(".message").boundingBox()).height < 240)
  }
  if (choice === "conditional") {
    await cindy.click("#reply-start")
    const final = ["agree","disagree","own"][iteration-2]
    await cindy.click('[data-choice="' + final + '"]')
    if(final==="own") await cindy.fill("[name=note]", "Let’s talk tomorrow.")
    await cindy.click("#review-reply")
    assert((await cindy.innerText(".notice")).includes("No email"))
    await cindy.click("#review button[type=submit]")
    await cindy.waitForSelector("#respond",{state:"detached"})
    await openReader(guest, run.invite, scenario.message)
    for (const page of [guest,cindy]) assert.equal(await page.isVisible("#story-open"), final === "agree")
    if (final === "agree") await require("./story.cjs").verifyStories(cindy)
    assert.equal(await guest.locator(".message small").last().innerText(), "Cindy · " + ["Accepted the conditional apology","Declined the conditional apology","Reply"][iteration-2])
    assert.equal(await cindy.locator("#respond").count(), 0)
  }
  console.log("Verified " + choice + " as Jeff and Cindy.")
  return iteration < (offer ? 2 : 4)
}

module.exports = {verify}
