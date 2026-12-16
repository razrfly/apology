// Run from the repository root. Route real request bodies through both Workers
// with an in-memory origin and synthetic credentials only.
const assert = require("node:assert/strict")

async function verify() {
  const edge = (await import("../cloudflare/worker.js")).default
  const ingress = (await import("../cloudflare/production-ingress/worker.js")).default
  const id = "11111111-2222-4333-8444-555555555555"
  const root = "https://apolojee.com"
  const photos = root + "/api/thread/" + id + "/photos/"
  const send = request => edge.fetch(request, {
    PHOENIX: {fetch: req => ingress.fetch(req,{MINI:{fetch: origin => origin}})}
  })
  for (const headers of [{Authorization:"Bearer example"},{Cookie:"session=example"}]) {
    const forwarded = await send(new Request(photos+"1",{headers}))
    assert.equal(new URL(forwarded.url).pathname,"/api/thread/"+id+"/photos/1")
    for (const [k,v] of Object.entries(headers)) assert.equal(forwarded.headers.get(k),v)
  }
  assert.equal((await send(new Request(photos+"4"))).status,404)
  const url = root + "/write/drafts/" + id
  const body = new FormData()
  body.append("revision","1")
  for (let i=0;i<3;i++) body.append("photos[]",new Blob([new Uint8Array(10000000)],{type:"image/jpeg"}),"photo")
  const req = new Request(url,{method:"POST",body})
  const bytes = await req.arrayBuffer()
  req.headers.set("content-length",String(bytes.byteLength))
  req.headers.set("CF-Connecting-IP","192.0.2.1")
  req.headers.set("X-Apolojee-Photo-IP","192.0.2.2")
  const forwarded = await send(new Request(url,{method:"POST",body:bytes,headers:req.headers}))
  assert.equal(forwarded.headers.get("X-Apolojee-Photo-IP"),"192.0.2.1")
  assert.equal((await forwarded.arrayBuffer()).byteLength,bytes.byteLength)
  for(const size of [null,"32000001"]) {
    if(size) req.headers.set("content-length",size)
    else req.headers.delete("content-length")
    assert.equal((await send(new Request(url,{method:"POST",headers:req.headers}))).status,413)
  }
}
verify().catch(e=>{console.error(e.message);process.exitCode=1})
