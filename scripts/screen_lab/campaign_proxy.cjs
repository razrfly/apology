// Adapt loopback HTTP to the canonical Worker request and substitute a local
// Nginx socket for the private network binding. No requests leave loopback.
const http = require("node:http")
const fs = require("node:fs")
const {once} = require("node:events")
const {spawn} = require("node:child_process")
const {tmpdir} = require("node:os")
const {join} = require("node:path")
const assert = require("node:assert/strict")
const {guard} = require("./guard.cjs")
const canonical = "https://apolojee.com"

async function proxy(bin, base) {
  const edge = (await import("../../cloudflare/worker.js")).default
  const ingress = (await import("../../cloudflare/production-ingress/worker.js")).default
  const dir = fs.mkdtempSync(join(tmpdir(),"campaign-proxy-"))
  const socketPath = join(dir,"origin.sock")
  const upstream = new URL(base).host
  const snippet = fs.readFileSync("cloudflare/production-ingress/campaign.nginx.conf","utf8")
  const config = `daemon off; worker_processes 1; pid nginx.pid;
    error_log stderr; events { worker_connections 1024; } http {
      client_body_temp_path body; proxy_temp_path proxy; fastcgi_temp_path fastcgi;
      scgi_temp_path scgi; uwsgi_temp_path uwsgi;
      server { listen unix:${socketPath}; access_log off;
        ${snippet.replace("CAMPAIGN_UPSTREAM",upstream)}
        location / {return 404;}
      }
    }`
  fs.writeFileSync(join(dir,"nginx.conf"),config)
  const nginx = spawn(bin,["-p",dir+"/","-e","stderr","-c","nginx.conf"],{stdio:["ignore","ignore","inherit"]})
  let spawnFailed = false
  nginx.on("error", () => { spawnFailed = true })
  const sockets = new Set()
  const server = http.createServer()
  const gates = {edge:"1",ingress:"1"}
  const metrics = {upgrades:0,polls:0}
  let closing = false
  const close = async () => {
    closing = true
    for(const socket of sockets) socket.destroy()
    server.close()
    if(nginx.exitCode === null && nginx.kill()) await once(nginx,"exit")
    fs.rmSync(dir,{recursive:true,force:true})
  }
  try {
    for(let i=0;i<100 && !spawnFailed && !fs.existsSync(socketPath);i++) await new Promise(resolve=>setTimeout(resolve,25))
    assert(fs.existsSync(socketPath),"Local Nginx did not start")
    server.listen(0,"127.0.0.1")
    await once(server,"listening")
    const address = "http://127.0.0.1:"+server.address().port
    function dispatch(req, socket, head) {
      const headers = new Headers(req.headers)
      headers.set("host","apolojee.com")
      if(headers.get("origin") === address) headers.set("origin",canonical)
      const body = ["GET","HEAD"].includes(req.method) ? undefined : req
      const request = new Request(canonical+req.url,{method:req.method,headers,body,duplex:"half"})
      function forward(r) {
        const url = new URL(r.url)
        assert.equal(url.origin,"http://apolojee.com")
        return new Promise((resolve,reject)=>{
          const outgoing = http.request({socketPath,path:url.pathname+url.search,
            method:r.method,headers:Object.fromEntries(r.headers),agent:false})
          outgoing.on("error",reject)
          outgoing.on("upgrade",(res,peer,bytes)=>{
            metrics.upgrades++
            socket.write("HTTP/1.1 101 Switching Protocols\r\n")
            for(const [key,value] of Object.entries(res.headers)) socket.write(key+": "+value+"\r\n")
            socket.write("\r\n")
            socket.write(bytes)
            peer.write(head)
            socket.pipe(peer).pipe(socket)
            socket.on("close",()=>peer.destroy())
            peer.on("error",()=>socket.destroy())
            resolve(null)
          })
          outgoing.on("response",res=>{
            if(url.pathname === "/live/longpoll") metrics.polls++
            const empty = [204,304].includes(res.statusCode) || r.method === "HEAD"
            resolve(new Response(empty ? null : res,{status:res.statusCode,headers:res.headers}))
          })
          if(r.body) require("node:stream").Readable.fromWeb(r.body).pipe(outgoing)
          else outgoing.end()
        })
      }
      return edge.fetch(request,{PUBLIC_CAMPAIGNS:gates.edge,PHOENIX:{
        fetch:r=>ingress.fetch(r,{PUBLIC_CAMPAIGNS:gates.ingress,MINI:{fetch:forward}})
      }})
    }
    server.on("connection",s=>{sockets.add(s);s.on("close",()=>sockets.delete(s));s.on("error",()=>s.destroy())})
    server.on("upgrade",(req,socket,head)=>{
      dispatch(req,socket,head).then(response=>{if(response) socket.destroy()}).catch(()=>socket.destroy())
    })
    server.on("request",async(req,res)=>{
      try {
        if(req.url === "/assets/js/app.js") {
          const version = fs.readFileSync("priv/writer-version","utf8").trim()
          assert.match(version,/^[a-f0-9]{64}$/)
          res.setHeader("Content-Type","text/javascript")
          return res.end(fs.readFileSync("cloudflare/writer-archive/releases/"+version+"/app.js"))
        }
        const response = req.url.startsWith("/brand-assets/")
          ? await fetch(base+req.url,{redirect:"manual"}) : await dispatch(req)
        res.writeHead(response.status,Object.fromEntries(response.headers))
        res.end(Buffer.from(await response.arrayBuffer()))
      } catch (error) { if (!closing) console.log("Proxy request failed",error.name); res.destroy() }
    })
    async function rollback() {
      fs.writeFileSync(join(dir,"nginx.conf"),config.replace(snippet.replace("CAMPAIGN_UPSTREAM",upstream),""))
      nginx.kill("SIGHUP")
      for (let i=0;i<60;i++) {
        const response = await fetch(address+"/campaigns",{redirect:"manual"})
        await response.body?.cancel()
        if (response.status === 404) return
        await new Promise(resolve=>setTimeout(resolve,50))
      }
      throw new Error("Nginx continued forwarding after rollback")
    }
    return {address,gates,metrics,close,rollback}
  } catch(error) {
    await close()
    throw error
  }
}

async function rehearsal(bin, {base,browser,first}) {
  const {address,gates,metrics,close,rollback} = await proxy(bin,base)
  let context
  try {
    context = await browser.newContext({storageState:await first.context().storageState(),serviceWorkers:"block"})
    let blocked = false
    await guard(context,address,()=>{blocked=true})
    const page = await context.newPage()
    page.setDefaultTimeout(12000)
    const url = address+"/i/anthropic"
    const response = await page.goto(url)
    assert.equal(response.status(),200)
    assert.match(response.headers()["cache-control"],/no-store/)
    await page.waitForSelector(".phx-connected #signature")
    assert(metrics.upgrades > 0)
    await page.check("#signature_is_anonymous")
    await page.getByRole("button",{name:"Sign privately"}).click()
    await first.waitForSelector("#withdraw")
    await page.routeWebSocket("**/live/websocket*",socket=>socket.close())
    await page.reload()
    await page.waitForSelector(".phx-connected #withdraw")
    assert(metrics.polls > 0)
    await page.click("#withdraw")
    await first.waitForSelector("#signature")
    await page.goto(address+"/campaigns/new")
    const rejected = await page.evaluate(async () =>
      (await fetch("/campaigns/drafts",{method:"POST",body:new URLSearchParams({"draft[title]":"no token"})})).status)
    assert.equal(rejected,403)
    await page.fill("#draft_title","Private proxy canary")
    await page.click("#save-draft")
    await page.waitForSelector("#drafts .entry")
    await page.click("#drafts .entry")
    assert.equal(await page.inputValue("#draft_title"),"Private proxy canary")
    assert.equal(await page.locator("meta[property^='og:'],#share,#sign").count(),0)
    const privateURL = page.url()
    const saved = await context.cookies()
    await page.goto(address+"/campaigns")
    await context.clearCookies()
    await page.goBack()
    await page.waitForFunction(()=> !document.body.hidden && !document.querySelector("#campaign-editor"))
    assert(!(await page.content()).includes("Private proxy canary"))
    await context.addCookies(saved)
    await page.goto(privateURL)
    await page.fill("#draft_title","Updated fixture")
    await page.click("#save-draft")
    await page.click("#drafts .entry")
    assert.equal(await page.inputValue("#draft_title"),"Updated fixture")
    await page.click("details summary")
    await page.click("#delete-draft")
    await page.waitForSelector("#drafts",{state:"attached"})
    assert.equal(await page.locator("#drafts .entry").count(),0)
    for (const layer of ["edge","ingress"]) {
      gates[layer]="0"
      assert.equal((await page.goto(url)).status(),404)
      gates[layer]="1"
    }
    assert.equal((await page.goto(url)).status(),200)
    await page.goto("about:blank")
    await rollback()
    assert(!blocked)
    console.log("Local Worker chain, Nginx, pinned JS, both transports, draft CRUD and gate rollback passed")
  } finally {
    try {
      await context?.close()
    } finally {
      await close()
    }
  }
}
module.exports = {rehearsal}
