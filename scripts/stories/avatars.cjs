// Build the local portrait sheet with DiceBear Thumbs (CC0 1.0).
// The two rows match sender and recipient order in the Reunion signature.
const {Avatar, Style} = require("@dicebear/core")
const thumbs = require("@dicebear/styles/thumbs.json")
const {execFileSync} = require("node:child_process")
const {writeFileSync} = require("node:fs")
const path = require("node:path")
const style = new Style(thumbs)
const rows = [
  {seeds: [6, 12, 16, 23], shape: "ff985b", background: "ffe6ba"},
  {seeds: [7, 2, 15, 20], shape: "a798fc", background: "e5ddff"}
]
const tiles = rows.flatMap(row => row.seeds.map(seed => {
  const avatar = new Avatar(style, {
    seed: "reunion-" + seed, size: 480,
    backgroundColor: [row.background], shapeColor: [row.shape]
  })
  const png = execFileSync("rsvg-convert", [], {input: avatar.toString()})
  return execFileSync("magick", ["png:-","miff:-"], {input: png, maxBuffer: 4000000})
}))
const sheet = execFileSync("magick", ["montage","miff:-","-tile","4x2","-geometry","+0+0","-strip","png:-"],
  {input: Buffer.concat(tiles), maxBuffer: 4000000})
writeFileSync(path.resolve(__dirname, "../../priv/static/brand-assets/stories/thumbs.png"), sheet)
