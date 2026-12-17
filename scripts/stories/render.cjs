// Offline only. See docs/story-video.md. Coordinates are in a 540 × 960 artboard.
const {readFileSync} = require("node:fs")
const {createCanvas, loadImage} = require("@napi-rs/canvas")
const {spawn} = require("node:child_process")
const {once} = require("node:events")
const path = require("node:path")
const canvas = createCanvas(1080, 1920)
const c = canvas.getContext("2d")
const tau = Math.PI * 2
const {sin, cos} = Math
const ink = "#213722"
const red = "#f54836"
const pulse = t => (1 - cos(t * tau)) / 2
const smooth = t => {
  const x = Math.min(1, Math.max(0, t))
  return x*x*(3-2*x)
}

function group(x, y, angle, scale, draw) {
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.scale(scale,scale)
  draw()
  c.restore()
}
function oval(x,y,w,h,color) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x,y,w,h,0,0,tau)
  c.fill()
}
function label(text,y,size,color,style="italic",family="Georgia") {
  c.textAlign = "center"
  c.font = style+" "+size+"px \""+family+"\""
  c.fillStyle = color
  c.fillText(text,270,y,482)
}
function background(color) {
  c.fillStyle = color
  c.fillRect(0,0,540,960)
}
function gradient(y,r,a,b) {
  const fill = c.createRadialGradient(270,y,0,270,y,r)
  fill.addColorStop(0,a)
  fill.addColorStop(1,b)
  background(fill)
}
function star(x,y,r,color) {
  group(x,y,0,r,()=>{
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0,-1)
    for (let i=0;i<4;i++) {
      c.quadraticCurveTo(.09,-.09,1,0)
      c.rotate(tau/4)
    }
    c.fill()
  })
}
function heart(x,y,size,angle) {
  group(x,y,angle,size,()=>{
    c.beginPath()
    c.moveTo(0,1)
    c.bezierCurveTo(-.07,.75,-1.05,.1,-1,-.48)
    c.bezierCurveTo(-.94,-1.14,-.27,-1.14,0,-.66)
    c.bezierCurveTo(.27,-1.14,.94,-1.14,1,-.48)
    c.bezierCurveTo(1.05,.1,.07,.75,0,1)
    c.fillStyle = red
    c.fill()
  })
}

function halfway(t) {
  background("#ffcfbf")
  const meet = smooth(pulse(t)*1.8)
  const dx = 149 - 77*meet
  const dy = 38*sin(tau*t)
  oval(270-dx,360+dy,118,118,"#ff5639")
  c.globalCompositeOperation = "multiply"
  oval(270+dx,360-dy,118,118,"#ffbb35")
  c.globalCompositeOperation = "source-over"
  c.globalAlpha = meet
  star(270,360,22+10*pulse(3*t),"#fff0bf")
  c.globalAlpha = 1
  label("We met",588,83,"#7a1d10")
  label("halfway.",665,83,"#7a1d10")
  return "#7a1d10"
}

function reunion(t) {
  gradient(350,620,"#fafcc5","#d3f579")
  for (let i=0;i<62;i++) {
    const phase = i*2.39
    const y = ((i*.617+t*(1+i%2))%1)*1020-30
    const x = i*137%540 + 18*sin(phase+2*tau*t)
    if (y>493 && y<875 && x>25 && x<515) continue
    group(x,y,phase+tau*t,1,()=>{
      c.fillStyle = [red,"#9366ef","#168875"][i%3]
      c.fillRect(-5,-12,10,24*cos(phase+tau*3*t))
    })
  }
  // The reader adds DiceBear portraits and the heart above this layer.
  label("We’re",601,76,ink,"900","Helvetica Neue")
  label("good again.",675,76,ink,"900","Helvetica Neue")
  return ink
}

function starlight(t) {
  gradient(990,890,"#7950dc","#201b59")
  for (let i=0;i<52;i++) {
    const x = (137*i+30)%540
    const y = 40+i*313%875
    if (y>370 && y<590 || y>765 && Math.abs(x-270)<155) continue
    star(x,y+7*sin(tau*t+i),1+(i%7)*pulse(t*(i%3+1)+i*.23),"#ebd7fe")
  }
  const u = (t+.1)%1
  group(840*u-120,64+238*u,.28,1,()=>{
    const tail = c.createLinearGradient(-165,0,0,0)
    tail.addColorStop(0,"#fff5ce00")
    tail.addColorStop(1,"#fff5ce")
    oval(-80,0,80,1.5,tail)
    star(0,0,10,"#fff5ce")
  })
  for (const side of [-1,1]) {
    group(270,480+side*153,.22*sin(tau*t)*side,1,()=>{
      star(0,0,28+17*pulse(2*t+side*.12),"#fadb83")
    })
  }
  label("We talked.",469,83,"#fff3cb","normal")
  label("We listened.",551,67,"#fff3cb")
  return "#fff3cb"
}

function fresh(t) {
  background("#fff9dc")
  c.fillStyle = "#d6d5bd"
  for(let y=0;y<960;y+=48) c.fillRect(0,y,540,1.5)
  group(270,411,-.13,1,()=>{
    c.translate(-270,-411)
    const blue = "#233b93"
    ;["Here’s to","a fresh","start."].forEach((line,i)=>{
      const progress = smooth((t-i*.11)/.17)
      const y = 344+i*91
      c.save()
      c.beginPath()
      c.rect(0,y-90,540*progress,120)
      c.clip()
      c.globalAlpha = 1-smooth((t-.9)/.10)
      label(line,y,83,blue,"italic bold")
      c.restore()
    })
    const line = smooth((t-.37)/.12)*(1-smooth((t-.86)/.10))
    c.lineWidth = 5
    c.lineCap = "round"
    c.strokeStyle = red
    c.beginPath()
    c.moveTo(170,550)
    c.quadraticCurveTo(170+105*line,550-17*line,170+210*line,550-34*line+29*line*line)
    c.stroke()
  })
  const beat = smooth((t-.42)/.10)*(1-smooth((t-.87)/.09))
  if (beat) heart(270,653,beat*(43+7*pulse(t*5)),.19+.08*sin(tau*t*3))
  return "#233b93"
}

// Draw the same tilted website sticker once for all four loops.
async function storySticker() {
  const svg = readFileSync(path.resolve(__dirname, "../../priv/static/brand-assets/postscript.svg"), "utf8")
  const color = "#202518"
  const mark = await loadImage(Buffer.from(svg.replaceAll("#56321b", color)))
  const layer = createCanvas(640, 200)
  const ctx = layer.getContext("2d")
  ctx.translate(320, 100)
  ctx.scale(2, 2)
  ctx.rotate(-.048)
  ctx.beginPath()
  ctx.roundRect(-142, -35, 284, 70, 35)
  ctx.fillStyle = "#fffef6"
  ctx.fill()
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.stroke()

  const domain = "Apolojee.com"
  const size = 34
  const icon = size * 1.26
  const gap = size * .22
  ctx.font = "bold 34px Georgia"
  ctx.letterSpacing = "-2.38px"
  ctx.fillStyle = color
  const x = -(icon + gap + ctx.measureText(domain).width) / 2
  ctx.drawImage(mark, x, -icon / 2, icon, icon)
  ctx.fillText(domain, x + icon + gap, size * .3)
  return layer
}

async function render(name,scene,sticker) {
  const output = path.resolve(__dirname,"../../priv/static/brand-assets/stories",name+".mp4")
  const ff = spawn("ffmpeg",["-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgba",
    "-s","1080x1920","-framerate","30","-i","pipe:0","-an","-c:v","libx264",
    "-threads","4","-preset","fast","-crf","18","-pix_fmt","yuv420p","-movflags","+faststart",output],
    {stdio:["pipe","ignore","inherit"]})
  const done = once(ff,"close")
  for (let frame=0;frame<180;frame++) {
    c.save()
    c.scale(2,2)
    scene(frame/180)
    c.drawImage(sticker, 110, 750, 320, 100)
    c.restore()
    if (!ff.stdin.write(Buffer.from(canvas.data()))) await once(ff.stdin,"drain")
  }
  ff.stdin.end()
  if ((await done)[0] !== 0) throw Error("Encoding failed for "+name)
  console.log(name)
}

async function main() {
  const sticker = await storySticker()
  for (const [name,scene] of Object.entries({halfway,reunion,starlight,"fresh-start":fresh})) {
    if (process.argv.length===2 || process.argv.slice(2).includes(name)) await render(name,scene,sticker)
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
