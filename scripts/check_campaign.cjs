// Opt-in localhost check using the synthetic identity from check_account.cjs.
const {chromium} = require("playwright")
const assert = require("node:assert/strict")
const {clerkSetup, setupClerkTestingToken} = require("@clerk/testing/playwright")

let step = "development setup"
async function check() {
  assert.ok(process.env.CLERK_SECRET_KEY?.startsWith("sk_test_"))
  assert.ok(process.env.CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_"))
  await clerkSetup()
  const browser = await chromium.launch({channel: "chrome"})
  try {
    const page = await browser.newPage({baseURL:"http://localhost:4078", viewport:{width:390,height:844}})
    page.setDefaultTimeout(20000)
    await setupClerkTestingToken({page})
    step = "campaign sign-in"
    await page.goto("/i/anthropic")
    await page.click(".phx-connected a#join")
    await page.locator('#clerk-signin input[type=email], #clerk-signin input[name=identifier]').first().fill("apolojeeslice2+clerk_test@example.com")
    await page.getByRole("button",{name:/^Continue$/i}).first().click()
    step = "synthetic email verification"
    await page.locator('input[autocomplete=one-time-code],input[data-index="0"]').first().pressSequentially("424242", {delay:120})
    step = "campaign return"
    await page.waitForSelector(".phx-connected #signature")
    assert.equal(new URL(page.url()).pathname, "/i/anthropic")
    assert.equal(await page.isChecked("#signature_is_anonymous"),false)
    step = "private signing and withdrawal"
    await page.check("#signature_is_anonymous")
    await page.getByRole("button",{name:"Sign privately"}).click()
    await page.waitForSelector("#signed")
    await page.reload()
    await page.click(".phx-connected #withdraw")
    await page.waitForSelector("#signature")
    step = "private creation and deletion"
    await page.click(".create")
    const title = "Local campaign check " + Date.now()
    await page.fill("#draft_title", title)
    await page.click("#save-draft")
    await page.getByText(title, {exact:true}).click()
    const draft = page.url()
    await page.click("summary")
    await page.click("#delete-draft")
    await page.waitForURL("**/campaigns/drafts")
    assert.equal((await page.goto(draft)).status(),404)
    step = "logout"
    await page.goto("/write?view=letters")
    await page.click("#account-toggle")
    await page.click("#logout")
    await page.waitForSelector("#account-login")
    await page.goto("/i/anthropic")
    await page.waitForSelector("a#join")
    console.log("Campaign Clerk Development check passed")
  } finally { await browser.close() }
}
check().catch(error => {
  console.error("Campaign check failed at", step, error.name)
  process.exitCode = 1
})
