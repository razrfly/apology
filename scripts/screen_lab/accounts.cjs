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
    const cindy = await login("cindy"), jeff = await login("jeff"), other = await login("other")
    const link = box => "/write?view=letters&box="+box+"&letter="+id
    stage = "save"
    await openReader(jeff,invite)
    await jeff.click("#save-start")
    await jeff.click("#save-confirm")
    await jeff.click("#saved-letter")
    await jeff.waitForSelector("#reader #reply-start")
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
    stage = "preference"
    for(const enabled of [false,true]){
      await jeff.locator("#reply-emails").setChecked(enabled)
      await jeff.waitForSelector("#reply-emails:enabled")
      await jeff.reload()
      assert.equal(await jeff.isChecked("#reply-emails"),enabled)
    }
    stage = "logout"
    const {csrf} = await (await jeff.request.get("/write/session")).json()
    assert.equal((await jeff.request.delete("/write/session",{headers:{"x-csrf-token":csrf}})).status(),204)
    const result = await jeff.request.get(link("received"),{maxRedirects:0})
    assert(result.headers().location.includes(id))
    assert.equal((await (await jeff.request.get("/write/session")).json()).account,null)
    assert(!blocked)
  } finally {await browser.close()}
}
require("node:readline").createInterface({input:process.stdin}).once("line",line=>{
  check(JSON.parse(line)).then(()=>process.exit(0),()=>{console.log(stage);process.exit(1)})
})
