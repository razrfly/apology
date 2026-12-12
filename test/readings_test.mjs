import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {read, types} from "../priv/static/brand-assets/readings.js"

test("uncertain harm and discretionary forgiveness are different", () => {
  assert.equal(read("", "I apologize if I offended anyone.").type, "Conditional")
  assert.equal(read("", "Forgive me, if you can.").type, "Pardon")
  assert.equal(read("", "I have already apologised to Oscar…").type, "Apology mentioned")
  assert.equal(read("", "Je suis désolé pour ce penalty.").type, "Direct")
  assert.equal(read("", "").type, "Summary only")
  assert.equal(read("lincoln-to-grant", "Edited wording").type, "Unclassified")
})

function excerpt(body) {
  const match = body.match(/class="excerpt">([^<]+)/) || body.match(/<blockquote[^>]*>(.*?)<\/blockquote>/s)
  return (match?.[1] || "").trim().replaceAll("&#39;", "'").replaceAll("&amp;", "&")
}

test("all story pages share the archive evidence and highlights preserve the wording", () => {
  const root = new URL("../priv/static/", import.meta.url)
  const html = readFileSync(new URL("brand-entry-archive.html", root), "utf8")
  const stories = [...html.matchAll(/<article hidden .*?data-slug="([^"]+)"[^>]*>(.*?)<\/article>/gs)]
  assert.ok(stories.length >= 500)
  let reviewed = 0
  for (const [,slug,body] of stories) {
    const text = excerpt(body)
    assert.equal(excerpt(readFileSync(new URL("stories/" + slug + ".html", root), "utf8")), text, slug)
    const result = read(slug, text)
    if (result.reviewed) reviewed++
    assert.ok(Object.hasOwn(types, result.type))
    const phrases = Object.values(result.marks).sort((a,b) => text.indexOf(a) - text.indexOf(b))
    let end = 0
    for (const phrase of phrases) {
      assert.ok(text.indexOf(phrase) >= end, slug)
      end = text.indexOf(phrase) + phrase.length
    }
  }
  assert.ok(reviewed >= 12)
})
