// Local opt-in Clerk development environment, same fixture as check_writer.cjs.
const {chromium} = require("playwright")
const assert = require("node:assert/strict")
const {clerkSetup, setupClerkTestingToken} = require("@clerk/testing/playwright")

async function check(browser, path, width) {
  const context = await browser.newContext({
    baseURL: "http://localhost:" + (process.env.PORT || "4077"),
    viewport: {width, height:820}
  })
  const page = await context.newPage()
  await setupClerkTestingToken({page})
  const writes = []
  page.on("request", r => {
    if (r.method() !== "GET" && /^\/(api\/thread|write\/drafts)/.test(new URL(r.url()).pathname)) writes.push(r.method())
  })
  await page.goto(path)
  const field = path.startsWith("/thread") ? "[name=message]" : path.startsWith("/write") ? "#letter_recipient" : null
  if (field) await page.fill(field, "Guest draft")
  await page.click("#account-login")
  await page.click("#writer-auth a")
  if (field) await page.waitForFunction(selector => document.querySelector(selector)?.value === "Guest draft", field)
  await page.click("#account-login")
  await page.locator('#clerk-signin input[type=email], #clerk-signin input[name=identifier]').first().fill("apolojeeslice2+clerk_test@example.com")
  await page.getByRole("button",{name:/^Continue$/i}).first().click()
  await page.locator('input[autocomplete=one-time-code],input[data-index="0"]').first().pressSequentially("424242")
  await page.waitForSelector("#account-toggle")
  assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, path)
  if (field) assert.equal(await page.inputValue(field), "Guest draft")
  await page.click("#account-toggle")
  await page.keyboard.press("Escape")
  assert.equal(await page.isVisible("#account-panel"), false)
  await page.click("#account-toggle")
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth))
  await page.click("#account-panel a")
  await page.waitForSelector("#letters-page")
  await page.click("#account-toggle")
  const other = await page.context().newPage()
  await other.goto("/write?intent=request")
  await other.waitForSelector("#account-toggle")
  await other.fill("#letter_recipient", "Private name")
  await page.click("#logout")
  await other.waitForSelector("#account-login")
  assert.equal(await other.inputValue("#letter_recipient"), "")
  await other.close()
  await page.waitForSelector("#account-login")
  await page.goBack()
  await page.waitForSelector("#account-login")
  assert.equal(await page.isVisible("#account-toggle"), false)
  if (field) assert.equal(await page.inputValue(field), "")
  assert.deepEqual(writes, [])
  await context.close()
  console.log(path, width, "passed")
}

;(async () => {
  assert.ok(process.env.CLERK_SECRET_KEY?.startsWith("sk_test_"))
  await clerkSetup()
  const browser = await chromium.launch({channel:"chrome"})
  try {
    for (const [path, width] of [["/",320],["/thread?intent=request",390],["/write?intent=offer",1280]]) {
      await check(browser,path,width)
    }
  } finally { await browser.close() }
})().catch(err => {
  console.error(err.name, err.stack?.split("\n").find(line => line.includes("check_account.cjs")))
  process.exitCode = 1
})
