const {chromium}=require("playwright")
const assert=require("node:assert/strict")
const {randomUUID,randomBytes}=require("node:crypto")

async function test(browser,kind,choice,width){
  const context=await browser.newContext({baseURL:"http://localhost:"+(process.env.PORT||4198),viewport:{width,height:820}})
  const p=await context.newPage()
  p.setDefaultTimeout(4500)
  const response=await context.request.put("/api/thread/"+randomUUID(),{
    headers:{Authorization:"Bearer "+randomBytes(32).toString("base64url"),Accept:"application/json"},
    data:{sender_name:"Sam",recipient_name:"Alex",kind,message:"I missed our call. I wanted to talk about it."}
  })
  assert.equal(response.status(),200)
  const {invite}=await response.json()
  let writes=0
  p.on("request",r=>{if(r.method()==="POST"&&r.url().includes("/api/thread/"))writes++})
  await p.goto("/invite/"+invite)
  assert(!await p.isVisible("#reader"))
  await p.click("#open-letter")
  await p.waitForSelector("#save-start")
  assert(await p.isVisible("[role=log]"))
  await p.click("#reply-start")
  assert.equal(await p.locator(".choice").count(),3)
  await p.click('[data-choice="'+choice+'"]')
  if(!["decline","accept"].includes(choice)){
    await p.click("#review-reply")
    assert(await p.isVisible("#compose"))
    await p.fill("[name=note]","I am sorry.")
  }
  if(choice==="conditional")await p.fill("[name=condition]","Please call first.")
  await p.click("#review-reply")
  await p.click("#review [data-panel=compose]")
  await p.click("#review-reply")
  await p.click("#review [data-panel=reader]")
  assert.equal(writes,0)
  await p.click("#reply-start")
  await p.click('[data-choice="'+choice+'"]')
  await p.click("#review-reply")
  await p.click("#review button[type=submit]")
  await p.waitForSelector("#reader .message")
  assert.equal(writes,1)
  await p.click("#close-letter")
  await p.click("#open-letter")
  await p.waitForSelector("#reader .message")
  assert(!await p.isVisible("#reply-start"))
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  console.log(kind,choice,width,"passed")
  await context.close()
}
;(async()=>{
  const browser=await chromium.launch({channel:"chrome"})
  try{
    for(const [kind,choices] of Object.entries({offer:["accept","reciprocal","decline"],request:["reply","conditional","decline"]})){
      for(const [i,choice] of choices.entries())await test(browser,kind,choice,[320,390,1240][i])
    }
  }finally{await browser.close()}
})()
