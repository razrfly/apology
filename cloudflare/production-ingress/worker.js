import {campaignRequest} from "./campaign.mjs"
export class Origin {}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const campaign = campaignRequest(request, env, {fetch: req => origin(req, env)})
    if (campaign) return campaign
    if (!/^\/(write(?:\/(?:auth|session|resend|drafts\/[a-f0-9-]{36}))?\/?|thread(?:\/card\/[a-f0-9-]{36}(?:\/image\.png)?)?\/?|thread-assets\/thread\.(js|css)|api\/thread\/[a-f0-9-]{36}(?:\/photos\/[1-3])?)$/.test(url.pathname)) {
      return new Response(null, {status: 404});
    }
    return origin(request, env)
  }
}

function origin(request, env) {
  const url = new URL(request.url)
  url.protocol = "http:"
  url.hostname = "apolojee.com"
  return env.MINI.fetch(new Request(url, request))
}
