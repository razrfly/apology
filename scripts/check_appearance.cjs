// Local writer integration. Simulate delivery so these tests can never email a recipient.
const {chromium} = require("playwright")
const assert = require("node:assert/strict")

async function check(browser,width,anonymous) {
  const intent = anonymous ? "request" : "offer"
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
      if (anonymous) draft.sender="Anonymous"
    } else if(req.method()==="POST"){
      const body=req.postDataJSON()
      if(body.action==="appearance"){
        draft.email_style=body.email_style
        draft.share_name=body.share_name
        draft.revision++
      } else {
        Object.assign(draft,{link:"https://example.invalid/invite/demo",return_link:"/write?view=letters",email_version:0,status:anonymous?"delivered":"ready"})
      }
    }
    await route.fulfill({json:draft})
  })
  await p.goto("/write?intent="+intent)
  await p.fill("#letter_recipient","Alex")
  await p.click("#continue")
  assert(await p.isChecked("#personal"))
  await p.fill("#letter_message","A fictional letter for design review.")
  await p.fill("#letter_sender","Sam")
  if(anonymous) await p.check("#anonymous")
  await p.click("#preview-letter")
  assert.equal(await p.textContent("#signature"),anonymous?"Anonymous":"Sam")
  await p.click("#choose-delivery")
  if(anonymous){
    assert(!await p.isVisible("#share-name"))
    await p.check("#email-method")
    await p.fill("#letter_email","alex@example.invalid")
  } else await p.check("#share-name")
  await p.click("#ready")
  await p.waitForSelector("#delivery-next:visible")
  assert.equal(draft.anonymous,anonymous)
  await p.click("#delivery-next")
  await p.waitForSelector("#private-url")
  assert.equal(await p.textContent("#private-url"),draft.link)
  assert(!await p.isVisible("#sent-card"))
  assert(!await p.isVisible("#retention"))
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  if(process.env.CAPTURE) await p.screenshot({path:"tmp/share"+width+".png",fullPage:true})
  await p.click("#edit-appearance")
  await p.check("#new-dark")
  assert.equal(await p.isVisible("#new-name"),!anonymous)
  if (!anonymous) await p.uncheck("#new-name")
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
  assert.equal(await p.getAttribute("#sent-card","aria-label"),"A private letter for you.")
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
    for(const width of [1240,390,320]) for(const anonymous of [false,true]) await check(browser,width,anonymous)
  }finally{await browser.close()}
})()
