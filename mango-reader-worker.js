// Deploy as a Cloudflare Worker module. Set a private MANGO_READER_KEY secret (24+ characters).
// Read-only public documentation reader; not a general-purpose forwarding proxy.
const ORIGIN="https://mango-apple-banana.github.io";
const MAX_BYTES=2*1024*1024;
const MAX_TEXT=18000;
const SAFE_HOSTS={
 "en.wikipedia.org": /^\/wiki\/(?![^/]*:)[^/]+$/,
 "developer.mozilla.org": /^\/en-US\/docs(?:\/[A-Za-z0-9_.%~+()-]+)+\/?$/
};
function approved(raw){
 try{const u=new URL(raw);if(u.protocol!=="https:"||u.port||u.username||u.password||u.search)return null;
 const re=SAFE_HOSTS[u.hostname];if(!re||!re.test(u.pathname)||u.pathname.length>700)return null;
 const decoded=decodeURIComponent(u.pathname);if(!re.test(decoded)||decoded.includes("\\")||decoded.includes("\0")||/%[0-9a-f]{2}/i.test(decoded))return null;
 u.hash="";return u;
 }catch{return null}
}
function headers(origin){return {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Vary":"Origin",...(origin===ORIGIN?{"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"GET, OPTIONS","Access-Control-Max-Age":"600"}:{})}}
function reply(data,status,origin){return new Response(JSON.stringify(data),{status,headers:headers(origin)})}
async function keyEqual(a,b){if(typeof b!=="string"||b.length<24||a.length>512||b.length>512)return false;const enc=new TextEncoder(),[x,y]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(a)),crypto.subtle.digest("SHA-256",enc.encode(b))]);const aa=new Uint8Array(x),bb=new Uint8Array(y);let n=0;for(let i=0;i<aa.length;i++)n|=aa[i]^bb[i];return n===0}
async function limitedText(r){const reader=r.body?.getReader();if(!reader)return "";let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES)throw Error("Page is too large");chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}return new TextDecoder().decode(await new Blob(chunks).arrayBuffer())}
async function extract(html,url){let title="",text="",links=[];const parts=[];
 const append=t=>{if(text.length<MAX_TEXT)text+=t.slice(0,MAX_TEXT-text.length)};
 const blocks={element(e){append("\n\n");e.onEndTag(()=>append("\n"))},text(t){append(t.text)}};
 const anchors={element(e){const href=e.getAttribute("href");if(!href||links.length>=30)return;try{const u=approved(new URL(href,url).href);if(u&&u.href!==url.href&&!links.includes(u.href))links.push(u.href)}catch{}}};
 let parser=new HTMLRewriter().on("title",{text(t){if(title.length<200)title+=t.text.slice(0,200-title.length)}}).on("a",anchors);
 for(const selector of ["h1","h2","h3","p","pre","blockquote"])parser=parser.on(selector,blocks);
 await parser.transform(new Response(html,{headers:{"Content-Type":"text/html;charset=utf-8"}})).arrayBuffer();
 return {title:title.trim()||url.hostname,text:text.replace(/[\t ]+/g," ").replace(/\n{3,}/g,"\n\n").trim(),links,source:url.href,limited:text.length>=MAX_TEXT,notice:"Read-only extract. See the original page for complete content, authors and licensing."};
}
export default {async fetch(request,env){
 const origin=request.headers.get("Origin"),u=new URL(request.url);
 if(origin!==ORIGIN)return reply({error:"Mango website origin required"},403,origin);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:headers(origin)});
 if(request.method!=="GET")return reply({error:"Read-only GET requests only"},405,origin);
 if(u.pathname!=="/read"&&u.pathname!=="/health")return reply({error:"Unknown endpoint"},404,origin);
 if(!await keyEqual(request.headers.get("Authorization")||"","Bearer "+(env.MANGO_READER_KEY||""))||!env.MANGO_READER_KEY||env.MANGO_READER_KEY.length<24)return reply({error:"Reader key missing or incorrect"},401,origin);
 if(u.pathname==="/health")return reply({ok:true,service:"Mango Reader",version:1},200,origin);
 let target=approved(u.searchParams.get("url"));if(!target)return reply({error:"Only approved public Wikipedia articles and MDN documentation pages are supported. No login pages, queries or other sites."},400,origin);
 try{
  let r;for(let i=0;i<4;i++){r=await fetch(target.href,{method:"GET",redirect:"manual",headers:{"Accept":"text/html,application/xhtml+xml","User-Agent":"MangoReader/1.0 (+https://mango-apple-banana.github.io/)"},signal:AbortSignal.timeout(10000)});
   if([301,302,303,307,308].includes(r.status)){const next=r.headers.get("Location");await r.body?.cancel();if(!next||!(target=approved(new URL(next,target).href)))return reply({error:"Redirect outside approved public pages"},400,origin);continue}break;
  }
  if(!r?.ok){await r?.body?.cancel();return reply({error:"Source returned HTTP "+(r?.status||503)},502,origin)}
  if(!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(r.headers.get("Content-Type")||"")){await r.body?.cancel();return reply({error:"Source is not an HTML document"},415,origin)}
  if(Number(r.headers.get("Content-Length"))>MAX_BYTES){await r.body?.cancel();return reply({error:"Page is too large"},413,origin)}
  const result=await extract(await limitedText(r),target);
  if(!result.text)return reply({error:"No readable text found; open the original page."},422,origin);
  return reply(result,200,origin);
 }catch(e){return reply({error:e?.message==="Page is too large"?"Page is too large":"Unable to read this public page"},502,origin)}
}};
