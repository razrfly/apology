// node scripts/audit_readings.mjs > readings.jsonl
import {readFileSync, readdirSync} from "node:fs"
import {createHash} from "node:crypto"
import assert from "node:assert/strict"
import {assess, criteria, version} from "../priv/static/brand-assets/readings.js"

const root = new URL("../priv/static/", import.meta.url)
const load = path => readFileSync(new URL(path, root), "utf8")
const archive = load("brand-entry-archive.html")
const files = new Set(readdirSync(new URL("stories/", root)).filter(name => name.endsWith(".html")))
const tally = {version, stories:0, summaries:0, editorial:0, marks:{}, criteria:Object.fromEntries(criteria.map(c => [c,0]))}

function source(html) {
  const quotes = [...html.matchAll(/<blockquote[^>]*>(.*?)<\/blockquote>/gs)]
  assert.ok(quotes.length <= 1, "Review extraction for multiple quotations")
  return (quotes[0]?.[1] || "").replace(/<[^>]+>/g, "").replaceAll("&#39;", "'")
    .replaceAll("&quot;", '"').replaceAll("&amp;", "&").trim()
}

for (const [,slug,body] of archive.matchAll(/<article hidden .*?data-slug="([^"]+)"[^>]*>(.*?)<\/article>/gs)) {
  assert.ok(files.delete(slug + ".html"), "Missing or duplicate story " + slug)
  const text = source(body)
  assert.equal(source(load("stories/" + slug + ".html")), text, slug)
  const {features, type, reviewed} = assess(text, slug)
  const evidence = features.filter(f => f.state === "present")
  tally.stories++
  if (!text) tally.summaries++
  if (reviewed) tally.editorial++
  tally.marks[evidence.length] = (tally.marks[evidence.length] || 0) + 1
  let end = 0
  for (const f of evidence.sort((a,b) => a.start-b.start)) {
    assert.ok(f.start >= end && text.slice(f.start, f.end) === f.phrase, slug)
    end = f.end
    tally.criteria[f.name]++
  }
  const hash = createHash("sha256").update(text).digest("hex")
  const scope = !text ? "summary" : body.includes("<h3>Full letter</h3>") ? "full letter" : "quotation"
  console.log(JSON.stringify({version,slug,scope,hash,type,reviewed,features}))
}
if (files.size) console.error("Unindexed story files excluded", [...files])
assert.ok(tally.stories > 0)
console.error(tally)
