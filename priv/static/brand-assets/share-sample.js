export function updateShareSample(sender, personalized, intent) {
  const fullName = sender.trim().replace(/\s+/g, " ") || "Your name"
  const chars = Array.from(fullName)
  const name = chars.length > 22 ? chars.slice(0, 21).join("") + "…" : fullName
  const picker = document.getElementById("share-picker")
  const subject = intent === "offer" ? "sent you an apology." : "asked you for an apology."
  picker.toggleAttribute("data-personalized", personalized)
  document.getElementById("share-caption").textContent = personalized ? name + " " + subject : "A private letter for you."
  for (const from of picker.querySelectorAll("[data-share-from]")) {
    from.textContent = personalized ? name : ""
    from.setAttribute("font-size", Math.min(105, Math.floor(680 / Array.from(name).length)))
  }
  for (const line of picker.querySelectorAll("[data-share-subject]")) {
    line.textContent = subject
    line.setAttribute("font-size", subject.length > 21 ? 55 : 67)
  }
}
