const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const json = (v,status=200)=>Response.json(v,{status,headers});
const error=(msg,status)=>json({error:msg},status);
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const valid=(s,max=2000)=>typeof s==='string' && s.trim().length>0 && s.length<=max;
export default {
 async scheduled(_,env){await env.DB.prepare('DELETE FROM exchanges WHERE expires <= ?').bind(Date.now()).run()},
 async fetch(req,env){
  const u=new URL(req.url);
  // Strip the private path before origin routing. Never use a preview ID as an invitation.
  const legacy = u.pathname.startsWith('/invite/');
  if (legacy || u.pathname.startsWith('/letter/')) {
    if (legacy && !(Date.now() < Date.parse(env.INVITE_CUTOFF_UTC))) {
      return new Response('This link is no longer available. Check My letters if you saved it, or ask the sender for a new link.', {status:404,headers});
    }
    const match = /^\/(?:letter|invite)\/([A-Za-z0-9_-]{43})\/?$/.exec(u.pathname);
    if (!match || !['GET','HEAD','POST'].includes(req.method)) {
      return new Response('This invitation is incomplete. Ask the sender to copy it again from My letters.', {
        status:404, headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}
      });
    }
    const target = new URL('/thread',u.origin);
    const forwarded = new Headers({'X-Apolojee-Invitation':match[1]});
    if (legacy) forwarded.set('X-Apolojee-Legacy', '1');
    return env.PHOENIX.fetch(new Request(target,{method:req.method,headers:forwarded}));
  }
  const path = u.pathname.replace(/\/$/, '');
  if (/^\/famous-apologies(?:\/[a-z-]+)?$/.test(path)) {
    u.pathname = path.replace('/famous-apologies', '/famous');
    return Response.redirect(u.href, 301);
  }
  const oldBrandPages = {
  "/branding": "/brand",
  "/branding/logo-studies.html": "/brand/logo/studies",
  "/branding/thread.html": "/brand/mockups/thread",
  "/brand/flows/thread": "/brand/mockups/thread",
  "/branding/brand-thread.html": "/brand/mockups/thread",
  "/brand/studies/signal": "/brand/mockups/signal",
  "/branding/signal.html": "/brand/mockups/signal",
  "/brand/studies/airmail": "/brand/mockups/airmail",
  "/branding/airmail.html": "/brand/mockups/airmail",
  "/brand/studies/interval": "/brand/mockups/interval",
  "/branding/interval.html": "/brand/mockups/interval",
  "/brand/studies/storyboards": "/brand/mockups/storyboards",
  "/branding/apology-brand.html": "/brand/mockups/storyboards",
  "/branding/brand-hub.html": "/brand",
  "/branding/brand-logo.html": "/brand/logo",
  "/branding/brand-explorations.html": "/brand/logo/studies",
  "/branding/brand-postscript.html": "/brand/logo/postscript"
};
  if (Object.hasOwn(oldBrandPages, path)) {
    u.pathname = oldBrandPages[path];
    return Response.redirect(u.href, 301);
  }
  const brandPages = {
  "": "brand-public-home.html",
  "/accountability/change-org": "brand-entry-change-org.html",
  "/privacy": "brand-privacy.html",
  "/mark": "brand-mark.html",
  "/encryption": "brand-encryption.html",
  "/data-deletion": "brand-data-deletion.html",
  "/accountability": "brand-entry-comparison.html",
  "/brand/mockups/change-org": "brand-entry-change-org.html",
  "/brand/mockups/encryption": "brand-entry-encryption.html",
  "/brand/mockups/comparison": "brand-entry-comparison.html",
  "/famous": "brand-entry-archive.html",
  "/why-we-exist": "brand-public-why.html",
  "/social-media-and-apologies": "brand-public-social.html",
  "/how-apologies-work": "brand-public-guide.html",
  "/psychology-of-apology": "brand-public-psychology.html",
  "/how-it-works": "brand-public-how.html",
  "/brand/signal": "brand-signal-editions.html",
  "/brand": "brand-hub.html",
  "/brand/logo": "brand-logo.html",
  "/brand/logo/studies": "brand-explorations.html",
  "/brand/logo/postscript": "brand-postscript.html",
  "/brand/mockups/recipient-previews": "brand-entry-recipient-previews.html",
  "/brand/mockups/history": "brand-entry-history.html",
  "/brand/mockups/archive": "brand-entry-archive.html",
  "/brand/mockups/reasons": "brand-entry-reasons.html",
  "/brand/mockups/handsets": "brand-entry-handsets.html",
  "/brand/mockups/flows": "brand-entry-flows.html",
  "/brand/mockups/home": "brand-entry-home.html",
  "/brand/mockups/why": "brand-entry-why.html",
  "/brand/mockups/how": "brand-entry-how.html",
  "/brand/mockups/thread": "brand-thread.html",
  "/brand/mockups/signal": "signal.html",
  "/brand/mockups/airmail": "airmail.html",
  "/brand/mockups/interval": "interval.html",
  "/brand/mockups/storyboards": "apology-brand.html"
};
  const story = path.match(/^\/famous\/([a-z-]+)$/);
  if (story) {
    u.pathname = '/stories/' + story[1] + '.html';
    return env.ASSETS.fetch(new Request(u, req));
  }
  if (Object.hasOwn(brandPages, path)) {
    u.pathname = '/branding/' + brandPages[path];
    const page = await env.ASSETS.fetch(new Request(u, req));
    return page;
  }
  if (path === '/thread' && ['GET', 'HEAD'].includes(req.method)) {
    const intent = u.searchParams.get('intent');
    if (['offer', 'request'].includes(intent)) {
      return Response.redirect('https://apolojee.com/write?intent=' + intent, 302);
    }
  }
  // The account session and CSRF token belong on the canonical origin only.
  if (/^\/write(?:\/(?:auth|session|resend|drafts\/[a-f0-9-]{36}))?$/.test(path)) {
    if (u.hostname !== 'apolojee.com') {
      if (req.method !== 'GET') return new Response(null, {status: 404});
      return Response.redirect('https://apolojee.com' + u.pathname + u.search, 302);
    }
    if (req.method === "POST" && path.startsWith("/write/drafts/") &&
        /^multipart\/form-data/i.test(req.headers.get("content-type") || "")) {
      const length = Number(req.headers.get("content-length"))
      if (!Number.isSafeInteger(length) || length < 1 || length > 32000000) {
        return new Response(null, {status:413,headers})
      }
    }
    // Overwrite any caller-supplied value before crossing the private binding.
    if (req.method === "POST" && path.startsWith("/write/drafts/")) {
      const forwarded = new Request(req)
      forwarded.headers.set("X-Apolojee-Photo-IP", req.headers.get("CF-Connecting-IP") || "")
      return env.PHOENIX.fetch(forwarded)
    }
    const response = await env.PHOENIX.fetch(req);
    // Keep guest writing available while the existing Thread origin is upgraded.
    if (path !== '/write' || req.method !== 'GET' || response.status !== 404) return response;
  }
  if (path === '/write') {
    const intent = u.searchParams.get('intent');
    if (!['offer', 'request'].includes(intent)) return Response.redirect(u.origin + '/', 302);
    u.pathname = '/writer/' + intent + '.html';
    u.search = '';
    return env.ASSETS.fetch(new Request(u, req));
  }
  if (/^\/thread(?:\/card\/[a-f0-9-]{36}(?:\/image\.png)?)?\/?$/.test(u.pathname) || u.pathname.startsWith('/thread-assets/') || u.pathname.startsWith('/api/thread/')) {
    let response = await env.PHOENIX.fetch(req);
    if (path === '/thread' && req.method === 'GET' && response.ok) {
      // The Phoenix origin can roll out independently of the static site.
      const head = await env.ASSETS.fetch(new URL('/brand-assets/share/thread.html', u));
      if (head.ok) {
        const metadata = await head.text();
        const rewrite = new HTMLRewriter();
        for (const selector of ['head title', 'head meta[property^="og:"]', 'head meta[name^="twitter:"]',
          'head meta[name="description"]', 'head meta[name="robots"]', 'head link[rel="canonical"]']) {
          rewrite.on(selector, { element(tag) { tag.remove(); } });
        }
        response = rewrite.on('head', {
          element(tag) { tag.append(metadata, {html: true}); }
        }).transform(response);
      }
    }
    return response;
  }
  if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
  if(req.headers.get('Origin') && req.headers.get('Origin')!==u.origin)return error('Access denied.',403);
  const match=/^\/api\/exchange\/([a-f0-9]{32})$/.exec(u.pathname);
  const token=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
  if(!match||!(/^[a-f0-9]{64}$/.test(token)))return error('This private link is invalid or expired.',404);
  const id=match[1],digest=await hash(token);
  let b;
  if(req.method!=='GET'){
   if(!req.headers.get('Content-Type')?.startsWith('application/json'))return error('Use JSON.',415);
   const raw=await req.text();if(raw.length>16000)return error('Message too long.',413);
   try{b=JSON.parse(raw)}catch{return error('Invalid request.',400)}
   if(!b||typeof b!=='object')return error('Invalid request.',400)
  }
  if(req.method==='PUT'){
   if(!['offer','request'].includes(b.kind)||![b.from,b.to].every(s=>valid(s,60))||!valid(b.message))return error('Enter both names and a message of up to 2,000 characters.',400);
   if(!(await env.CREATES.limit({key:req.headers.get('CF-Connecting-IP')||'unknown'})).success)return error('Please wait a minute before starting another exchange.',429);
   const recipient=await hash('apolojee-invite-v1/'+token);
   const data={kind:b.kind,from:b.from.trim(),to:b.to.trim(),message:b.message.trim()};
   await env.DB.prepare('INSERT OR IGNORE INTO exchanges VALUES (?,?,?,?,0,?)').bind(id,digest,await hash(recipient),Date.now()+90*86400000,JSON.stringify(data)).run()
  }
  const row=await env.DB.prepare('SELECT * FROM exchanges WHERE id=? AND expires>?').bind(id,Date.now()).first();
  const role=row?.sender_hash===digest?'sender':row?.recipient_hash===digest?'recipient':null;
  if(!role)return error('This private link is invalid or expired.',404);
  const data=JSON.parse(row.payload);
  if(req.method==='GET'||(req.method==='PUT'&&role==='sender'))return json({role,data,revision:row.revision,expires:row.expires,...(role==='sender'?{invite:await hash('apolojee-invite-v1/'+token)}:{})});
  if(req.method!=='POST')return error('Method unavailable.',405);
  const recipient=role==='recipient';
  const choices=recipient?(data.kind==='offer'?['accept','decline','reciprocal']:['reply','conditional','decline']):['agree','disagree','own'];
  if(recipient?row.revision!==0:row.revision!==1||data.response?.choice!=='conditional')return error('This exchange has already moved on. Refresh to see the latest reply.',409);
  if(!choices.includes(b.choice)||typeof b.note!=='string'||b.note.length>2000||(!['accept','decline','agree','disagree'].includes(b.choice)&&!valid(b.note))||(b.choice==='conditional'&&!valid(b.condition)))return error('Complete the response before sending.',400);
  data[recipient?'response':'answer']={choice:b.choice,note:b.note.trim(),...(b.choice==='conditional'?{condition:b.condition.trim()}:{})};
  const result=await env.DB.prepare('UPDATE exchanges SET payload=?,revision=revision+1 WHERE id=? AND revision=? AND expires>?').bind(JSON.stringify(data),id,row.revision,Date.now()).run();
  return result.meta.changes?json({ok:true}):error('A response was already received. Refresh to see it.',409)
 }
}
