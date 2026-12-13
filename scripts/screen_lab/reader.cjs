const assert = require("node:assert/strict")

async function openReader(page, invite) {
  await page.goto("/invite/" + invite)
  assert(!await page.isVisible("#reader"))
  await page.click("#open-letter")
  await page.waitForSelector("#save-start")
  assert(await page.isVisible("[role=log]"))
}

module.exports = {openReader}
