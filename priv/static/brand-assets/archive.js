const catalog = document.querySelector("#catalog")
const stories = [...document.querySelectorAll("[data-story]")]
const shelf = catalog.querySelector(".shelf")
const template = catalog.querySelector("#card")
const featured = catalog.querySelector(".lead-story")
const cards = stories.map((story, index) => {
  const card = template.content.firstElementChild.cloneNode(true)
  const year = Number(story.querySelector(".year").textContent)
  const title = story.querySelector("h1").textContent
  card.href = "#" + story.dataset.story
  card.dataset.era = year < 1900 ? 1 : year < 2019 ? 2 : 3
  card.querySelector("small").textContent = year + " · " + story.querySelector(".medium").textContent
  card.querySelector("h2").textContent = story.querySelector(".sender").textContent
  card.querySelector("span").textContent = "to " + story.querySelector(".recipient").textContent
  card.querySelector("strong").textContent = title + " ↗"
  shelf.append(card)

  if (card.hash === featured.hash) {
    featured.querySelector("span").textContent = story.querySelector("h2").textContent + " · " + year
    featured.querySelector("blockquote").textContent = "“" + story.querySelector(".excerpt").textContent + "”"
  }

  const back = document.createElement("a")
  back.href = "#archive"
  back.textContent = "← All apologies"
  story.prepend(back)
  const next = document.createElement("a")
  next.className = "next-story"
  next.href = "#" + stories[(index + 1) % stories.length].dataset.story
  next.textContent = "Next story →"
  story.append(next)
  return card
})
const periods = [...catalog.querySelectorAll(".eras button")]
const search = catalog.querySelector("input")
periods[0].textContent = "All " + cards.length
catalog.querySelector(".tools").hidden = false
let period = 0
let lastCard

function filter() {
  const query = search.value.toLowerCase().trim()
  periods.forEach((button, index) => button.setAttribute("aria-pressed", index === period))
  cards.forEach(card => {
    card.hidden = (period && Number(card.dataset.era) !== period) ||
      !card.textContent.toLowerCase().includes(query)
  })
  catalog.querySelector("#empty").hidden = cards.some(card => !card.hidden)
  featured.hidden = Boolean(period || query)
}

periods.forEach((button, index) => {
  button.onclick = () => {
    period = index
    filter()
  }
})
search.oninput = filter
catalog.querySelector("#empty button").onclick = () => {
  period = 0
  search.value = ""
  filter()
  search.focus()
}
catalog.addEventListener("click", event => {
  const link = event.target.closest("a")
  if (link) lastCard = link
})

function readStory() {
  const story = stories.find(item => item.dataset.story === location.hash.slice(1))
  catalog.hidden = Boolean(story)
  stories.forEach(item => item.hidden = item !== story)
  document.title = (story || catalog).querySelector("h1").textContent + " · Apolojee"
  if (story) {
    story.querySelector("h1").focus({preventScroll:true})
    window.scrollTo(0, 0)
  } else if (lastCard) {
    lastCard.focus()
    lastCard.scrollIntoView({block:"center"})
  }
}
window.addEventListener("hashchange", readStory)
filter()
readStory()
