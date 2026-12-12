const root = document.querySelector(".archive")
const mode = new URLSearchParams(location.search).get("portraits")
const options = {off: "Current", compact: "Byline", feature: "Feature", pair: "Paired"}
const base = new URL("./", import.meta.url)
const style = document.createElement("link")
style.rel = "stylesheet"
style.href = new URL("study.css", base)
document.head.append(style)

function node(tag, label, cls) {
  const item = document.createElement(tag)
  if (label) item.textContent = label
  if (cls) item.className = cls
  return item
}
function link(text, href) {
  const a = node("a", text)
  a.href = href
  return a
}

const choices = node("div", "", "portrait-options")
choices.setAttribute("role", "group")
choices.setAttribute("aria-label", "Compare portrait layouts")
for (const [id, label] of Object.entries(options)) {
  const a = link(label, "?portraits=" + id)
  if (mode === id) a.setAttribute("aria-current", "page")
  choices.append(a)
}
root.prepend(choices)
for (const a of root.querySelectorAll('a[href^="/famous-apologies"]')) {
  a.search = "?portraits=" + mode
}

const groups = {
  "Sarah Palin and her family": ["Sarah Palin"],
  "Ariadna Gutiérrez and Pia Wurtzbach": ["Ariadna Gutiérrez", "Pia Wurtzbach"],
  "Britney Spears and Janet Jackson": ["Britney Spears", "Janet Jackson"]
}
const used = new Set()

function illustrate(story, target, people) {
  const sender = story.querySelector(".sender").textContent
  const recipient = story.querySelector(".recipient").textContent
  const names = [sender, ...(groups[recipient] || [recipient])].filter(name => people[name])
  if (!names.length) return
  const strip = node("div", "", "portrait-strip")
  for (const name of mode === "pair" ? names : names.slice(0, 1)) {
    const person = people[name]
    const frame = node("div", "", "portrait-frame")
    const photo = document.createElement("img")
    photo.alt = name
    photo.src = new URL(person.file, base)
    photo.style.objectPosition = person.position
    photo.loading = target.closest(".shelf") ? "lazy" : "eager"
    photo.addEventListener("error", () => {
      frame.remove()
      if (!strip.children.length) strip.remove()
    })
    frame.append(photo)
    if (mode !== "compact" || name !== sender) {
      frame.append(node("span", name === sender ? name : "To " + name))
    }
    strip.append(frame)
    used.add(name)
  }
  const heading = target.querySelector("h2")
  if (mode === "compact" && heading && names[0] === sender) {
    const row = node("div", "", "portrait-byline")
    heading.before(row)
    row.append(strip, heading)
  } else if (target.matches(".story-intro")) {
    target.querySelector("small").after(strip)
  } else {
    target.prepend(strip)
  }
}

async function render() {
  const response = await fetch(new URL("people.json", base))
  if (!response.ok) return
  const people = await response.json()
  root.dataset.portraits = mode
  const intro = root.querySelector(".story-intro")
  if (intro) {
    illustrate(intro, intro, people)
  } else {
    for (const card of root.querySelectorAll(".shelf a, .lead-story")) {
      const slug = card.pathname.split("/").pop()
      const story = root.querySelector('[data-slug="' + slug + '"]')
      if (story) illustrate(story, card, people)
    }
  }
  const credits = node("details", "", "portrait-credits")
  credits.append(node("summary", "Portrait credits"))
  credits.append(node("div", "Wikimedia Commons · WebP copies, cropped for display. Monochrome versions and crops retain the linked license."))
  for (const name of [...used].sort()) {
    const person = people[name]
    const line = node("div")
    line.append(link(name, person.source), " · " + person.credit + " · ", link(person.license, person.licenseUrl))
    credits.append(line)
  }
  if (intro) intro.append(credits)
  else root.append(credits)
}

if (["compact", "feature", "pair"].includes(mode)) render()
