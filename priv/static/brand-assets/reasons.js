const section = document.querySelector("#reasons")
const requested = new URLSearchParams(location.search).get("layout")
const layout = ["spotlight", "index"].includes(requested) ? requested : "cards"
section.dataset.layout = layout
const requestedTabs = new URLSearchParams(location.search).get("tabs")
section.dataset.tabs = ["switch", "folder"].includes(requestedTabs) ? requestedTabs : "underline"
for (const link of section.querySelectorAll(".review-links a")) {
  if (new URL(link.href).searchParams.get("tabs") === section.dataset.tabs) link.setAttribute("aria-current", "page")
}
for (const group of section.querySelectorAll('[role="tabpanel"]')) {
  const items = [...group.querySelectorAll(".example")]
  if (layout === "cards") {
    for (const item of items) {
      const card = document.createElement("article")
      const heading = document.createElement("h3")
      card.className = "example"
      heading.textContent = item.querySelector("summary").textContent
      card.append(heading, item.querySelector("blockquote"))
      item.replaceWith(card)
    }
  } else if (layout === "spotlight") {
    const panel = document.createElement("blockquote")
    panel.id = group.id + "-featured"
    panel.className = "featured-example"
    panel.setAttribute("aria-live", "polite")
    const list = group.querySelector(".examples")
    const buttons = items.map(item => {
      const button = document.createElement("button")
      button.type = "button"
      button.textContent = item.querySelector("summary").textContent
      button.setAttribute("aria-controls", panel.id)
      item.replaceWith(button)
      return button
    })
    function feature(index) {
      panel.textContent = items[index].querySelector("blockquote").textContent
      buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)))
    }
    buttons.forEach((button, i) => button.onclick = () => feature(i))
    list.after(panel)
    feature(0)
  }
}
