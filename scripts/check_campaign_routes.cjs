// In-memory Worker bindings. Never contact an external service.
const assert = require("node:assert/strict")
const root = "https://apolojee.com"
const uuid = "11111111-2222-4333-8444-555555555555"
const draft = "/campaigns/drafts/draft-" + uuid
const art = "/i/example/art/" + uuid
const upgrade = {origin:root, Upgrade:"websocket"}

async function verify() {
  const edge = (await import("../cloudflare/worker.js")).default
  const ingress = (await import("../cloudflare/production-ingress/worker.js")).default
  for (const worker of [edge,ingress]) {
    for (const path of ["/campaigns","/i/example","/live/longpoll","/live/websocket"]) {
      const result = await worker.fetch(new Request(root+path),{})
      assert.equal(result.status,404)
      assert.match(result.headers.get("cache-control"),/no-store/)
    }
  }
  let forwarded = 0
  const origin = {async fetch(req) {
    forwarded++
    assert.equal(new URL(req.url).origin, "http://apolojee.com")
    assert.equal(req.headers.get("cookie"), "example=fiction")
    if (req.method === "POST") assert.equal(await req.text(), "_csrf_token=fiction")
    return new Response(null,{status:302, headers:{location:"/campaigns", "set-cookie":"example=next"}})
  }}
  const send = (method,path,opts={}) => {
    const headers = {origin:root, cookie:"example=fiction", ...opts.headers}
    const req = new Request((opts.host || root) + path, {method,headers,
      body:method === "POST" ? "_csrf_token=fiction" : undefined})
    const inner = {PUBLIC_CAMPAIGNS:opts.inner ?? "1", MINI:origin}
    if (opts.direct) return ingress.fetch(req,inner)
    return edge.fetch(req,{PUBLIC_CAMPAIGNS:opts.outer ?? "1",PHOENIX:{fetch:r=>ingress.fetch(r,inner)}})
  }
  for(const path of ["/campaigns","/campaigns/new","/campaigns/sign-in?slug=example",
    "/campaigns/return","/campaigns/drafts",draft,"/i/example",art+"/small",art+"/large","/live/longpoll"]) {
    const response = await send("GET",path)
    assert.equal(response.status,302)
    assert.equal(response.headers.get("location"),"/campaigns")
    assert.equal(response.headers.get("set-cookie"),"example=next")
    assert.match(response.headers.get("cache-control"),/no-store/)
  }
  for(const [method,path] of [["POST","/campaigns/drafts"],["POST",draft],["PUT",draft],["DELETE",draft],
    ["POST","/live/longpoll"],["GET","/live/websocket"]]) {
    assert.equal((await send(method,path, {headers:path.endsWith("websocket") ? upgrade : {}})).status,302)
  }
  const count = forwarded
  for(const direct of [false,true]){
    for (const [method,path,opts] of [
      ["GET","/campaigns",{host:"https://www.apolojee.com"}],["GET","/i/example",{inner:"0"}],
      ["POST","/i/example"],["GET","/i/draft-"+uuid],["POST","/i/anthropic/login"],
      ["POST","/i/anthropic/logout"],["GET","/campaigns/drafts/other"],["POST",art+"/small"],
      ["PUT","/campaigns/new"],["GET","/live/websocket"],["GET","/live/websocket",{headers:{...upgrade,origin:"https://example.invalid"}}],
      ["GET","/live/other"],["POST",draft,{headers:{origin:"null"}}],["DELETE","/campaigns/drafts"],
      ["PUT","/api/fixtures/letters/"+uuid]
    ]) assert.equal((await send(method,path,{direct,...opts})).status,404,method+" "+path)
  }
  assert.equal((await send("GET","/campaigns",{outer:"0"})).status,404)
  assert.equal(forwarded,count)
  console.log("Both campaign route policies passed")
}
verify().catch(error=>{console.error(error);process.exitCode=1})
