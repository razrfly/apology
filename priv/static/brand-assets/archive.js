const catalog = document.querySelector("#catalog")
const stories = [...document.querySelectorAll("[data-story]")]
const shelf = catalog.querySelector(".shelf")
const template = catalog.querySelector("#card")
const featured = catalog.querySelector(".lead-story")
const categories = new Map([
  ["", "All"],
  ["edge", "Edge cases"],
  ["love", "Love letters"],
  ["billionaires", "Billionaires"],
  ["polish", "Polish voices"],
  ["family", "Family letters"],
  ["art", "Visual artists"],
  ["creators", "Influencers"],
  ["writers", "Writers"],
  ["philosophy", "Philosophers"],
  ["music", "Musicians"],
  ["screen", "Film & TV"],
  ["sport", "Athletes"],
  ["science", "Scientists"],
  ["leaders", "Politics & royalty"],
  ["business", "Business leaders"],
  ["brands", "Brands"],
  ["tech", "Technology"],
  ["composers", "Composers"],
  ["poets", "Poets"],
  ["royalty", "Royalty"],
  ["football", "Football"],
  ["tennis", "Tennis"],
  ["racing", "Motorsport"],
  ["public", "Public life"]
])

function normalize(text) {
  return text.toLowerCase().replaceAll("ł", "l").normalize("NFD").replace(/\p{M}/gu, "").replace(/[’']/g, "")
}

const cards = stories.map(story => {
  const card = template.content.firstElementChild.cloneNode(true)
  const year = Number(story.querySelector(".year").textContent)
  const title = story.querySelector("h1").textContent
  card.href = "/famous/" + story.dataset.slug
  const era = year < 1800 ? "early" : year < 1900 ? "1800s" : year < 2000 ? "1900s" : "modern"
  const tags = story.dataset.categories.split(" ")
  const recorded = Boolean(story.querySelector(".recording"))
  const quote = story.querySelector("blockquote, .excerpt")
  const quoted = Boolean(quote)
  const language = quote ? quote.lang || "en" : ""
  card.querySelector("small").textContent = year + " · " + story.querySelector(".medium").textContent
  card.querySelector("h2").textContent = story.querySelector(".sender").textContent
  card.querySelector("span").textContent = "to " + story.querySelector(".recipient").textContent
  card.querySelector("strong").textContent = title + " ↗"
  const topic = document.createElement("small")
  topic.className = "topic"
  topic.textContent = categories.get(tags.includes("love") ? "love" : tags[0])
  if (recorded) {
    const badge = document.createElement("span")
    badge.className = "video-badge"
    badge.textContent = "▶ Video"
    topic.append(badge)
  }
  card.prepend(topic)
  shelf.append(card)

  if (card.pathname === featured.pathname) {
    featured.querySelector("span").textContent = story.querySelector("h2").textContent + " · " + year
    featured.querySelector("blockquote").textContent = "“" + story.querySelector(".excerpt").textContent + "”"
  }

  const topics = tags.map(tag => categories.get(tag)).join(" ")
  return {card, story, title, year, tags, era, quoted, recorded, language, text: normalize(story.textContent + " " + topics)}
})

const search = catalog.querySelector("#story-search")
const languageFilter = catalog.querySelector("#language")
const period = catalog.querySelector("#era")
const words = catalog.querySelector("#quoted")
const videos = catalog.querySelector("#recorded")
const clear = catalog.querySelector("#clear")
const results = catalog.querySelector("#result-count")
const buttons = catalog.querySelector("#categories")
let comparison
let category = ""

for (const [key, label] of categories) {
  const count = key ? cards.filter(item => item.tags.includes(key)).length : cards.length
  if (!count) continue
  const button = document.createElement("button")
  button.id = "category-" + (key || "all")
  button.value = key
  button.textContent = label
  const total = document.createElement("span")
  total.textContent = " " + count
  button.append(total)
  button.onclick = () => {
    category = key
    filter()
  }
  buttons.append(button)
}

function filter() {
  const query = search.value.trim()
  const terms = normalize(query).split(/\s+/)
  for (const button of buttons.children) {
    button.setAttribute("aria-pressed", button.value === category)
  }
  let count = 0
  for (const item of cards) {
    item.card.hidden = Boolean(
      (comparison && !comparison.matches(item)) ||
      (category && !item.tags.includes(category)) ||
      (period.value && item.era !== period.value) ||
      (languageFilter.value && item.language !== languageFilter.value) ||
      (words.checked && !item.quoted) ||
      (videos.checked && !item.recorded) ||
      !terms.every(term => item.text.includes(term))
    )
    if (!item.card.hidden) count++
  }
  results.textContent = count + (count === 1 ? " story" : " stories")
  catalog.querySelector("#empty").hidden = count !== 0
  const active = Boolean(comparison?.active() || category || languageFilter.value || period.value || words.checked || videos.checked || query)
  clear.hidden = !active
  featured.hidden = active || Boolean(comparison?.list())
  comparison?.render(count)

  const url = new URL(location.href)
  const params = {
    ...comparison?.params(), category, lang: languageFilter.value, era: period.value, words: words.checked ? "1" : "",
    video: videos.checked ? "1" : "", q: query
  }
  for (const [name, value] of Object.entries(params)) {
    if (value) url.searchParams.set(name, value)
    else url.searchParams.delete(name)
  }
  if (url.href !== location.href) history.replaceState(history.state, "", url)
}

function restore() {
  const params = new URLSearchParams(location.search)
  comparison?.restore(params)
  category = categories.has(params.get("category")) ? params.get("category") : ""
  languageFilter.value = params.get("lang") || ""
  if (!languageFilter.value) languageFilter.selectedIndex = 0
  period.value = params.get("era") || ""
  if (!period.value) period.selectedIndex = 0
  words.checked = params.get("words") === "1"
  videos.checked = params.get("video") === "1"
  search.value = params.get("q") || ""
  filter()
}

search.oninput = filter
period.onchange = filter
languageFilter.onchange = filter
words.onchange = filter
videos.onchange = filter
clear.onclick = () => {
  category = ""
  comparison?.clear()
  period.value = ""
  languageFilter.value = ""
  words.checked = false
  videos.checked = false
  search.value = ""
  filter()
  search.focus()
}
restore()
window.addEventListener("pageshow", restore)
catalog.querySelector(".tools").hidden = false

function followLegacyLink() {
  const match = stories.find(item => item.dataset.story === location.hash.slice(1))
  if (match) location.replace("/famous/" + match.dataset.slug)
}
window.addEventListener("hashchange", followLegacyLink)
followLegacyLink()

import("./portraits/bylines.js")

import("./archive-list.js").then(({setup}) => {
  comparison = setup(catalog, cards, filter)
  restore()
})
