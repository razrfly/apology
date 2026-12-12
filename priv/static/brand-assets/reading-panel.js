import {badge, criteria, element, explanations, read} from "./readings.js"

const account = document.querySelector(".story-document")
const quote = account.querySelector("blockquote")
const excerpt = quote
const text = excerpt?.textContent || ""
const reading = read(location.pathname.split("/").filter(Boolean).pop(), text.trim())
const panel = element("section", "", "word-panel")
panel.id = "word-panel"
const heading = element("h4", "What the words say")
heading.append(badge(reading))
panel.append(heading, element("div", reading.note))

if (excerpt) {
  const highlights = []
  const rows = []
  const phrases = Object.entries(reading.marks).map(([key, phrase]) =>
    ({key, phrase, start:text.indexOf(phrase)})).sort((a,b) => a.start - b.start)
  // Walk original text nodes so full letters retain paragraphs and inline markup.
  const walker = document.createTreeWalker(excerpt, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) nodes.push(walker.currentNode)
  let offset = 0
  for (const node of nodes) {
    const end = offset + node.length
    for (const {key, phrase, start} of phrases.slice().reverse()) {
      if (start < offset || start + phrase.length > end) continue
      const part = node.splitText(start - offset)
      part.splitText(phrase.length)
      const mark = element("mark", phrase, "cue-" + key)
      part.replaceWith(mark)
      highlights[key] = mark
    }
    offset = end
  }
  excerpt.querySelector(".excerpt")?.classList.add("word-annotated")
  excerpt.classList.add("word-annotated")
  const group = element("div", "", "word-rows")
  criteria.forEach((label, i) => {
    const phrase = reading.marks[i]
    const row = element(phrase ? "button" : "div", "")
    row.title = explanations[i]
    row.append(element("b", label, phrase ? "cue cue-" + i : "unmarked"), element("span", phrase || "—"))
    if (phrase) {
      rows[i] = row
      row.setAttribute("aria-pressed", false)
      row.onclick = () => {
        const isolate = row.getAttribute("aria-pressed") !== "true"
        rows.forEach((button,j) => {
          button.setAttribute("aria-pressed", isolate && j === i)
          highlights[j].classList.toggle("muted", isolate && j !== i)
        })
      }
    }
    group.append(row)
  })
  const method = reading.reviewed ? "Editorial notes" : "Automatic phrase matches"
  panel.append(group, element("small", method + (excerpt.querySelector(".excerpt") ? " on the full letter." : " on the quoted text only.") + " A dash means no phrase was marked."))
}
const compare = element("a", "Compare " + reading.type.toLowerCase() + " stories →")
compare.href = "/famous?view=list&type=" + encodeURIComponent(reading.type.toLowerCase())
panel.append(compare)
const anchor = account.querySelector(".translation")?.closest("p") || quote || account.querySelector("p")
if (anchor) anchor.after(panel)
else account.append(panel)
