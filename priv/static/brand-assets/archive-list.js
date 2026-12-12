import {badge, criteria, element, explanations, read, types} from "./readings.js"

const columns = ["Person", "Year", "Type", ...criteria]
const keys = columns.map(label => label.toLowerCase())

function selector(label, choices) {
  const select = document.createElement("select")
  select.setAttribute("aria-label", label)
  select.add(new Option(label, ""))
  for (const choice of choices) select.add(new Option(choice, choice.toLowerCase()))
  return select
}

function rowFor(item) {
  const row = document.createElement("tr")
  const person = row.insertCell()
  const link = element("a", item.name)
  link.href = item.card.href
  link.append(element("small", item.title))
  person.append(link)
  row.insertCell().textContent = item.year
  row.insertCell().append(badge(item.reading))
  criteria.forEach((label, i) => {
    const phrase = item.reading.marks[i]
    const cell = row.insertCell()
    cell.title = phrase || "No marked phrase"
    cell.setAttribute("aria-label", label + " · " + cell.title)
    cell.append(element("b", phrase ? "✓" : "—", phrase ? "cue cue-" + i : "unmarked"))
  })
  return row
}

export function setup(catalog, cards, filter) {
  const shelf = catalog.querySelector(".shelf")
  for (const item of cards) {
    const quote = item.story.querySelector(".excerpt") || item.story.querySelector("blockquote")
    const text = item.story.querySelector("blockquote")?.textContent.trim() || ""
    item.name = item.story.querySelector(".sender").textContent
    item.reading = read(item.story.dataset.slug, text)
    const title = item.card.querySelector("strong")
    if (text) {
      const excerpt = element("div", "“" + quote.textContent.trim() + "”", "word-excerpt")
      excerpt.lang = item.language
      title.before(excerpt)
    }
    const labels = element("div", "", "word-labels")
    labels.append(badge(item.reading))
    for (const key of Object.keys(item.reading.marks)) {
      labels.append(element("b", criteria[key], "cue cue-" + key))
    }
    title.before(labels)
  }

  const controls = element("div", "", "word-controls")
  const type = selector("All types", Object.keys(types))
  const signal = selector("Any evidence", criteria)
  type.onchange = signal.onchange = filter
  const toggle = element("div", "", "word-toggle")
  controls.append(type, signal, toggle)
  const hint = element("small", "Labels combine phrase matches and editorial notes. They describe the available quoted text only.")
  catalog.querySelector(".results").before(controls, hint)

  let list = false, sort = "", reverse = false
  for (const label of ["Cards","List"]) {
    const button = element("button", label)
    button.id = "view-" + label.toLowerCase()
    button.onclick = () => {
      list = label === "List"
      filter()
    }
    toggle.append(button)
  }

  const wrapper = element("div", "", "word-comparison")
  wrapper.tabIndex = 0
  const table = document.createElement("table")
  table.createCaption().textContent = "Select a column to sort. ✓ marks a phrase. A dash means no phrase was marked."
  const header = table.createTHead().insertRow()
  const body = table.createTBody()
  columns.forEach((label, i) => {
    const cell = document.createElement("th")
    cell.scope = "col"
    const button = element("button", label)
    button.title = explanations[i - 3] || "Sort by " + label
    button.onclick = () => {
      reverse = sort === keys[i] ? !reverse : i >= 3
      sort = keys[i]
      filter()
    }
    cell.append(button)
    header.append(cell)
  })
  wrapper.append(table)
  shelf.after(wrapper)

  function compare(a,b) {
    const index = keys.indexOf(sort)
    const direction = reverse ? -1 : 1
    if (index === 0) return direction * a.name.localeCompare(b.name)
    if (index === 1) return direction * (a.year - b.year)
    if (a.quoted !== b.quoted) return a.quoted ? -1 : 1
    if (index === 2) return direction * a.reading.type.localeCompare(b.reading.type)
    return direction * (Number(Boolean(a.reading.marks[index-3])) - Number(Boolean(b.reading.marks[index-3])))
  }

  return {
    active: () => type.value || signal.value || (list && sort),
    list: () => list,
    matches: item => (!type.value || item.reading.type.toLowerCase() === type.value) &&
      (!signal.value || item.reading.marks[keys.indexOf(signal.value)-3]),
    params: () => ({view:list ? "list" : "", type:type.value, evidence:signal.value,
      sort:list ? sort : "", dir:list && reverse ? "desc" : ""}),
    restore(params) {
      list = params.get("view") === "list"
      type.value = params.get("type") || ""
      signal.value = params.get("evidence") || ""
      if (!type.value) type.selectedIndex = 0
      if (!signal.value) signal.selectedIndex = 0
      sort = keys.includes(params.get("sort")) ? params.get("sort") : ""
      reverse = Boolean(sort && params.get("dir") === "desc")
    },
    clear() {
      type.value = signal.value = sort = ""
      reverse = false
    },
    render(count) {
      shelf.hidden = list
      wrapper.hidden = !list || !count
      toggle.firstChild.setAttribute("aria-pressed", !list)
      toggle.lastChild.setAttribute("aria-pressed", list)
      if (!list) return
      Array.from(header.cells).forEach((cell, i) => {
        if (sort === keys[i]) cell.setAttribute("aria-sort", reverse ? "descending" : "ascending")
        else cell.removeAttribute("aria-sort")
      })
      const rows = cards.filter(item => !item.card.hidden)
      if (sort) rows.sort(compare)
      body.replaceChildren(...rows.map(item => item.row ||= rowFor(item)))
    }
  }
}
