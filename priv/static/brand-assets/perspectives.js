{
  const section = document.querySelector("#reasons")
  const tabs = [...section.querySelectorAll('[role="tab"]')]
  function selectTab(active) {
    for (const tab of tabs) {
      const selected = tab === active
      tab.tabIndex = selected ? 0 : -1
      tab.setAttribute("aria-selected", String(selected))
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !selected
    }
    section.querySelector("h2").textContent = active === tabs[0] ? "Reasons to apologize" : "Reasons to request an apology"
  }
  tabs.forEach((tab, index) => {
    tab.onclick = () => selectTab(tab)
    tab.onkeydown = event => {
      const next = {ArrowLeft: 1-index, ArrowRight: 1-index, Home: 0, End: 1}[event.key]
      if (next === undefined) return
      event.preventDefault()
      selectTab(tabs[next])
      tabs[next].focus()
    }
  })
}
