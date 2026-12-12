import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {assess, read, types} from "../priv/static/brand-assets/readings.js"

test("uncertain harm and discretionary forgiveness are different", () => {
  assert.equal(read("", "I apologize if I offended anyone.").type, "Conditional")
  assert.equal(read("", "Forgive me, if you can.").type, "Pardon")
  assert.equal(read("", "I have already apologised to Oscar…").type, "Apology mentioned")
  assert.equal(read("", "Je suis désolé pour ce penalty.").type, "Direct")
  assert.equal(read("", "").type, "Summary only")
  assert.equal(read("lincoln-to-grant", "Edited wording").type, "Unclassified")
})

function excerpt(body) {
  const match = body.match(/<blockquote[^>]*>(.*?)<\/blockquote>/s)
  return (match?.[1] || "").replace(/<[^>]+>/g, "").trim().replaceAll("&#39;", "'").replaceAll("&amp;", "&")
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

test("the full letter supplies context across paragraphs", () => {
  const text = excerpt(readFileSync(new URL("../priv/static/stories/lincoln-to-grant.html", import.meta.url), "utf8"))
  const result = assess(text, "lincoln-to-grant")
  assert.match(result.marks[0], /join Gen. Banks/)
  assert.equal(result.marks[2], "I was wrong")
  assert.equal(result.features[1].state, "unclear")
  for (const f of result.features.filter(f => f.state === "present")) {
    assert.equal(text.slice(f.start, f.end), f.phrase)
  }
})

test("draft examples from issue 35 preserve the scope of conditions", () => {
  const sample = "I’m sorry I missed our call. That was my mistake. You waited half an hour. I can call tonight if that suits you."
  const result = assess(sample)
  assert.equal(result.type, "Direct")
  assert.deepEqual(Object.keys(result.marks), ["0","1","2","3","4"])
  assert.equal(assess(sample + " Next time I’ll set a reminder.").features[5].state, "present")
  assert.equal(assess("I’ll apologize if you apologize first.").type, "Contingent")
  assert.equal(assess("If my call woke you, I’m sorry.").type, "Conditional")
  assert.equal(assess("I’m sorry for your loss.").type, "Courtesy")
  assert.equal(assess("I’m not sorry.").marks[1], undefined)
  assert.equal(assess("It was not my fault.").marks[2], undefined)
  assert.equal(assess("Forgive me for not having replied.").marks[0], "not having replied")
  assert.equal(assess("I will spend my life trying to make this better.").marks[4], undefined)
})

test("every research passage appears in a sourced and reviewed edge case", () => {
  const cases = JSON.parse(readFileSync(new URL("./reading_edge_cases.json", import.meta.url), "utf8"))
  const html = readFileSync(new URL("../priv/static/brand-entry-archive.html", import.meta.url), "utf8")
  const entries = [...html.matchAll(/<article hidden data-story="[^"]+" data-slug="([^"]+)" data-categories="edge [^"]+">(.*?)<\/article>/gs)]
  for (const {text, source, name} of cases) {
    const matches = entries.filter(([, , body]) => excerpt(body).includes(text) && body.includes(source))
    assert.equal(matches.length, 1, name)
    const [,slug,body] = matches[0]
    const reading = read(slug, excerpt(body))
    assert.ok(reading.reviewed, slug)
    if (slug.startsWith("conor-")) assert.equal(reading.type, "Refusal")
    if (slug.startsWith("apple-")) assert.equal(reading.type, "Correction")
    if (slug.startsWith("maciej-")) assert.equal(reading.type, "Conditional")
    if (slug.startsWith("lizzo-")) assert.ok(reading.marks[4])
  }
})
