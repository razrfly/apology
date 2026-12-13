const {chromium}=require("playwright")
const fs=require("node:fs")
const path=require("node:path")
process.chdir(__dirname)
const logo='<span class="logo"><i></i>apolojee</span>'
const art=`*{box-sizing:border-box}body{margin:0;color:#181b16;font:500 42px/1.2 -apple-system,BlinkMacSystemFont,Arial,sans-serif}
article{width:1200px;height:630px;position:relative;overflow:hidden;background:#f6f7ee;padding:55px 68px}
.logo{display:inline-flex;align-items:center;font-size:53px;letter-spacing:-1.7px;font-weight:720;line-height:1}
i{display:inline-block;width:81px;height:81px;background:currentColor;mask:url(data:image/svg+xml;base64,${fs.readFileSync('postscript.svg').toString('base64')}) center/contain no-repeat;margin-right:5px}
h1{font-size:112px;line-height:1;letter-spacing:-3px;margin:0;font-weight:730}
footer{position:absolute;bottom:0;left:0;right:0;padding:37px 70px;background:#d3ff44;font-weight:600;letter-spacing:-1.6px}
.A h1{margin-top:57px}.A .logo{margin-left:-9px}
.B{background:#151617;color:#f4f4eb}
.B h1{font-size:97px;margin-top:69px;line-height:1.04;letter-spacing:-2px}
.B img{position:absolute;width:420px;right:28px;top:174px;filter:drop-shadow(0 18px 22px #0006);transform:rotate(-8deg)}
.B p{color:#d3ff44;font-size:44px;letter-spacing:-1px;margin:52px 0 0}
.C{background:#d3ff44;text-align:center;padding:47px}
.C h1{font:normal 109px/1.03 Georgia;letter-spacing:-3px;margin:51px 0 35px}
.C h1 em{font-weight:normal}
.C p{margin:0;font-size:44px;letter-spacing:-1.4px;font-weight:630}
.D{background:#fff;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:0;text-align:center}
.D img{width:307px;filter:drop-shadow(0 12px 10px #181b1620)}
.D h1{font-size:86px;letter-spacing:-2px;line-height:1.04;margin:18px 0 30px}
.D .logo{font-size:43px;letter-spacing:-2px}.D i{width:63px;height:63px}
`
const kinds=['apology','request']
const titles=['Jeff sent you an apology','Jeff asked you for an apology']
const labels=['A · Signal Direct','B · After dark','C · In my own words','D · Sealed letter']
function card(v,k){
const copy=[
 [`Jeff sent you<br>an apology.`,`Jeff asked you for<br>an apology.`],
 [`An apology<br>from Jeff.`,`Jeff is asking<br>for an apology.`],
 [`I wrote you<br><em>an apology.</em>`,`I’d like to ask for<br><em>an apology.</em>`],
 [`Jeff wrote you<br>an apology.`,`Jeff wrote to ask<br>for an apology.`]
][v][k]
return [
`${logo}<h1>${copy}</h1><footer>Read the letter when you’re ready.</footer>`,
`${logo}<img src="envelope-dark.png"><h1>${copy}</h1><p>Read in private. Reply if you want.</p>`,
`${logo}<h1>${copy}</h1><p>From Jeff</p>`,
`<img src="envelope-lime.png"><h1>${copy}</h1>${logo}`][v]
}
const letters="ABCD"
const base='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
const shell=`*{box-sizing:border-box}body{background:#edf0e9;margin:0;padding:32px;color:#181b16;font:16px/1.45 -apple-system,BlinkMacSystemFont,Arial,sans-serif}main{max-width:1220px;margin:auto}h1{font-size:35px;letter-spacing:-1.5px;margin:0 0 8px}h2{font-size:18px;letter-spacing:-.3px;margin:0 0 10px}p{margin:0 0 20px;color:#51594a}a{color:inherit;text-underline-offset:4px}img{display:block;width:100%}.grid,.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}.grid section{min-width:0}.grid img{border-radius:12px}.grid a:hover img{outline:2px solid #181b16}nav{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:26px}nav a{min-height:48px;display:grid;place-items:center;padding:0 16px;border:1px solid #bac1b2;border-radius:32px;font-weight:600;text-decoration:none}nav a:hover,nav [aria-current]{background:#181b16;color:#d3ff44}
.chat{border-radius:15px;padding:22px;background:#ebe5da;display:flex;flex-direction:column;align-items:flex-start;gap:9px}
.chat>span{font-size:14px;color:#51594a;font-weight:600}.bubble{max-width:100%;width:310px;display:block;text-decoration:none;background:white;border-radius:14px;padding:5px;overflow:hidden;box-shadow:0 1px 3px #0001}
.bubble img{border-radius:9px 9px 0 0}.meta{padding:10px 12px;font-size:15px;background:#f1f3f2;border-radius:0 0 10px 10px}.meta small{display:block;color:#575e57}.meta b{display:block}.mess{background:#fff}.mess .bubble{padding:0;border-radius:18px}.mess .meta{background:#f0f2f5}.mess img{border-radius:0}.chat a:hover{outline:2px solid #51594a}
section{margin-bottom:20px}.pair .chat{align-items:center}details{margin-top:22px}summary{cursor:pointer;padding:15px 0;font-weight:650}details img{max-width:510px}
@media(max-width:780px){body{padding:17px}.grid,.pair{grid-template-columns:1fr;gap:12px}.chat{padding:12px}nav a{font-size:14px;padding:0 11px}h1{font-size:29px}}`
function write(name,css,html){fs.writeFileSync(name+'.html','<!doctype html>'+base+'<title>Apolojee · Invitation cards</title><style>'+css+'</style>'+html)}
function show(k,chat){
let links=['Apologies','Requests','Apologies in chat','Requests in chat']
let nav=links.map((s,i)=>`<a ${i===k+2*chat?'aria-current="page"':''} href="${['index','request','chat','chat-request'][i]}.html">${s}</a>`).join('')
let sections=labels.map((s,v)=>{
const img=`<img src="${letters[v]}-${kinds[k]}.png" alt="${titles[k]}">`
const chats=['WhatsApp','Messenger'].map((app,i)=>`<div class="chat ${i?'mess':''}"><span>${app}</span><a class="bubble" href="${letters[v]}-${kinds[k]}.png">${img}<div class="meta"><b>${titles[k]}</b><small>apolojee.com</small></div></a></div>`).join('')
return `<section><h2>${s}</h2>${chat?'<div class="pair">'+chats+'</div>':'<a href="'+letters[v]+'-'+kinds[k]+'.png">'+img+'</a>'}</section>`
}).join('')
write(chat?k?'chat-request':'chat':k?'request':'index',shell,`<main><h1>Private invitations</h1><p>Fictional sender · ${chat?'Simulated chat previews. Actual crops and titles vary by app.':'1200 × 630 · Select a card for the full image.'}</p><nav>${nav}</nav><div class="${chat?'':'grid'}">${sections}</div><details><summary>Compare with the live neutral card</summary><img src="thread-a40dedb3dc.png"></details></main>`)
}
;(async()=>{
let browser=await chromium.launch({channel:'chrome'})
try{
let page=await browser.newPage({viewport:{width:1200,height:630}})
const go=n=>page.goto('file://'+path.resolve(n+'.html'))
for(let k=0;k<2;k++){
for(let v=0;v<4;v++){
const n=letters[v]+'-'+kinds[k]
write(n,art,`<article class="${letters[v]}">${card(v,k)}</article>`)
await go(n)
await page.screenshot({path:n+'.png'})
}
show(k,0);show(k,1)
}
write('compare',shell+'.grid{gap:16px}section{margin:0}body{padding:20px}h2{margin-bottom:5px;font-size:16px}', '<div class="grid">'+labels.map((s,v)=>kinds.map((kind,k)=>`<section><h2>${s} · ${kind}</h2><img src="${letters[v]}-${kind}.png"></section>`).join('')).join('')+'</div>')
await page.setViewportSize({width:980,height:1171})
await go('compare')
await page.screenshot({path:'compare.png'})
for (let width of [375,1280])for(let n of ['index','request','chat','chat-request']){
await page.setViewportSize({width,height:820});await go(n)
if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&Array.from(document.images).every(i=>i.naturalWidth===1200)))throw Error(n)
}
}finally{await browser.close()}
})()
