// Local opt-in Clerk development environment, same fixture as check_writer.cjs.
const {chromium} = require("playwright")
const assert = require("node:assert/strict")
const {clerkSetup, setupClerkTestingToken} = require("@clerk/testing/playwright")

async function check(browser, width) {
  const context = await browser.newContext({
    baseURL: "http://localhost:" + (process.env.PORT || "4077"),
    viewport: {width, height:820}
  })
  const page = await context.newPage()
  await setupClerkTestingToken({page})
  const {randomUUID,randomBytes} = require("node:crypto")
  const id = randomUUID()
  const key = randomBytes(32).toString("base64url")
  const response = await context.request.put("/api/fixtures/letters/"+id,{
    headers:{Authorization:"Bearer "+key,Accept:"application/json"},
    data:{sender_name:"Cindy Morgan",recipient_name:"Jeff",kind:"request",message:"I felt left out when the plans changed. Can we talk about what happened?"}
  })
  assert.equal(response.status(),200)
  const {invite} = await response.json()
  const guest = await context.newPage()
  await guest.goto("/letter/"+invite)
  assert.equal(await guest.isVisible("[role=log]"),false)
  await guest.click("#open-letter")
  await guest.click("#save-start")
  await guest.waitForSelector("#save-login")
  await page.goto("/write/auth?intent=letters")
  await page.locator('#clerk-signin input[type=email], #clerk-signin input[name=identifier]').first().fill("apolojeeslice2+clerk_test@example.com")
  await page.getByRole("button",{name:/^Continue$/i}).first().click()
  await page.locator('input[autocomplete=one-time-code],input[data-index="0"]').first().pressSequentially("424242", {delay:120})
  await page.waitForSelector("#account-toggle", {timeout:60000})
  // Test receipt interactions without sending mail or enabling the development queue.
  const receiptPage = await context.newPage()
  const draft = {id:randomUUID(),intent:"offer",revision:1,channel:"link",sender:"Jeff",recipient:"Cindy",message:"Sorry",status:"ready",email_version:0,link:"https://example.invalid/letter/"+"A".repeat(43)}
  let sends = 0
  await receiptPage.route("**/write/drafts/*",route=>{
    if(route.request().method()==="POST"){
      const data = route.request().postDataJSON()
      assert.equal(data.email_version,sends++)
      Object.assign(draft,{email:data.address,email_version:sends,status:"delivered"})
    }
    return route.fulfill({json:draft})
  })
  await receiptPage.goto("/write?intent=offer&draft="+draft.id)
  await receiptPage.fill("#mail-address","test@example.invalid")
  for(const count of [1,2]){
    await receiptPage.click("#email-review")
    await receiptPage.click("#email-cancel")
    assert.equal(sends,count-1)
    await receiptPage.click("#email-review")
    await receiptPage.click("#email-confirm")
    await receiptPage.waitForSelector("#email-review")
    assert.equal(sends,count)
    assert.equal(await receiptPage.textContent("#private-url"),draft.link)
  }
  await receiptPage.close()
  await guest.bringToFront()
  await guest.waitForSelector("#save-confirm")
  await guest.click("#save-confirm")
  await guest.click("#saved-letter")
  await guest.waitForSelector("#reader #reply-start")
  assert.equal(await guest.locator("#invite").count(),0)
  await guest.click("#reply-start")
  await guest.click('[data-choice="reply"]')
  await guest.fill("#respond textarea[name=note]", "I am sorry I didn't call you.")
  await guest.click("#review-reply")
  await guest.click("#review button[type=submit]")
  await guest.waitForSelector("#reader .message")
  await guest.click(".reader-head a")
  await guest.waitForSelector("#show-list")
  await guest.waitForSelector("#account-toggle")
  for(const w of [320,390,768,1280]){
    await guest.setViewportSize({width:w,height:820})
    for(const mode of ["cards","list"]){
      await guest.click("#show-"+mode)
      assert(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(w===390||w===1280)await guest.screenshot({path:"tmp/letters-"+mode+w+".png"})
    }
  }
  await guest.reload()
  await guest.waitForSelector('#mailbox[data-layout=list]')
  await guest.locator(".item").first().click()
  await guest.waitForSelector("#reader")
  await guest.waitForSelector("#account-toggle")
  await guest.screenshot({path:"tmp/letters-reader.png"})
  await guest.setViewportSize({width:320,height:820})
  assert(await guest.isVisible("#reader"))
  assert(!await guest.isVisible(".items"))
  assert(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await guest.click("appearance-switch button")
  await guest.click(".reader-head a")
  await guest.click("#tab-sent")
  await guest.waitForSelector("#tab-sent[aria-current]")
  await guest.click("#new-letter summary")
  assert.equal(await guest.locator("#new-letter a").count(),2)
  await guest.keyboard.press("Escape")
  await guest.click("#account-toggle")
  await guest.click("#logout")
  await guest.waitForSelector("#account-login")
  await guest.goBack()
  await guest.waitForSelector("#writer-auth")
  assert.equal(await guest.locator("#reader").count(),0)
  console.log("Guest, sign-in, save, reply, cards, list persistence, reader and sign-out passed")
  await context.close()
}
;(async()=>{
  assert.ok(process.env.CLERK_SECRET_KEY?.startsWith("sk_test_"))
  await clerkSetup()
  const browser = await chromium.launch({channel:"chrome"})
  try { await check(browser,1280) } finally { await browser.close() }
})().catch(err=>{
  console.error(err.name, err.stack?.split("\n").find(line=>line.includes("check_letters.cjs")))
  process.exitCode=1
})
