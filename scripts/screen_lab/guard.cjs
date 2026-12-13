// Treat attempted off-origin connections as failures even when Chromium's
// content policy rejects them before Playwright can intercept the request.
async function guard(context, base, reject) {
  await context.exposeBinding("reportBlockedConnection", () => reject())
  await context.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", event => {
      if (event.effectiveDirective === "connect-src" || /^(https?|wss?):/.test(event.blockedURI)) {
        window.reportBlockedConnection()
      }
    })
  })
  await context.routeWebSocket("**/*", socket => {
    const url = new URL(socket.url())
    if (url.origin === base.replace(/^http/, "ws")) return socket.connectToServer()
    reject()
    return socket.close()
  })
  await context.route("**/*", route => {
    if (new URL(route.request().url()).origin === base) return route.continue()
    reject()
    return route.abort()
  })
}

function watchSession(browser, guest) {
  return new Promise(resolve => {
    browser.once("disconnected", resolve)
    guest.once("close", resolve)
    if (guest.isClosed() || !browser.isConnected()) resolve()
  })
}

module.exports = {guard, watchSession}
