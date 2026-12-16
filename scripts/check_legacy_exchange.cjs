// Run from the repository root with Wrangler's miniflare package on NODE_PATH.
const { Miniflare, convertV4MiniflareOptions } = require("miniflare")
const { readFileSync } = require("node:fs")
const { createHash } = require("node:crypto")
const assert = require("node:assert/strict")
const options = { compatibilityDate: "2026-01-25", modules: [
    {type: "ESModule", path: "cloudflare/worker.js"},
    {type: "ESModule", path: "cloudflare/production-ingress/campaign.mjs"}
  ], d1Databases: ["DB"] }
const hash = value => createHash("sha256").update(value).digest("hex")

async function verify(worker) {
  const db = await worker.getD1Database("DB")
  await db.prepare(readFileSync("cloudflare/schema.sql","utf8").split(";")[0]).run()
  const id = "a".repeat(32), sender = "b".repeat(64)
  const recipient = hash("apolojee-invite-v1/" + sender)
  const data = {kind:"request",from:"Alex",to:"Sam",message:"Can we talk?"}
  const expires = Date.now() + 60000
  const send = (method, key, body) => worker.dispatchFetch("https://apolojee.com/api/exchange/" + id, {
    method, headers: {authorization:"Bearer " + key, "content-type":"application/json"},
    body: JSON.stringify(body)
  })
  assert.equal((await send("PUT", sender, data)).status, 404)
  assert.equal(await db.prepare("SELECT count(*) AS n FROM exchanges").first("n"), 0)
  await db.prepare("INSERT INTO exchanges VALUES (?,?,?,?,0,?)")
    .bind(id,hash(sender),hash(recipient),expires,JSON.stringify(data)).run()
  assert.deepEqual(await (await send("PUT", sender, {...data,message:"Changed"})).json(),
    {role:"sender", data, revision:0, expires, invite:recipient})
  assert.equal((await (await send("GET",recipient)).json()).role,"recipient")
  assert.equal((await send("POST",recipient,{choice:"conditional",note:"Yes",condition:"Talk first"})).status,200)
  assert.equal((await send("POST",sender,{choice:"agree",note:""})).status,200)
  assert.equal((await (await send("GET",recipient)).json()).revision,2)
  await db.prepare("UPDATE exchanges SET expires=0").run()
  assert.equal((await send("PUT",sender,data)).status,404)
  assert.equal((await send("GET",recipient)).status,404)
  console.log("Legacy D1 creation, retries, replies and expiry passed")
}

const worker = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(options) : options)
verify(worker).finally(() => worker.dispose())
