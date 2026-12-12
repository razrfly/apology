// Keep the original text or summary together with its source.
for (const summary of document.querySelectorAll(".archive article")) {
  const headings = summary.querySelectorAll("h3")
  const section = summary.querySelector(".recording") && headings.length === 2
    ? summary.querySelector(".recording")
    : headings[1]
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

// Keep the publisher link available even if playback is restricted or JS is disabled.
const recording = document.querySelector(".story-document .recording")
if (recording) {
  const link = recording.querySelector("a")
  const id = new URL(link.href).searchParams.get("v")
  if (/^[A-Za-z0-9_-]{11}$/.test(id || "")) {
    const button = document.createElement("button")
    button.id = "play-recording"
    button.textContent = "▶  Play video"
    const title = recording.querySelector("figcaption").textContent
    button.setAttribute("aria-label", "Play video on YouTube. " + title)
    button.onclick = () => {
      const player = document.createElement("iframe")
      player.src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1"
      player.title = title
      player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"
      player.referrerPolicy = "strict-origin-when-cross-origin"
      button.replaceWith(player)
      player.focus()
    }
    recording.prepend(button)
  }
}

if (document.querySelector(".story-document blockquote") && !["conor-mcgregor-absolutely-nobody", "apple-samsung-a-court-ordered-notice"].includes(location.pathname.split("/").pop())) {
  import("./phone-study.js")
}

if (document.querySelector(".story-document")) import("./reading-panel.js")
