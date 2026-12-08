// Mango remote browser — private, local-only, single owner session.
import http from "node:http";
import fs from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {timingSafeEqual,createHash,randomBytes} from "node:crypto";
import {lookup} from "node:dns/promises";
import {isIP,connect as tcpConnect} from "node:net";
import {chromium} from "playwright";
const PORT=8765,LOCAL="http://127.0.0.1:"+PORT,MANGO="https://mango-apple-banana.github.io";
const secret=process.env.MANGO_BROWSER_KEY||randomBytes(32).toString("hex");
if(secret.length<32)throw Error("Set MANGO_BROWSER_KEY to a random secret (32+ characters).");
if(process.getuid?.()===0)throw Error("Run as a regular non-root user, not root.");
const hosts=new Set((process.env.MANGO_BROWSER_HOSTS||"en.wikipedia.org,upload.wikimedia.org,developer.mozilla.org,example.com").split(",").map(x=>x.trim().toLowerCase()).filter(x=>/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/.test(x)&&!isIP(x)&&!x.endsWith(".local")&&!x.endsWith(".internal")&&!x.endsWith(".localhost")));
if(!hosts.size)throw Error("Configure approved website hostnames.");
const W=1200,H=750;let browser,context,pages=[],active=0,inFlight=false,last=Date.now(),egress;const sockets=new Set();
const hash=s=>createHash("sha256").update(s).digest(),auth=r=>timingSafeEqual(hash(r.headers.authorization||""),hash("Bearer "+secret));
function publicIP(ip){if(isIP(ip)!==4)return false;const [a,b,c]=ip.split(".").map(Number);return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===88&&c===99)||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19)||a===198&&b===51&&c===100||a===203&&b===0&&c===113)}
async function permitted(raw){try{const u=new URL(raw);if(u.protocol!=="https:"||u.port||u.username||u.password||!hosts.has(u.hostname))return false;const addrs=await lookup(u.hostname,{all:true,family:4});return addrs.length>0&&addrs.every(x=>publicIP(x.address))}catch{return false}}
// Only HTTPS CONNECT to approved public IPv4 destinations. Resolve once and pin the TCP connect.
async function startEgress(){
 const server=http.createServer((req,res)=>{res.writeHead(403);res.end("HTTPS only")});
 server.on("connect",async(req,client,head)=>{try{const target=new URL("https://"+req.url);if(!/^[a-z0-9.-]+:443$/i.test(req.url)||target.username||target.password||target.pathname!=="/"||target.search||target.hash||target.port||!hosts.has(target.hostname))throw Error("Denied");const ips=await lookup(target.hostname,{all:true,family:4});if(!ips.length||ips.some(x=>!publicIP(x.address)))throw Error("Denied");if(client.destroyed)return;const upstream=tcpConnect(443,ips[0].address);sockets.add(client);sockets.add(upstream);const cleanup=()=>{sockets.delete(client);sockets.delete(upstream);client.destroy();upstream.destroy()};client.on("error",cleanup);upstream.on("error",cleanup);client.on("close",cleanup);upstream.on("close",cleanup);upstream.setTimeout(120000,cleanup);upstream.once("connect",()=>{client.write("HTTP/1.1 200 Connection Established\r\n\r\n");if(head.length)upstream.write(head);upstream.pipe(client);client.pipe(upstream)})}catch{client.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n")}});
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve)});egress=server;return server.address().port
}
async function stop(){let b=browser;browser=context=null;pages=[];active=0;if(b)await b.close().catch(()=>{});for(const socket of sockets)socket.destroy();sockets.clear();if(egress){egress.close();egress=null}}
async function start(){if(browser?.isConnected())return;await stop();const proxyPort=await startEgress();try{browser=await chromium.launch({headless:true,chromiumSandbox:true,...(process.env.MANGO_CHROMIUM_PATH?{executablePath:process.env.MANGO_CHROMIUM_PATH}:{}),proxy:{server:"http://127.0.0.1:"+proxyPort,bypass:"<-loopback>"},args:["--proxy-bypass-list=<-loopback>","--disable-quic","--force-webrtc-ip-handling-policy=disable_non_proxied_udp","--disable-background-networking"]})}catch(e){await stop();throw e}context=await browser.newContext({viewport:{width:W,height:H},deviceScaleFactor:1,acceptDownloads:false,serviceWorkers:"block",permissions:[]});context.setDefaultTimeout(5000);context.setDefaultNavigationTimeout(12000);
 await context.route("**/*",async route=>{try{if(await permitted(route.request().url()))await route.continue();else await route.abort("blockedbyclient")}catch{await route.abort().catch(()=>{})}});
 await context.routeWebSocket("**/*",ws=>ws.close({code:1008,reason:"WebSocket unavailable in private browser"}));
 context.on("page",p=>{if(pages.length>=5){p.close().catch(()=>{});return}pages.push(p);active=pages.length-1;p.on("dialog",d=>d.dismiss().catch(()=>{}));p.on("download",d=>d.cancel().catch(()=>{}));p.on("close",()=>{const idx=pages.indexOf(p);if(idx<0)return;pages.splice(idx,1);active=Math.max(0,Math.min(active-(idx<active?1:0),pages.length-1))})});await context.newPage()}
async function run(d){if(!d||typeof d!=="object"||typeof d.op!=="string")throw Error("Invalid command");last=Date.now();if(d.op==="health")return {ok:true,hosts:[...hosts]};if(d.op==="disconnect"){await stop();return {ok:true}}if(d.op==="navigate"&&!await permitted(d.url))throw Error("This HTTPS website is not approved by the owner.");await start();if(!pages.length)await context.newPage();let p=pages[active];const xy=()=>[Math.max(0,Math.min(W-1,Number(d.x)||0)),Math.max(0,Math.min(H-1,Number(d.y)||0))];
 switch(d.op){
 case "navigate":await p.goto(d.url,{waitUntil:"domcontentloaded"});break;
 case "back":await p.goBack({waitUntil:"domcontentloaded"});break;
 case "forward":await p.goForward({waitUntil:"domcontentloaded"});break;
 case "reload":await p.reload({waitUntil:"domcontentloaded"});break;
 case "new":if(pages.length>=5)throw Error("Five-tab limit");await context.newPage();break;
 case "switch":if(!Number.isInteger(d.index)||!pages[d.index])throw Error("Unknown tab");active=d.index;break;
 case "close":await p.close();if(!pages.length)await context.newPage();break;
 case "click":await p.mouse.click(...xy(),{clickCount:d.double?2:1});break;
 case "wheel":await p.mouse.move(...xy());await p.mouse.wheel(Math.max(-1200,Math.min(1200,+d.dx||0)),Math.max(-1200,Math.min(1200,+d.dy||0)));break;
 case "type":if(typeof d.text!=="string"||d.text.length>2000)throw Error("Text too long");await p.keyboard.insertText(d.text);break;
 case "key":if(!/^(?:Backspace|Delete|Enter|Tab|Escape|Arrow(?:Left|Right|Up|Down)|Home|End|PageUp|PageDown|Space|Control\+a|Control\+z|Control\+Shift\+z|Shift\+Tab)$/.test(d.key))throw Error("Unsupported key");await p.keyboard.press(d.key);break;
 case "frame":break;
 default:throw Error("Unknown operation")
 }
 p=pages[active];if(!p)throw Error("Tab closed");let image=await p.screenshot({type:"jpeg",quality:68,timeout:5000});const tabs=await Promise.all(pages.map(async q=>({title:(await q.title().catch(()=>"" )).slice(0,80)||"New tab",url:q.url()})));return {ok:true,tabs,active,url:p.url(),width:W,height:H,image:image.toString("base64")}}
const script=await fs.readFile(fileURLToPath(new URL("./mango-remote-browser.js",import.meta.url)),"utf8");
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mango Browser – Private remote session</title><style>body{font:15px system-ui;background:#161e2b;color:#f2f5ff;margin:24px}button,input{font:inherit;padding:9px;border:1px solid #65728b;border-radius:7px;background:#253349;color:inherit}button{cursor:pointer}input{max-width:100%;box-sizing:border-box}button:disabled{opacity:.5}label{display:flex;flex-direction:column;gap:4px;margin:6px}button:hover{background:#465c78}.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}a{color:#ffc55d}</style><main id="remoteRoot"></main><script src="/client.js"></script></html>';
function send(res,status,d,origin){res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...(origin===MANGO||origin===LOCAL?{"Access-Control-Allow-Origin":origin,"Vary":"Origin","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Private-Network":"true"}:{})});res.end(JSON.stringify(d))}
http.createServer(async(req,res)=>{let origin=req.headers.origin||"",path=req.url;
 if(req.headers.host!=="127.0.0.1:"+PORT){send(res,403,{error:"Local loopback only"},origin);return}
 if(req.method==="GET"&&(path==="/"||path==="/client.js")){res.writeHead(200,{"Content-Type":path==="/"?"text/html; charset=utf-8":"text/javascript; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'","X-Content-Type-Options":"nosniff"});res.end(path==="/"?html:script);return}
 if(origin!==MANGO&&origin!==LOCAL){send(res,403,{error:"Unauthorized origin"},origin);return}
 if(req.method==="OPTIONS"&&path==="/api"){send(res,204,{},origin);return}
 if(req.method!=="POST"||path!=="/api"){send(res,404,{error:"Unknown route"},origin);return}
 if(!auth(req)){send(res,401,{error:"Invalid private access key"},origin);return}
 if(inFlight){send(res,429,{error:"Browser is busy"},origin);return}
 inFlight=true;try{let chunks=[],total=0;for await(const chunk of req){total+=chunk.length;if(total>16384)throw Error("Request too large");chunks.push(chunk)}const data=JSON.parse(Buffer.concat(chunks).toString("utf8"));const result=await run(data);send(res,200,result,origin)}catch(e){send(res,400,{error:String(e.message||"Request failed").slice(0,500)},origin)}finally{inFlight=false}
}).listen(PORT,"127.0.0.1",()=>console.log("Private Mango Browser:",LOCAL,"\nApproved hosts:",[...hosts].join(", "),"\nPrivate access key (keep it private):",secret));
setInterval(()=>{if(!inFlight&&browser&&Date.now()-last>5*60*1000)stop()},30000).unref();
process.on("SIGINT",async()=>{await stop();process.exit()});process.on("SIGTERM",async()=>{await stop();process.exit()});
