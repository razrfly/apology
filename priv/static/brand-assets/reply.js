// The guest reader replaces its HTML after each write. Delegate to its stable parent.
export function bindReply(view, status) {
  function panel(name) {
    for (const node of view.querySelectorAll("[data-letter-panel], #choices, #compose, #review")) {
      node.hidden = node.matches("[data-letter-panel]") ? name !== "reader" : node.id !== name
    }
    status.textContent = ""
    view.querySelector(name === "reader" ? "[data-letter-panel]" : "#" + name).focus()
  }

  view.addEventListener("click", event => {
    const button = event.target.closest("button")
    if (!button || view.querySelector("#respond button[type=submit]:disabled")) return
    if (button.id === "close-letter") return location.reload()
    if (button.dataset.panel) return panel(button.dataset.panel)

    const form = view.querySelector("#respond")
    const choice = button.dataset.choice
    if (choice) {
      if (form.elements.choice.value !== choice) {
        form.reset()
        form.elements.choice.value = choice
      }
      const {note, condition} = form.elements
      const conditional = choice === "conditional"
      note.required = !["agree", "disagree", "accept", "decline"].includes(choice)
      form.querySelector("#prompt").textContent = conditional ? "What I acknowledge" :
        note.required ? "Your message" : "Note (optional)"
      form.querySelector("#condition").hidden = !conditional
      condition.disabled = !conditional
      condition.required = conditional
      form.querySelector("#reply-title").textContent = button.querySelector("strong").textContent
      form.querySelector("#decision").textContent = button.dataset.decision
      panel("compose")
    }

    if (button.id === "review-reply") {
      for (const field of form.querySelectorAll("textarea")) {
        field.setCustomValidity(field.required && !field.value.trim() ? "Please add a message." : "")
        field.oninput = () => field.setCustomValidity("")
      }
      if (!form.reportValidity()) return
      form.querySelector("#review-note").textContent = form.elements.note.value.trim() || "No note added."
      const terms = form.querySelector("#review-condition")
      terms.hidden = form.elements.condition.disabled
      terms.querySelector("article").textContent = form.elements.condition.value.trim()
      panel("review")
    }
  })
}
