const section = document.querySelector("#history")
const list = section.querySelector(".history-list")
const options = [...section.querySelectorAll(".study-options a")]
const selected = options.find(link => link.search === location.search) || options[0]
selected?.setAttribute("aria-current", "page")
const view = section.dataset.view || new URL(selected.href).searchParams.get("view")
section.dataset.view = view

async function load(path) {
  const response = await fetch(path)
  if (!response.ok) throw new Error(path)
  return new DOMParser().parseFromString(await response.text(), "text/html")
}

function addStory(story) {
  const link = document.createElement("a")
  link.href = "/famous-apologies#" + story.dataset.story
  const year = document.createElement("time")
  year.textContent = story.querySelector(".year").textContent
  const names = document.createElement("strong")
  names.textContent = story.querySelector("h2").textContent
  const title = document.createElement("span")
  title.textContent = story.querySelector("h1").textContent + " ↗"
  link.append(year, names)
  const quote = story.querySelector(".excerpt") || story.querySelector("blockquote")
  if (quote && view !== "timeline") {
    const excerpt = document.createElement("blockquote")
    excerpt.textContent = "“" + quote.textContent + "”"
    link.append(excerpt)
  }
  link.append(title)
  list.append(link)
}

function carousel() {
  const controls = section.querySelector(".history-controls")
  controls.hidden = false
  const [prev, next] = controls.children
  function update() {
    prev.disabled = list.scrollLeft < 2
    next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 2
  }
  for (const button of controls.children) {
    button.onclick = () => {
      const distance = list.children[1].offsetLeft - list.children[0].offsetLeft
      list.scrollBy({left: button === prev ? -distance : distance})
    }
  }
  list.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return
    const target = event.key === "ArrowRight" ? event.target.nextElementSibling : event.target.previousElementSibling
    if (target) {
      event.preventDefault()
      target.focus({preventScroll: true})
      target.scrollIntoView({block: "nearest", inline: "start"})
    }
  })
  list.addEventListener("scroll", update)
  new ResizeObserver(update).observe(list)
  update()
}

try {
  if (selected) {
    const home = await load("/")
    const wrap = home.querySelector(".wrap")
    wrap.querySelector("#history").replaceWith(section)
    document.body.append(wrap)
    await Promise.all([import("./handsets.js"), import("./perspectives.js")])
  }
  const archive = await load("/famous-apologies")
  const stories = [...archive.querySelectorAll("[data-story]")]
  const picks = view === "feature" ? ["lincoln", "wilson", "williams"] :
    view === "carousel" ? ["lincoln", "swift", "smith", "austen"] :
    ["austen", "beethoven", "lincoln", "wilson", "williams", "john"]
  section.querySelector(".history-head a").textContent = "Explore all " + stories.length + " stories ↗"
  for (const slug of picks) {
    const story = stories.find(item => item.dataset.story === slug)
    if (story) addStory(story)
  }
  if (view === "carousel" && list.children.length > 1) carousel()
  if (location.hash === "#history") section.scrollIntoView()
} catch (error) {
  console.error(error)
  if (selected) list.textContent = "Couldn’t load the preview. Refresh to try again."
}
