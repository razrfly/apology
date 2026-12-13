import {Input, BufferSource, MP4, Output, Mp4OutputFormat, BufferTarget, Conversion}
  from "./vendor/mediabunny-1.66.7.js"

import {drawReunion, portraits} from "./reunion.js"

const colors = {halfway: "#7a1d10", reunion: "#213722", starlight: "#fff3cb", "fresh-start": "#233b93"}

// The base animations leave a band above the wordmark for the two first names.
function signature(style, names) {
  const canvas = document.createElement("canvas")
  canvas.width = 1080
  canvas.height = 120
  const ctx = canvas.getContext("2d")
  ctx.fillStyle = colors[style]
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = "italic 72px Georgia, serif"
  ctx.fillText(names, 540, 60, 940)
  return canvas
}

export async function renderStory(style, names, signal, pair = 0, photos = []) {
  const sheet = style === "reunion" ? await portraits() : null
  const response = await fetch("/brand-assets/stories/" + style + ".mp4", {
    signal, referrerPolicy: "no-referrer"
  })
  if (!response.ok) throw new Error("Missing Story template")
  const data = await response.arrayBuffer()
  signal.throwIfAborted()
  const canvas = document.createElement("canvas")
  canvas.width = 1080
  canvas.height = 1920
  const ctx = canvas.getContext("2d", {alpha: false})
  const label = signature(style, names)
  const input = new Input({formats: [MP4], source: new BufferSource(data)})
  const target = new BufferTarget()
  const output = new Output({format: new Mp4OutputFormat(), target})
  try {
    const conversion = await Conversion.init({
      input, output,
      video: {
        codec: "avc", bitrate: 4_000_000,
        process(sample) {
          sample.draw(ctx, 0, 0)
          if (style === "reunion") drawReunion(ctx, sheet, pair, sample.timestamp, photos)
          ctx.drawImage(label, 0, 1440)
          return canvas
        }
      }
    })
    signal.throwIfAborted()
    if (!conversion.isValid) throw new Error("Video encoding unavailable")
    const cancel = () => conversion.cancel()
    signal.addEventListener("abort", cancel, {once: true})
    try {
      await conversion.execute()
    } finally {
      signal.removeEventListener("abort", cancel)
    }
    return new File([target.buffer], "apolojee-" + style + ".mp4", {type: "video/mp4"})
  } finally {
    input.dispose()
  }
}
