const {chromium} = require("playwright")
const {guard} = require("./guard.cjs")
const {openReader} = require("./reader.cjs")
const assert = require("node:assert/strict")
let stage = "setup"
async function check({oversized,photo,tokens,base,id,invite,guestId,guestKey}) {
  const browser = await chromium.launch()
  let blocked = false
  try {
    async function checkLogo(page) {
      for (const width of [320,390,1280]) {
        await page.setViewportSize({width,height:844})
        const actual = await page.locator(".site-header > a.word, nav[aria-label='Public pages'] > a.word").evaluate(logo=>{
          const rect = logo.getBoundingClientRect()
          return [logo.getAttribute("href"),Math.round(rect.left),Math.round(rect.top),
            getComputedStyle(logo).fontSize,getComputedStyle(logo.querySelector(".aj")).maskImage.includes("postscript.svg"),
            document.documentElement.scrollWidth <= innerWidth]
        })
        assert.deepEqual(actual,["/",Math.max(16,Math.round((width-1168)/2)),width<700?10:14,width<700?"22px":"29px",true,true])
      }
      await page.setViewportSize({width:390,height:844})
    }
    async function login(name, draft = false) {
      stage = "sign-in page"
      const context = await browser.newContext({baseURL:base,serviceWorkers:"block",hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
      await guard(context,base,()=>{blocked=true})
      const page = await context.newPage()
      page.setDefaultTimeout(4500)
      if (draft) {
        stage = "guest draft before sign-in"
        await page.goto("/write?intent=request")
        await page.waitForSelector("#account-login")
        await page.fill("#letter_recipient","Cindy")
        await page.click("#continue")
        await page.fill("#letter_message","Can we talk?")
        assert.equal(await page.inputValue("#letter_sender"),"")
      }
      const auth = await page.request.get("/write/auth?intent=letters")
      const csrf = (await auth.text()).match(/name="csrf-token" content="([^"]+)"/)[1]
      stage = "session"
      const res = await page.request.post("/write/session",{headers:{authorization:"Bearer "+tokens[name],"x-csrf-token":csrf}})
      assert.equal(res.status(),204)
      if (draft) {
        stage = "resume guest draft on tab focus"
        await page.evaluate(()=>window.dispatchEvent(new Event("focus")))
        await page.waitForSelector("#account-toggle")
        assert.equal(await page.inputValue("#letter_sender"),"Jeff")
        assert.equal(await page.inputValue("#letter_recipient"),"Cindy")
        assert.equal(await page.inputValue("#letter_message"),"Can we talk?")
      }
      return page
    }
    const cindy = await login("cindy"), jeff = await login("jeff",true), other = await login("other")
    const link = box => "/write?view=letters&box="+box+"&letter="+id
    stage = "signed-in signature and account menu"
    await cindy.route("**/write/session", route=>route.fulfill({status:503}), {times:1})
    await cindy.goto("/")
    await cindy.getByText("Retry account").click()
    await cindy.waitForSelector("#account-toggle")
    assert.equal(await cindy.textContent("#account-toggle strong"),"Cindy")
    assert(await cindy.isVisible("#account-toggle strong"))
    assert(await cindy.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
    await checkLogo(cindy)
    await cindy.goto("/write?intent=request")
    await checkLogo(cindy)
    assert.equal(await cindy.inputValue("#letter_sender"),"Cindy")
    await cindy.fill("#letter_recipient","Jeff")
    await cindy.click("#continue")
    await cindy.fill("#letter_sender","C")
    await cindy.reload()
    assert.equal(await cindy.inputValue("#letter_sender"),"C")
    await cindy.fill("#letter_message","Can we talk?")
    await cindy.click("#preview-letter")
    assert.equal(await cindy.textContent("#signature"),"C")
    await cindy.click("#back")
    await cindy.fill("#letter_sender","")
    await cindy.reload()
    assert.equal(await cindy.inputValue("#letter_sender"),"")
    await other.goto("/write?intent=offer")
    assert.equal(await other.inputValue("#letter_sender"),"")
    stage = "email-only account remembers an opted-in signature"
    await other.fill("#letter_recipient","Robin")
    await other.click("#continue")
    await other.fill("#letter_message","Sorry about yesterday.")
    await other.fill("#letter_sender","A. Lee")
    await other.check("#remember-signature")
    await other.reload()
    assert(await other.isChecked("#remember-signature"))
    assert(await other.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
    await other.click("#preview-letter")
    await other.click("#choose-delivery")
    await other.click("#ready")
    await other.waitForSelector("#saved-preview")
    const freshWriter = await login("other")
    await freshWriter.goto("/write?intent=request")
    assert.equal(await freshWriter.inputValue("#letter_sender"),"A. Lee")
    assert.equal(await freshWriter.isChecked("#remember-signature"),false)
    await freshWriter.context().close()
    stage = "save"
    await openReader(jeff,invite)
    await jeff.waitForSelector("#account-toggle")
    assert.equal(await jeff.textContent("#account-toggle strong"),"Jeff")
    assert(await jeff.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
    stage = "private reader logo"
    await checkLogo(jeff)
    await jeff.click("#save-start")
    await jeff.click("#save-confirm")
    await jeff.click("#saved-letter")
    await jeff.waitForSelector("#reader #reply-start")
    await jeff.waitForSelector("#account-toggle")
    assert(await jeff.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
    stage = "My letters logo"
    await checkLogo(jeff)
    stage = "permissions"
    for(const box of ["sent","received"]){
      await other.goto(link(box))
      assert.equal(await other.locator("#reader").count(),0)
      assert(!(await other.content()).includes("Can we talk about yesterday?"))
    }
    async function reply(page,choice,title){
      stage = choice+" choices"
      await page.click("#reply-start")
      await page.click('[data-choice="'+choice+'"]')
      if(choice==="conditional"){
        await page.fill("[name=note]","I am sorry I wasn’t there.")
        await page.fill("[name=condition]","Please call first.")
      }
      stage = choice+" review"
      await page.click("#review-reply")
      await page.waitForSelector("#review .notice")
      await page.click("#review button[type=submit]")
      stage = choice+" result"
      await page.getByText(title,{exact:true}).waitFor()
    }
    await reply(jeff,"conditional","You’ve replied to Cindy")
    await cindy.goto(link("sent"))
    await reply(cindy,"agree","You’ve answered Jeff")
    stage = "answer"
    await jeff.goto(link("received"))
    await jeff.getByText("Cindy accepted your condition",{exact:true}).waitFor()
    stage = "Story picker in My letters"
    for (const page of [cindy, jeff]) {
      await page.click("#story-open")
      await page.click("#story-reunion")
      await page.waitForSelector("#story-save:enabled", {timeout:20000})
      assert(await page.isVisible("#story-video"))
      await page.click("#avatar-edit")
      await page.click("#avatar-2")
      await page.click("#avatar-apply")
      await page.waitForSelector("#avatar-editor", {state:"hidden"})
      await page.click("#avatar-edit:enabled")
      assert.equal(await page.getAttribute("#avatar-2","aria-pressed"),"true")
      await page.click("#avatar-cancel")
      await page.click("#story-close")
    }
    stage = "second device"
    const second = await login("jeff")
    await second.goto(link("received"))
    await second.getByText("Cindy accepted your condition",{exact:true}).waitFor()
    for (const width of [320,390,1240]) {
      await second.setViewportSize({width,height:844})
      assert(await second.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
    }
    await second.context().close()
    stage = "private sign-in and explicit save"
    const returning = await browser.newContext({baseURL:base,serviceWorkers:"block"})
    await guard(returning,base,()=>{blocked=true})
    const beforeLogin = await returning.newPage()
    beforeLogin.setDefaultTimeout(4500)
    await openReader(beforeLogin,guestKey)
    await beforeLogin.click("#save-start")
    const signInPath = await beforeLogin.getAttribute("#save-login","href")
    assert.equal(signInPath,"/write/auth?intent=letters&from=save")
    const auth = await returning.request.get(signInPath)
    const token = (await auth.text()).match(/name="csrf-token" content="([^"]+)"/)[1]
    assert.equal((await returning.request.post("/write/session",{headers:{authorization:"Bearer "+tokens.other,"x-csrf-token":token}})).status(),204)
    await beforeLogin.click("#save-start")
    await beforeLogin.waitForSelector("#save-confirm")
    const received = "/write?view=letters&box=received&letter="+guestId
    const receipt = await returning.newPage()
    await receipt.goto(received)
    assert.equal(await receipt.locator("#reader").count(),0)
    await beforeLogin.click("#save-confirm")
    await beforeLogin.waitForSelector("#saved-letter")
    await receipt.reload()
    await receipt.waitForSelector("#reader")
    await returning.close()
    stage = "preference"
    for(const enabled of [false,true]){
      await jeff.locator("#reply-emails").setChecked(enabled)
      await jeff.waitForSelector("#reply-emails:enabled")
      await jeff.reload()
      assert.equal(await jeff.isChecked("#reply-emails"),enabled)
    }
    stage = "guest reads and declines without saving"
    const context = await browser.newContext({baseURL:base,serviceWorkers:"block",viewport:{width:320,height:820}})
    await guard(context,base,()=>{blocked=true})
    const guest = await context.newPage()
    guest.setDefaultTimeout(4500)
    await openReader(guest,guestKey)
    assert.match(await guest.innerText("#guest-deadline"),/expires/)
    await guest.click("#save-start")
    await guest.waitForSelector("#save-login")
    assert.equal(await guest.isVisible("#save-confirm"),false)
    await reply(guest,"decline","You’ve replied to Cindy")
    stage = "declined outcome and delete"
    await cindy.goto("/write?view=letters&box=sent&letter="+guestId)
    assert.equal(await cindy.innerText("#letter-outcome"),"They declined your apology")
    await cindy.click("#delete-letter")
    await cindy.click("#cancel-delete")
    assert(await cindy.isVisible("#reader"))
    await cindy.click("#delete-letter")
    await cindy.click("#confirm-delete")
    await cindy.waitForURL("**/write?view=letters&box=sent")
    assert.equal(await cindy.locator(".item").count(),1)
    assert.equal((await guest.goto("/letter/"+guestKey)).status(),404)
    assert.equal(await guest.locator("#open-letter").count(),0)
    stage = "remaining recipient retains read-only history"
    await other.goto(received)
    await other.waitForSelector("#reader")
    assert.equal(await other.innerText("#letter-outcome"),"You declined their apology")
    assert.equal(await other.locator("#reply-start").count(),0)
    await other.click("#delete-letter")
    await other.click("#confirm-delete")
    await other.waitForURL("**/write?view=letters&box=received")
    assert.equal(await other.locator(".item").count(),0)
    stage = "photo writer"
    await cindy.addInitScript(require("./story.cjs").simulateSharing, false)
    await cindy.goto("/write?intent=offer")
    await cindy.fill("#letter_recipient","Jeff")
    await cindy.click("#continue")
    assert.equal(await cindy.inputValue("#letter_sender"),"Cindy")
    await cindy.fill("#letter_message","Sorry about the dishes.")
    stage = "photo picker"
    const file = {name:"test.png",mimeType:"image/png",buffer:Buffer.from(photo,"base64")}
    await cindy.setInputFiles("#photo-picker input",[file,file])
    await cindy.click('[aria-label="Remove photo 1"]')
    await cindy.click("#preview-letter")
    assert.equal(await cindy.locator("#photos-preview img").count(),1)
    await cindy.click("#choose-delivery")
    stage = "photo draft"
    await cindy.click("#ready")
    stage = "review saved photo"
    await cindy.waitForSelector("#delivery-next")
    assert.equal(await cindy.locator("#photos-signin img").count(),1)
    stage = "oversized photo stays local"
    let sends = 0
    cindy.on("request", req => {
      if (req.method()==="POST" && new URL(req.url()).pathname.startsWith("/write/drafts/")) sends++
    })
    await cindy.setInputFiles("#photo-picker input",{...file,buffer:Buffer.from(oversized,"base64")})
    await cindy.waitForFunction(()=>document.querySelector("#photo-error").textContent.includes("25 megapixels"))
    await cindy.click("#delivery-next")
    await cindy.waitForSelector("#without-photos")
    assert.equal(sends,0)
    await cindy.click('[aria-label="Remove photo 2"]')
    stage = "invalid photo and recovery"
    await cindy.setInputFiles("#photo-picker input",{...file,buffer:Buffer.from("invalid")})
    await cindy.click("#delivery-next")
    await cindy.waitForSelector("#without-photos")
    await cindy.waitForFunction(()=>document.querySelector("#delivery-next").textContent==="Try again")
    assert.equal(sends,1)
    assert.match(await cindy.innerText("#save-status"),/Check photo 2/)
    await cindy.click('[aria-label="Remove photo 2"]')
    await cindy.setInputFiles("#photo-picker input",[file,file])
    stage = "photo send"
    await cindy.click("#delivery-next")
    await cindy.waitForFunction(()=>document.querySelector("#private-url")?.textContent.includes("/letter/"))
    stage = "share only the invitation from the mobile receipt"
    await cindy.setViewportSize({width:320,height:740})
    await cindy.evaluate(() => { window.shareError = "NotAllowedError" })
    await cindy.tap("#share-invite")
    assert.match(await cindy.innerText("#copy-status"), /copy the private link/)
    await cindy.evaluate(() => { window.shareError = null })
    await cindy.tap("#share-invite")
    assert.equal(await cindy.evaluate(() => window.inviteOnly), true)
    assert(await cindy.isVisible("#copy-invite"))
    const key = (await cindy.textContent("#private-url")).split("/").pop()
    stage = "same invitation in Sent"
    const sent = await cindy.getAttribute("#return-link","href")
    const receiptUrl = new URL(sent,base)
    await cindy.goto(receiptUrl.pathname + receiptUrl.search)
    stage = "share from Sent"
    await cindy.tap("#share-invite")
    assert(await cindy.evaluate(key => window.inviteOnly &&
      new URL(document.querySelector("#share-invite").dataset.invitation).pathname === "/letter/"+key, key))
    stage = "guest photo"
    await openReader(guest,key)
    async function thumbnails(page) {
      const tiles = page.locator("#photo-gallery button")
      await page.waitForSelector("#photo-gallery button:enabled")
      assert.equal(await tiles.count(),3)
      const bounds = await tiles.first().boundingBox()
      assert(bounds.width >= 44 && bounds.width <= 104 && bounds.width === bounds.height)
      await tiles.first().click()
      const viewer = page.locator("#photo-viewer")
      assert(await viewer.isVisible())
      const report = await viewer.locator("a").getAttribute("href")
      assert.match(report,/^mailto:info@apolojee.com\?subject=Report%20photo%20[a-f0-9-]{36}$/)
      await page.keyboard.press("ArrowRight")
      assert.equal(await page.innerText("#photo-counter"),"Photo 2 of 3")
      assert.notEqual(await viewer.locator("a").getAttribute("href"),report)
      await page.click("#photo-next")
      assert(await page.isDisabled("#photo-next"))
      await page.keyboard.press("Escape")
      assert(!await viewer.isVisible())
      await page.click("#reveal-photos")
      assert.equal(await page.locator("#photo-gallery img[src]").count(),0)
      await page.click("#reveal-photos")
      await page.waitForSelector("#photo-gallery button:enabled")
    }
    await thumbnails(guest)
    await guest.clock.install()
    await guest.reload()
    await guest.click("#open-letter")
    await guest.click("#photo-gallery button:enabled")
    await guest.clock.fastForward(7*86400000+1000)
    await guest.waitForSelector("#photo-viewer",{state:"detached"})
    assert(await guest.isVisible(".original"))
    stage = "saved photo"
    await jeff.setViewportSize({width:1280,height:900})
    await openReader(jeff,key)
    await jeff.click("#save-start")
    await jeff.click("#save-confirm")
    await jeff.click("#saved-letter")
    await jeff.waitForSelector("#reader")
    assert.equal(await jeff.locator("#share-invite").count(),0)
    await thumbnails(jeff)
    stage = "reader sign-out clears a second tab’s draft"
    const writer = await jeff.context().newPage()
    writer.setDefaultTimeout(4500)
    await writer.goto("/write?intent=offer")
    await writer.fill("#letter_recipient","Private draft")
    await writer.click("#continue")
    assert.equal(await writer.inputValue("#letter_sender"),"Jeff")
    await openReader(jeff,key)
    await jeff.click("#account-toggle")
    await jeff.click("#logout")
    await jeff.waitForSelector("#account-login")
    assert(await jeff.isVisible(".original"))
    await writer.waitForSelector("#account-login")
    assert.equal(await writer.inputValue("#letter_sender"),"")
    assert.equal(await writer.inputValue("#letter_recipient"),"")
    await writer.goBack()
    assert(!await writer.isVisible("#account-toggle"))
    const result = await jeff.request.get(link("received"),{maxRedirects:0})
    assert(result.headers().location.includes(id))
    assert.equal((await (await jeff.request.get("/write/session")).json()).account,null)
    assert(!blocked)
  } finally {await browser.close()}
}
require("node:readline").createInterface({input:process.stdin}).once("line",line=>{
  check(JSON.parse(line)).then(()=>process.exit(0),()=>{console.log(stage);process.exit(1)})
})
