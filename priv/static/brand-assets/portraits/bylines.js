const groups = {
  "the Hon. Augusta Leigh": ["the Hon. Augusta Byron"],
  "T.H. Huxley": ["Thomas Henry Huxley"],
  "Sarah Palin and her family": ["Sarah Palin"],
  "Ariadna Gutiérrez and Pia Wurtzbach": ["Ariadna Gutiérrez", "Pia Wurtzbach"],
  "Britney Spears and Janet Jackson": ["Britney Spears", "Janet Jackson"]
}

const base = new URL("./", import.meta.url)
const used = new Set()

function link(text, href) {
  const a = document.createElement("a")
  a.textContent = text
  a.href = href
  return a
}

function portraits(label, people, lazy) {
  const names = (groups[label] || [label]).filter(name => people[name])
  if (!names.length) return null
  const stack = document.createElement("span")
  stack.className = "byline-photos"
  for (const name of names) {
    const person = people[name]
    const img = document.createElement("img")
    img.alt = ""
    img.title = name
    img.width = img.height = 64
    img.style.objectPosition = person.position
    img.loading = lazy ? "lazy" : "eager"
    img.src = new URL("thumbs/" + person.file, base)
    img.onerror = () => {
      img.remove()
      if (!stack.childElementCount) stack.remove()
    }
    stack.append(img)
    used.add(name)
  }
  return stack
}

function illustrate(story, target, people) {
  const card = target.matches(".shelf a")
  const sender = story.querySelector(".sender").textContent
  const recipient = story.querySelector(".recipient").textContent
  const from = portraits(sender, people, card)
  const to = portraits(recipient, people, card)
  if (!from && !to) return

  if (target === story) {
    const heading = story.querySelector("h2")
    heading.classList.add("story-byline")
    if (from) heading.querySelector(".sender").prepend(from)
    if (to) heading.querySelector(".recipient").prepend(to)
  } else if (card) {
    const heading = target.querySelector("h2")
    const destination = heading.nextElementSibling
    heading.classList.add("card-person")
    destination.classList.add("card-person")
    if (from) heading.prepend(from)
    if (to) destination.prepend(to)
  } else {
    const lead = document.createElement("span")
    lead.className = "lead-photos"
    if (from) lead.append(from)
    if (to) lead.append(to)
    target.prepend(lead)
  }
}

function credits(people) {
  const details = document.createElement("details")
  details.className = "portrait-credits"
  const title = document.createElement("summary")
  title.textContent = "Portrait credits"
  details.append(title, "Images from Wikimedia Commons. Cropped and converted to monochrome under the licenses below.")
  for (const name of [...used].sort()) {
    const person = people[name]
    const line = document.createElement("div")
    line.append(link(name, person.source), " · " + person.credit + " · ", link(person.license, person.licenseUrl))
    details.append(line)
  }
  return details
}

async function render() {
  const root = document.querySelector(".archive")
  const response = await fetch(new URL("people.json", base))
  if (!response.ok) return
  const people = await response.json()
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
  if (used.size) (intro || root).append(credits(people))
}

render().catch(error => console.warn("Portraits unavailable", error))
