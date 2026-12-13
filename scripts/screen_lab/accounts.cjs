const {chromium} = require("playwright")
const {guard} = require("./guard.cjs")
const {openReader} = require("./reader.cjs")
const assert = require("node:assert/strict")
let stage = "setup"
async function check({tokens,base,id,invite}) {
  const browser = await chromium.launch()
  let blocked = false
  try {
    async function login(name) {
      stage = "sign-in page"
      const context = await browser.newContext({baseURL:base,serviceWorkers:"block",viewport:{width:390,height:844}})
      await guard(context,base,()=>{blocked=true})
      const page = await context.newPage()
      page.setDefaultTimeout(4500)
      const auth = await page.request.get("/write/auth?intent=letters")
      const csrf = (await auth.text()).match(/name="csrf-token" content="([^"]+)"/)[1]
      stage = "session"
      const res = await page.request.post("/write/session",{headers:{authorization:"Bearer "+tokens[name],"x-csrf-token":csrf}})
      assert.equal(res.status(),204)
      return page
    }
    const alex = await login("alex"), sam = await login("sam"), other = await login("other")
    const link = box => "/write?view=letters&box="+box+"&letter="+id
    stage = "save"
    await openReader(sam,invite)
    await sam.click("#save-start")
    await sam.click("#save-confirm")
    await sam.click("#saved-letter")
    await sam.waitForSelector("#reader #reply-start")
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
    await reply(sam,"conditional","You’ve replied to Alex")
    await alex.goto(link("sent"))
    await reply(alex,"agree","You’ve answered Sam")
    stage = "answer"
    await sam.goto(link("received"))
    await sam.getByText("Alex accepted your condition",{exact:true}).waitFor()
    stage = "preference"
    for(const enabled of [false,true]){
      await sam.locator("#reply-emails").setChecked(enabled)
      await sam.waitForSelector("#reply-emails:enabled")
      await sam.reload()
      assert.equal(await sam.isChecked("#reply-emails"),enabled)
    }
    stage = "logout"
    const {csrf} = await (await sam.request.get("/write/session")).json()
    assert.equal((await sam.request.delete("/write/session",{headers:{"x-csrf-token":csrf}})).status(),204)
    const result = await sam.request.get(link("received"),{maxRedirects:0})
    assert(result.headers().location.includes(id))
    assert.equal((await (await sam.request.get("/write/session")).json()).account,null)
    assert(!blocked)
  } finally {await browser.close()}
}
require("node:readline").createInterface({input:process.stdin}).once("line",line=>{
  check(JSON.parse(line)).then(()=>process.exit(0),()=>{console.log(stage);process.exit(1)})
})
