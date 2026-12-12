// Keep the original text or summary together with its source.
for (const summary of document.querySelectorAll(".archive article")) {
  const headings = summary.querySelectorAll("h3")
  const section = headings.length === 2 && summary.querySelector("blockquote") ? headings[0] : headings[1]
  const next = summary.querySelector(".next-story")
  if (section && next) {
    const children = [...summary.children]
    const intro = document.createElement("div")
    const account = document.createElement("section")
    intro.className = "story-intro"
    account.className = "story-document"
    intro.append(...children.slice(0, children.indexOf(section)))
    account.append(...children.slice(children.indexOf(section), children.indexOf(next)))
    summary.prepend(intro, account)
    summary.classList.add("story-summary")
    summary.dataset.review = "reveal"
  }
}

import("./portraits/bylines.js")

if (document.querySelector(".story-document blockquote")) {
  import("./phone-study.js")
}
