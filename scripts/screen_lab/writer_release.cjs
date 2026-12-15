// Anonymous, fictional drafts only. Never submits sign-in, saves or sends a letter.
const {chromium} = require("playwright")
const {readFileSync} = require("node:fs")
const {createInterface} = require("node:readline/promises")

const baseURL = "https://apolojee.com"
const version = readFileSync("priv/writer-version", "utf8").trim()
const target = "/writer/releases/" + version
const cutover = process.argv.includes("--cutover")
const drafts = []
let stage = "launch"

function check(value, field) {
  if (!value) {
    stage += " · " + field
    throw new Error()
  }
}

async function assets(page) {
  const sources = await page.locator("script[src],link[rel=stylesheet]").evaluateAll(nodes =>
    nodes.map(n => new URL(n.src || n.href).pathname).filter(path => path.startsWith("/writer/"))
  )
  const prefix = sources.find(path => path.endsWith("/app.js"))?.slice(0,-7)
  check(/^\/writer\/(v2|releases\/[a-f0-9]{64})$/.test(prefix), "script version")
  check(sources.includes(prefix + "/app.css") && sources.every(path => path.startsWith(prefix+"/")), "mixed assets")
  return prefix
}

async function verifyFiles(context, prefix) {
  const files = prefix === "/writer/v2" ? ["app.js","app.css"] :
    ["app.js","app.css","account.js","account.css","site-header.css"]
  for (const file of files) {
    stage = prefix + "/" + file
    const response = await context.request.get(stage)
    check(response.ok(), "missing")
    check((await response.body()).equals(readFileSync("cloudflare/writer-archive"+prefix.slice(7)+"/"+file)), "bytes")
    if (prefix !== "/writer/v2") check(response.headers()["cache-control"]?.includes("immutable"), "cache policy")
  }
}

async function start(browser, width, intent, warm) {
  const label = [width,intent,warm?"warm":"cold"].join(" ")
  stage = label + " · open"
  const context = await browser.newContext({baseURL,viewport:{width,height:844},serviceWorkers:"block"})
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const url = "/write?intent=" + intent
  if (warm) await page.goto(url)
  const response = await page.goto(url)
  check(response.headers()["cache-control"]?.includes("no-store"), "HTML cache")
  await page.waitForSelector("#account-login")
  const before = await assets(page)
  stage = label + " · " + before
  await page.fill("#letter_recipient","Robin")
  await page.click("#continue")
  await page.fill("#letter_message","Fictional release check.")
  await page.fill("#letter_sender","A. Lee")
  await page.check("#remember-signature")
  await page.click("#preview-letter")
  await page.click("#choose-delivery")
  await page.check("#visibility-private")
  await page.check("#style-dark")
  await page.check("#email-method")
  await page.fill("#letter_email","robin@example.invalid")
  await page.click("#ready")
  await page.waitForSelector("#writer-auth")
  check(await assets(page) === before, "auth version")
  drafts.push({page,before,label,context})
  console.log("Ready",stage)
}

async function finish({page,before,label,context}) {
  stage = label + " · " + before + " to " + target
  await page.click("#writer-auth a")
  await page.waitForSelector("#delivery:visible")
  check(await assets(page) === target,"return version")
  for (const [field,value] of Object.entries({
    recipient:"Robin",message:"Fictional release check.",sender:"A. Lee",email:"robin@example.invalid"
  })) check(await page.inputValue("#letter_"+field) === value,field)
  for (const id of ["remember-signature","visibility-private","style-dark","email-method"])
    check(await page.isChecked("#"+id),id)
  console.log("Restored",stage)
  await context.close()
}

async function main() {
  const browser = await chromium.launch()
  try {
    for (const width of [390,1280])
      for (const intent of ["offer","request"])
        for (const warm of [false,true]) await start(browser,width,intent,warm)
    if (cutover) {
      const input = createInterface({input:process.stdin,output:process.stdout})
      try { await input.question("After switching Phoenix, press Enter to cancel sign-in.\n") }
      finally { input.close() }
    }
    // A failed probe must not discard the only tabs carrying pre-release drafts.
    async function attempt(label, run) {
      stage = label
      const started = Date.now()
      try {
        await run()
      } catch (error) {
        console.error("Writer check failed",stage,error.name,Date.now()-started,"ms")
        process.exitCode = 1
      }
    }

    const context = drafts[0].context
    for (const prefix of new Set([target,...drafts.map(d => d.before)]))
      await attempt(prefix, () => verifyFiles(context,prefix))

    for (const intent of ["offer","request"]) {
      for (const auth of [false,true]) {
        const label = intent + (auth ? " sign-in" : " fallback")
        await attempt(label, async () => {
          const p = await context.newPage()
          try {
            const path = auth ? "/write/auth?intent="+intent : "/writer/"+intent+".html"
            stage = label + " navigation"
            const response = await p.goto(path,{waitUntil:"domcontentloaded"})
            check(response.ok(),"HTTP "+response.status())
            stage = label + " assets"
            check(await assets(p) === target,"version")
            stage = label + (auth ? " back link" : " initial step")
            await p.waitForSelector(auth ? "#writer-auth a" : "#composer[data-current=name]")
            if (auth) {
              stage = label + " Clerk input"
              await p.waitForSelector("#clerk-signin input")
            }
          } finally { await p.close() }
        })
      }
    }
    for (const draft of drafts) await attempt(draft.label, () => finish(draft))
  } finally { await browser.close() }
}
main().catch(error => {
  console.error("Writer check failed",stage,error.name)
  process.exitCode = 1
})
