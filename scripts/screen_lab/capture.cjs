const fs = require("node:fs")
const path = require("node:path")
const assert = require("node:assert/strict")
const {execFileSync} = require("node:child_process")

async function capture(page, scenario, dir, checkNetwork) {
  const git = (...args) => execFileSync("git", args, {encoding:"utf8"}).trim()
  const meta = {scenario:scenario.id, role:"guest", theme:"light", time:new Date().toISOString(),
    commit:git("rev-parse","HEAD"), dirty:!!git("status","--porcelain"), images:[]}
  const sizes = [[390,844],[1240,900]]
  await page.emulateMedia({reducedMotion:"reduce"})
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height})
    await page.waitForSelector(scenario.ready)
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map(img => img.decode()))
    })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert(!/\/(?:invite|letter)\/|\/thread#|[A-Za-z0-9_-]{43}/.test(await page.innerText("body")))
    checkNetwork()
    const file = width + ".png"
    await page.screenshot({path:path.join(dir,file),type:"png",fullPage:true,animations:"disabled"})
    meta.images.push({width,height,file})
  }
  checkNetwork()
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Screen Lab · ${scenario.title}</title>
<style>body{background:#f6f7ee;color:#192016;font:16px system-ui;max-width:1180px;margin:5vh auto;padding:0 4vw}main{display:grid;grid-template-columns:1fr 2fr;gap:3vw}img{width:100%;border:1px solid #b6beae;border-radius:16px}a{color:inherit}strong{background:#d3ff44;padding:5px 10px;border-radius:8px}@media(max-width:720px){main{display:block}}</style>
<strong>apolojee / Screen Lab</strong><h1>${scenario.title}</h1>
<p>Live capture · ${scenario.id} · Jeff · Guest reader · Light · ${meta.time} · ${meta.commit.slice(0,10)}${meta.dirty?" (local edits)":""}</p>
<main>${meta.images.map(i=>`<section><h2>${i.width} × ${i.height}</h2><a href="${i.file}"><img alt="Opened letter at ${i.width}px" src="${i.file}"></a></section>`).join("")}</main>
<p>Refresh with <code>mix playground capture ${scenario.id}</code>.</p>`
  fs.writeFileSync(path.join(dir,"manifest.json"), JSON.stringify({...meta,result:"passed"},null,2))
  fs.writeFileSync(path.join(dir,"index.html"),html)
}
module.exports = {capture}
