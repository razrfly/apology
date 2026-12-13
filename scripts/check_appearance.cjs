// Local writer integration. Simulate delivery so these tests can never email a recipient.
const {chromium} = require("playwright")
const assert = require("node:assert/strict")

async function check(browser,width,privatePreview) {
  const intent = privatePreview ? "request" : "offer"
  const p = await browser.newPage({baseURL:"http://localhost:"+(process.env.PORT || 4077),viewport:{width,height:900}})
  p.setDefaultTimeout(4500)
  const errors = []
  p.on("pageerror", e => errors.push(e.message))
  let draft
  await p.route("**/write?*",async route=>{
    const response=await route.fetch()
    const html=(await response.text()).replace('id="composer"', 'id="composer" data-signed="yes" data-delivery="enabled"')
    await route.fulfill({response,body:html})
  })
  await p.route("**/write/drafts/*",async route=>{
    const req=route.request()
    const id=req.url().split("/").pop()
    if(req.method()==="PUT"){
      draft={...req.postDataJSON().draft,id,revision:1}

    } else if(req.method()==="POST"){
      const body=req.postDataJSON()
      if(body.action==="appearance"){
        draft.email_style=body.email_style
        draft.share_name=body.share_name
        draft.revision++
      } else {
        Object.assign(draft,{link:"https://example.invalid/letter/demo",return_link:"/write?view=letters",email_version:0,status:privatePreview?"delivered":"ready"})
      }
    }
    await route.fulfill({json:draft})
  })
  await p.goto("/write?intent="+intent)
  await p.fill("#letter_recipient","Cindy")
  await p.click("#continue")
  assert.equal(await p.locator("#identity,#anonymous,#share-name").count(),0)
  await p.fill("#letter_message","A fictional letter for design review.")
  await p.fill("#letter_sender","Jeff")

  await p.click("#preview-letter")
  assert.equal(await p.textContent("#signature"),"Jeff")
  await p.click("#choose-delivery")
  assert(await p.isChecked("#visibility-personal"))
  assert(await p.locator("#share-picker[data-personalized]").count())
  if(privatePreview){
    await p.check("#visibility-private")
    assert.equal(await p.locator("#share-picker[data-personalized]").count(),0)
    await p.check("#email-method")
    await p.fill("#letter_email","cindy@example.invalid")
  }
  if(process.env.CAPTURE) await p.locator("#share-picker").screenshot({path:"tmp/visibility-"+width+"-"+intent+".png"})
  await p.click("#ready")
  await p.waitForSelector("#delivery-next:visible")
  assert.equal(draft.sender,"Jeff")
  assert.equal(draft.share_name,!privatePreview)
  assert(!("anonymous" in draft))
  await p.click("#delivery-next")
  await p.waitForSelector("#private-url")
  assert.equal(await p.textContent("#private-url"),draft.link)
  assert(!await p.isVisible("#sent-card"))
  assert(!await p.isVisible("#retention"))
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  if(process.env.CAPTURE) await p.screenshot({path:"tmp/share"+width+".png",fullPage:true})
  await p.click("#edit-appearance")
  await p.check("#new-dark")
  assert(await p.isChecked(privatePreview ? "#new_visibility-private" : "#new_visibility-personal"))
  await p.check(privatePreview ? "#new_visibility-personal" : "#new_visibility-private")
  await p.click("#save-appearance")
  await p.waitForSelector("#link-actions:visible")
  let release
  const pause = new Promise(resolve => { release = resolve })
  await p.route("**/write/drafts/*",async route=>{await pause;await route.fallback()},{times:1})
  await p.reload({waitUntil:"domcontentloaded"})
  await p.waitForSelector("#opening-letter")
  assert(!await p.isVisible("#journey"))
  assert(!await p.isVisible("#name"))
  release()
  await p.waitForSelector("#private-url")
  assert(!await p.isVisible("#sent-card"))
  await p.click("#edit-appearance")
  await p.waitForSelector("#sent-card .sample-dark")
  assert(!await p.isVisible("#opening-letter"))
  assert.equal(await p.getAttribute("#sent-card","aria-label"),privatePreview ? "Jeff asked you for an apology." : "A private letter for you.")
  await p.route("**/write/drafts/*",route=>route.fulfill({status:404}),{times:1})
  await p.reload()
  await p.getByText(/This saved letter is unavailable/).waitFor()
  assert(!await p.isVisible("#name"))
  assert.deepEqual(errors,[])
  console.log(width,intent,"passed")
  await p.close()
}
;(async()=>{
  const browser=await chromium.launch({channel:"chrome"})
  try{
    for(const width of [1240,390,320]) for(const privatePreview of [false,true]) await check(browser,width,privatePreview)
  }finally{await browser.close()}
})()
