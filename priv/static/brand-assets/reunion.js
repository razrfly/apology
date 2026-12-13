export async function portraits() {
  const image = new Image()
  image.referrerPolicy = "no-referrer"
  image.src = "/brand-assets/stories/thumbs.png"
  try {
    await image.decode()
    return image
  } catch {
    // Preserve a recognizable pair even when the sprite cannot be loaded.
    return null
  }
}

export async function reunionThumbnail(image, pair, photos) {
  const [sheet] = await Promise.all([portraits(), image.decode()])
  const canvas = document.createElement("canvas")
  canvas.width = 180
  canvas.height = 320
  const ctx = canvas.getContext("2d")
  ctx.scale(1/6, 1/6)
  ctx.drawImage(image, 0, 0, 1080, 1920)
  drawReunion(ctx, sheet, pair, 3.5, photos)
  return canvas
}

// The sprite contains four sender portraits above four recipient portraits.
// Drawing the pair separately keeps the confetti behind them and the heart in front.
export function drawReunion(ctx, sheet, pair, seconds, photos = []) {
  const phase = seconds * Math.PI * 2 / 3
  const lean = (1 - Math.cos(phase)) / 2
  for (const [row, side] of [[0, -1], [1, 1]]) {
    const column = row === 0 ? pair % 4 : Math.floor(pair / 4)
    ctx.save()
    ctx.translate(540 + side * (226 - 32 * lean), 730 + side * 14 * Math.sin(phase))
    ctx.rotate(-side * (.04 + .14 * lean))
    ctx.fillStyle = "#ffffed"
    ctx.beginPath()
    ctx.arc(0, 0, 232, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 0, 216, 0, Math.PI * 2)
    ctx.clip()
    if (photos[row]) {
      ctx.drawImage(photos[row], -216, -216, 432, 432)
    } else if (sheet) {
      ctx.drawImage(sheet, column * 480, row * 480, 480, 480, -216, -216, 432, 432)
    } else {
      ctx.fillStyle = row === 0 ? "#ff985b" : "#a798fc"
      ctx.fillRect(-216, -216, 432, 432)
      ctx.fillStyle = "#32201c"
      ctx.font = "320px system-ui"
      ctx.textAlign = "center"
      ctx.fillText("☺", 0, 105)
    }
    ctx.restore()
  }

  ctx.save()
  ctx.translate(540, 930)
  ctx.rotate(-.14)
  const beat = 82 - 8 * Math.cos(phase * 2)
  ctx.scale(beat, beat)
  ctx.beginPath()
  ctx.moveTo(0, 1)
  ctx.bezierCurveTo(-.07, .75, -1.05, .1, -1, -.48)
  ctx.bezierCurveTo(-.94, -1.14, -.27, -1.14, 0, -.66)
  ctx.bezierCurveTo(.27, -1.14, .94, -1.14, 1, -.48)
  ctx.bezierCurveTo(1.05, .1, .07, .75, 0, 1)
  ctx.strokeStyle = "#ffffed"
  ctx.lineWidth = .24
  ctx.stroke()
  ctx.fillStyle = "#f54836"
  ctx.fill()
  ctx.restore()
}
