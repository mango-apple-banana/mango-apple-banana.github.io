(()=>{"use strict";
const M=MangoLab,{E,B,I,R,L,get,set,open,toast}=M;
const DEFAULT="https://assists-feb-information-took.trycloudflare.com/";
const label="Mango Proxy";
function safeEndpoint(value){
 try{const u=new URL(String(value).trim());if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash||u.pathname!=="/")return "";if(!/^[a-z0-9-]+\.trycloudflare\.com$/.test(u.hostname))return "";return u.href}catch{return ""}
}
const browser=M.apps.find(a=>a.id==="os-browser");if(!browser)return;
const standardRun=browser.run;
browser.desc="Browse with your connected Mango Proxy, normal web mode, and private bookmarks.";
browser.run=(box,ctx)=>{
 let endpoint=safeEndpoint(get("mango-proxy-endpoint",DEFAULT))||DEFAULT;
 let mode="proxy",activated=false,closed=false;
 const tabs=E("div",null,"row"),proxy=E("section"),standard=E("section"),settings=E("div",null,"widget"),frame=E("iframe"),status=E("p","Ready to connect to your Mango Proxy.","hint"),url=I("url",endpoint,"https://your-tunnel.trycloudflare.com/"),connect=B("Save & connect",()=>{const next=safeEndpoint(url.value);if(!next)return toast("Enter the HTTPS address of your own Mango Proxy tunnel.");endpoint=next;set("mango-proxy-endpoint",endpoint);url.value=endpoint;load();settings.hidden=true}),clear=B("Use original address",()=>{endpoint=DEFAULT;url.value=DEFAULT;set("mango-proxy-endpoint",endpoint);load()}),toggle=B("⚙ Connection",()=>{settings.hidden=!settings.hidden});
 frame.title="Mango Proxy browser";
 frame.referrerPolicy="no-referrer";
 // Service workers and interactive browsing need a real separate origin.
 // The endpoint is restricted to a distinct HTTPS tunnel origin, never Mango itself.
 frame.setAttribute("sandbox","allow-scripts allow-same-origin allow-forms allow-popups allow-downloads");
 frame.setAttribute("allow","fullscreen");
 frame.style.cssText="display:block;width:100%;height:clamp(350px,65vh,900px);border:1px solid #65728b;border-radius:12px;background:#111a25";
 frame.onload=()=>{if(!closed&&mode==="proxy")status.textContent="Proxy window opened. Use its address bar to navigate. If it does not load, open it separately or update the tunnel address."};
 function load(){activated=true;status.textContent="Connecting to "+new URL(endpoint).hostname+"…";frame.src=endpoint}
 function standalone(){window.open(endpoint,"_blank","noopener,noreferrer")}
 const a=B("🥭 Proxy browser",()=>switchMode("proxy"),"primary"),b=B("🌐 Standard browser",()=>switchMode("standard")),c=B("📖 Text reader",()=>open("os-reader"));
 const host=E("strong",label+" · Connected service");settings.hidden=true;settings.append(E("h3","Proxy connection"),E("p","Use only a proxy service you own or have permission to use. Temporary tunnel addresses can change when the server restarts."),L("Your proxy tunnel address",url),R(connect,clear));
 proxy.append(R(host,B("⌂ Proxy home",load),B("↻ Reload",load),B("Open separately",standalone),toggle),settings,status,frame,E("p","The proxy runs on your existing server. A browser that blocks third-party service workers or frames may require Open separately. Follow the rules of the network you are using.","hint"));
 function switchMode(next){mode=next;proxy.hidden=next!=="proxy";standard.hidden=next!=="standard";a.classList.toggle("primary",next==="proxy");b.classList.toggle("primary",next==="standard");a.setAttribute("aria-pressed",String(next==="proxy"));b.setAttribute("aria-pressed",String(next==="standard"));if(next==="proxy"&&!activated)load()}
 tabs.append(a,b,c);box.append(tabs,proxy,standard);standardRun(standard,ctx);switchMode("proxy");
 ctx.cleanup(()=>{closed=true;frame.removeAttribute("src");frame.remove()})
};
})();
