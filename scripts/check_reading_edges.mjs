// Diagnostic cases for issue 35. Editorial targets are provisional and can span multiple axes.
import {readFileSync} from "node:fs"
import {assess} from "../priv/static/brand-assets/readings.js"

const cases = JSON.parse(readFileSync(new URL("../test/reading_edge_cases.json", import.meta.url), "utf8"))
for (const {name, text, target, reason, source} of cases) {
  const {type, features} = assess(text)
  const labels = features.filter(f => f.state === "present").map(f => f.name)
  console.log([name, type, labels.join(", ") || "—", target, reason, source].join("\t"))
}
