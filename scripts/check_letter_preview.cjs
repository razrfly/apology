// Run from the repository root with Wrangler's miniflare package on NODE_PATH.
const { Miniflare, Response } = require("miniflare")
const { readFileSync } = require("node:fs")
const assert = require("node:assert/strict")
const page = '<html><head><title>Thread</title></head><body><form id="create"><select name="kind"><option value="request">Request</option></select></form></body></html>'
const html = body => new Response(body, {headers: {"content-type": "text/html", "cache-control": "no-store"}})
const options = { compatibilityDate:"2026-01-25",
  modules: [
    {type: "ESModule", path: "cloudflare/worker.js"},
    {type: "ESModule", path: "cloudflare/production-ingress/campaign.mjs"}
  ],
  serviceBindings: {
    PHOENIX: req => req.headers.has("x-apolojee-invitation")
      ? html([req.method,req.url,req.headers.get("x-apolojee-invitation")].join(" "))
      : html(req.url.includes("/thread/card/") ? "per-invitation" : page),
    ASSETS: req => {
      assert.equal(req.url, "https://apolojee.com/brand-assets/share/thread.html")
      return html(readFileSync("priv/static/brand-assets/share/thread.html", "utf8"))
    }
  }
}
const { convertV4MiniflareOptions } = require("miniflare")
const worker = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(options) : options)
async function verify() {
  for (const [file, destination] of [["thread", "/brand/mockups/thread"], ["logo-studies", "/brand/logo/studies"]]) {
    const response = await worker.dispatchFetch("https://apolojee.com/branding/" + file + ".html", {redirect:"manual"})
    assert.equal(response.status, 301)
    assert.equal(response.headers.get("location"), "https://apolojee.com" + destination)
  }
  const opaque = "x".repeat(43)
  for (const method of ["GET","POST"]) {
    const old = await worker.dispatchFetch("https://apolojee.com/invite/"+opaque,{method})
    assert.equal(old.status,404)
    const response = await worker.dispatchFetch("https://apolojee.com/letter/"+opaque+"?source=test",{method})
    assert.equal(await response.text(),method+" https://apolojee.com/thread "+opaque)
  }
  const graceOptions = {...options, bindings:{INVITE_CUTOFF_UTC:"2099-01-01T00:00:00Z"}}
  const grace = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(graceOptions) : graceOptions)
  try {
    for (const method of ["GET","POST"]) {
      const result = await grace.dispatchFetch("https://apolojee.com/invite/"+opaque,{method})
      assert.equal(await result.text(),method+" https://apolojee.com/thread "+opaque)
    }
  } finally { await grace.dispose() }
  for (const extension of ["", "/image.png"]) {
    const response = await worker.dispatchFetch("https://apolojee.com/thread/card/11111111-2222-4333-8444-555555555555" + extension)
    assert.equal(await response.text(), "per-invitation")
  }
  for (const suffix of ["", "/"]) {
    const response = await worker.dispatchFetch("https://apolojee.com/thread" + suffix)
    assert.equal(response.headers.get("cache-control"), "no-store")
    const body = await response.text()
    assert.equal(body.match(/<title>/g)?.length, 1)
    assert.match(body, /property="og:image" content="https:\/\/apolojee.com\/brand-assets\/share\/thread-/)
    assert.doesNotMatch(body, /PrivateExample/)
  }
  for(const intent of ["offer","request"]){
    const r=await worker.dispatchFetch("https://apolojee.com/thread?intent="+intent+"&name=PrivateExample",{redirect:"manual"})
    assert.equal(r.status,302)
    assert.equal(r.headers.get("location"),"https://apolojee.com/write?intent="+intent)
  }
}
verify().finally(() => worker.dispose())
