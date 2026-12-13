const assert = require("node:assert/strict")

async function openReader(page, invite, message) {
  await page.goto("/invite/" + invite)
  assert.equal(await page.locator("#reader, #return, #invite, [role=log]").count(), 0)
  if (message) assert(!(await page.content()).includes(message.split("\n")[0]))
  await page.click("#open-letter")
  await page.waitForSelector("#save-start")
  assert(await page.isVisible("[role=log]"))
  if (message) {
    assert.equal(await page.getAttribute("[role=log]", "aria-label"), "Viewing as Sam")
    assert.equal(await page.locator("#reader article:first-child p").nth(1).textContent(), message)
    assert.equal(await page.locator("#return, #invite").count(), 0)
  }
}

module.exports = {openReader}
