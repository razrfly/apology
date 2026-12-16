// Both Workers enforce this independently. Phoenix still owns session and publication checks.
const canonical = "https://apolojee.com"
const uuid = "[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}"
const draft = new RegExp("^/campaigns/drafts/draft-" + uuid + "$")
const letter = new RegExp("^/i/(?!draft-)[a-z0-9-]+(?:/art/" + uuid + "/(?:small|large))?$")
const pages = /^\/campaigns(?:\/(?:new|sign-in|return|drafts))?$/

export function campaignRequest(request, env, upstream) {
  const url = new URL(request.url)
  const path = url.pathname
  if (!/^\/(?:i|campaigns|live)(?:\/|$)/.test(path)) return null

  const deny = () => new Response(null, {status: 404, headers: {"Cache-Control":"private, no-store"}})
  if (env.PUBLIC_CAMPAIGNS !== "1" || url.origin !== canonical) return deny()

  const {method, headers} = request
  const origin = headers.get("Origin")
  const websocket = path === "/live/websocket"
  const upgrade = headers.get("Upgrade")
  if (origin !== null && origin !== canonical) return deny()
  if (websocket) {
    if (method !== "GET" || origin !== canonical || upgrade?.toLowerCase() !== "websocket") return deny()
    // Preserve the Workers WebSocket handle on the switching-protocols response.
    return upstream.fetch(request)
  }
  if (upgrade !== null) return deny()
  const poll = path === "/live/longpoll"
  const read = method === "GET" || method === "HEAD"
  const allowed = read
    ? pages.test(path) || draft.test(path) || letter.test(path) || (poll && method === "GET")
    : origin === canonical && (
        (method === "POST" && (poll || path === "/campaigns/drafts" || draft.test(path))) ||
        (["PUT","DELETE"].includes(method) && draft.test(path))
      )
  if (!allowed) return deny()
  return forward(request, upstream)
}

async function forward(request, upstream) {
  const response = await upstream.fetch(request)
  const result = new Response(response.body, response)
  result.headers.set("Cache-Control", "private, no-store")
  result.headers.set("Referrer-Policy", "strict-origin")
  return result
}
