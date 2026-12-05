// Mango Social: shared presence, party chat, WebRTC voice and in-game DMs.
// Uses the existing Mango Firebase Auth session; no second login.
export function installSocial(api) {
  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => { const e=document.createElement(tag); if(text!=null)e.textContent=text;if(cls)e.className=cls;return e; };
  const button = (label, fn) => {const e=el("button",label);e.type="button";e.onclick=()=>Promise.resolve().then(fn).catch(report);return e;};
  const style=el("style");style.textContent=`
  .ms-wrap{display:grid;gap:12px}.ms-line{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.ms-line>*{min-width:0}.ms-list{display:grid;gap:6px;max-height:180px;overflow:auto}.ms-chat{height:190px;overflow:auto;background:#171717;border-radius:10px;padding:10px;overflow-wrap:anywhere}.ms-chat p{margin:8px 0}.ms-chat small{color:#aaa}.ms-panel{position:absolute;right:12px;bottom:12px;z-index:20;width:min(350px,calc(100% - 24px));background:#242424;border:1px solid #666;border-radius:15px;padding:12px;box-shadow:0 5px 24px #0009}.ms-panel select,.ms-panel input,#msPartyGame,#msInviteFriend{width:100%}.ms-input{display:flex;gap:6px}.ms-input input{flex:1;min-width:0}.ms-status{font-size:13px;color:#bbb}.ms-error{color:#ffac9d}#mangoPlayer{position:relative}#mangoPlayer:fullscreen .ms-panel{bottom:20px}#msPartyDialog{width:min(580px,94vw)}#msPartyDialog h3{margin:6px 0}.ms-presence{display:block;white-space:normal;font-size:11px;color:#aaa;margin-top:3px}#msStatusSelect{max-width:145px;padding:8px} `;
  document.head.append(style);
  const status=el("select");status.id="msStatusSelect";status.setAttribute("aria-label","Your Mango availability");
  for(const [k,v] of [["online","🟢 Online"],["away","🟡 Away"],["dnd","🔴 Do not disturb"]])status.add(new Option(v,k));
  status.disabled=true;
  const partyButton=button("🎉 Party & Voice",()=>openParty());partyButton.id="msPartyButton";partyButton.disabled=true;
  $("accountButton").before(status,partyButton);
  const dialog=el("dialog");dialog.id="msPartyDialog";dialog.innerHTML=`
    <button class="close" id="msPartyClose" aria-label="Close">×</button><h2>🎉 Mango Party</h2>
    <div class="ms-wrap"><p id="msPartyStatus" class="ms-status" role="status">Sign in to create a party.</p>
    <div id="msPartyStart" class="ms-line"><button id="msCreate" class="primary">Create party</button></div>
    <div id="msPartyInvite" hidden><p id="msInviteText"></p><div class="ms-line"><button id="msAcceptParty" class="primary">Accept invitation</button><button id="msDeclineParty">Dismiss</button></div></div>
    <div id="msPartyActive" class="ms-wrap" hidden>
      <div class="ms-line"><strong id="msPartyName"></strong><button id="msLeaveParty">Leave party</button></div>
      <div id="msMembers" class="ms-list"></div>
      <div id="msHost" class="ms-wrap" hidden><label>Invite a friend<select id="msInviteFriend"></select></label><button id="msInvite">Send invite</button><label>Choose a game<select id="msPartyGame"></select></label><button id="msSetGame">Set party game</button></div>
      <div class="ms-line"><span id="msSelectedGame">No game selected</span><button id="msJoinGame" class="primary">Open game</button></div>
      <p class="ms-status">Party members open the same game; third-party games may require a separate in-game lobby.</p>
      <h3>Party chat</h3><div id="msPartyChat" class="ms-chat" role="log"></div><form id="msPartyForm" class="ms-input"><input id="msPartyInput" maxlength="1000" placeholder="Message party" required><button>Send</button></form>
      <h3>🎙 Voice room</h3><div class="ms-line"><button id="msVoiceJoin" class="primary">Join voice</button><button id="msVoiceMute" disabled>Mute</button><button id="msVoiceLeave" disabled>Disconnect</button></div>
      <p id="msVoiceStatus" class="ms-status">Microphone is off. You choose when to join.</p>
    </div></div>`;
  document.body.append(dialog);
  $("msPartyClose").onclick=()=>dialog.close();
  let uid=null, name=null, stops=[], peerStops=new Map(), presence=new Map(), partyId=null, party=null, inviteId=null, partyStops=[], members=[], mic=null, peers=new Map(), voiceStop=null, voiceToken=0, voiceSession=null, dmStop=null, dmRoom=null, dmPanel=null, dmList=null, lastInput=Date.now(), lastPresence="", presenceBusy=false, lastWrite=0, lastAttempt=0, partyReady=false;
  const ctx=()=>api.get(), ready=()=>!!uid&&ctx().user?.uid===uid&&!!ctx().db;
  const doc=(...p)=>ctx().F.doc(ctx().db,...p), col=(...p)=>ctx().F.collection(ctx().db,...p);
  const server=()=>ctx().F.serverTimestamp();
  const report=e=>{ $("msPartyStatus").classList.add("ms-error");$("msPartyStatus").textContent=e?.code==="permission-denied"?"Social database permissions are not enabled yet. Ask the Mango owner to publish the social rules.":String(e?.message||e); };
  const note=t=>{$("msPartyStatus").classList.remove("ms-error");$("msPartyStatus").textContent=t;};
  const guard=()=>{if(!ready()||!name)throw Error("Sign in and finish your Mango ID first.");};
  const roomFor=other=>ctx().rooms.find(r=>r.members.includes(other)&&r.members.includes(uid));
  const otherOf=r=>r.members.find(x=>x!==uid);
  const playerGame=()=>{const p=$("mangoPlayer");return p&&!p.hidden&&!$("games")?.hidden?$("mangoGameTitle")?.textContent.trim()||"":"";};
  const availability=()=>status.value==="online"&&(document.hidden||Date.now()-lastInput>300000)?"away":status.value;
  function syncPresence(force=false){
    if(!ready()||!name||presenceBusy||Date.now()-lastAttempt<1500)return;
    const game=playerGame().slice(0,80),state=availability(),key=state+"|"+game;
    if(!force&&((key===lastPresence&&Date.now()-lastWrite<50000)||(!lastPresence&&Date.now()-lastAttempt<30000)))return;
    presenceBusy=true;lastAttempt=Date.now();const user=uid;
    ctx().F.setDoc(doc("mangoPresence",user),{username:name,status:state,game,updatedAt:server()}).then(()=>{if(uid===user){lastPresence=key;lastWrite=Date.now();status.title="Availability shared with your Mango contacts";}}).catch(()=>{status.title="Presence unavailable; social Firebase rules required";}).finally(()=>presenceBusy=false);
  }
  const livePresence=p=>p?.updatedAt?.toMillis?.()>Date.now()-120000;
  const labels={online:"🟢 Online",away:"🟡 Away",dnd:"🔴 Do not disturb"};
  function annotate(){
    for(const b of $("friendList")?.querySelectorAll("[data-mango-peer]")||[]){
      const p=presence.get(b.dataset.mangoPeer);let line=b.querySelector(".ms-presence");if(!line){line=el("span",null,"ms-presence");b.append(line);}
      line.textContent=livePresence(p)?(labels[p.status]||"⚪ Unknown")+(p.game?" · "+p.game:""):"⚪ Offline / unknown";
    }
  }
  function refreshFriends(){
    if(!ready())return;const current=new Set(ctx().rooms.map(otherOf).filter(Boolean));
    for(const [peer,stop] of peerStops)if(!current.has(peer)){stop();peerStops.delete(peer);presence.delete(peer);}
    for(const peer of current)if(!peerStops.has(peer)){
      const owner=uid;peerStops.set(peer,ctx().F.onSnapshot(doc("mangoPresence",peer),s=>{if(uid!==owner)return;const p=s.data();if(p?.username){presence.set(peer,p);}else presence.delete(peer);annotate();},()=>{presence.delete(peer);annotate();}));
    }
    annotate();fillFriends();
  }
  function peerLabel(peer){const p=presence.get(peer);return p?.username?"@"+p.username:api.label(peer);}
  function fillFriends(){
    for(const id of ["msInviteFriend","msDmSelect"]){const s=$(id);if(!s)continue;const old=s.value;s.replaceChildren(new Option("Choose a friend",""));for(const r of ctx().rooms){const other=otherOf(r);if(other)s.add(new Option(peerLabel(other),other));}if([...s.options].some(o=>o.value===old))s.value=old;}
  }
  status.onchange=()=>{if(uid){try{localStorage.setItem("mango-status-"+uid,status.value);}catch{}syncPresence(true);}};
  for(const t of ["pointerdown","keydown"])document.addEventListener(t,()=>{lastInput=Date.now();},{passive:true});
  document.addEventListener("visibilitychange",()=>syncPresence(true));
  const timer=setInterval(()=>{syncPresence();annotate();if(mic&&partyId){updateVoice(true).catch(report);reconcileVoice();}},30000);
  const observer=new MutationObserver(()=>{syncPresence();mountDm();});observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden"]});
  function socialText(event){return "[Mango social v1] "+JSON.stringify(event);}
  async function sendEvent(room,event){guard();await api.send(room,socialText(event));}
  async function requestFriend(room){guard();await sendEvent(room,{type:"request",id:crypto.randomUUID()});}
  async function respondFriend(room,id,accept){await sendEvent(room,{type:accept?"accept":"decline",id});note(accept?"Friend request accepted.":"Friend request declined.");}
  async function openParty(id=null){if(!dialog.open)dialog.showModal();guard();if(id&&id!==partyId){inviteId=id;$("msPartyInvite").hidden=false;$("msInviteText").textContent="You were invited to join a Mango party.";}renderParty();}
  function renderParty(){
    $("msPartyStart").hidden=!!partyId||!!inviteId;$("msPartyInvite").hidden=!inviteId;$("msPartyActive").hidden=!party;
    if(!party)return;const host=party.host===uid;$("msHost").hidden=!host;$("msPartyName").textContent="Party · "+party.members.length+"/8";
    $("msSelectedGame").textContent=party.game||"No game selected";$("msJoinGame").disabled=!party.game;
    $("msMembers").replaceChildren(...party.members.map(peer=>{const v=members.find(x=>x.id===peer);return el("div",(peer===uid?"You":v?.username?"@"+v.username:peerLabel(peer))+(peer===party.host?" · Leader":"")+(voiceLive(v)?" · 🎙 Voice":""));}));
    $("msLeaveParty").textContent=host?"Close party":"Leave party";
    $("msVoiceJoin").disabled=!!mic||!partyReady;$("msVoiceMute").disabled=!mic;$("msVoiceLeave").disabled=!mic;
    fillFriends();
    const s=$("msPartyGame");const old=s.value;s.replaceChildren(new Option("Choose game",""));for(const card of document.querySelectorAll(".mango-game-card")){const title=card.querySelector("h2")?.textContent.trim();if(title&&!Array.from(s.options).some(o=>o.value===title))s.add(new Option(title,title));}s.value=party.game||old;
  }
  function resetParty(){stopVoice(false);for(const stop of partyStops)stop();partyStops=[];partyId=null;party=null;partyReady=false;members=[];$("msPartyChat").replaceChildren();renderParty();}
  async function connectParty(id){
    guard();resetParty();partyId=id;inviteId=null;const owner=uid;const valid=()=>uid===owner&&partyId===id;
    partyStops.push(ctx().F.onSnapshot(doc("mangoParties",id),s=>{if(!valid())return;const p=s.data();if(!p||p.closed||!p.members.includes(uid)){resetParty();note("This party is closed or you have left.");return;}party=p;renderParty();reconcileVoice();},e=>{if(valid()){resetParty();report(e);}}));
    await ctx().F.setDoc(doc("mangoParties",id,"members",uid),{username:name,voice:false,session:"",updatedAt:server()});if(!valid())return;
    partyReady=true;
    partyStops.push(ctx().F.onSnapshot(col("mangoParties",id,"members"),s=>{if(!valid())return;members=s.docs.map(d=>({id:d.id,...d.data()}));renderParty();reconcileVoice();},report));
    partyStops.push(ctx().F.onSnapshot(ctx().F.query(col("mangoParties",id,"chat"),ctx().F.orderBy("at","desc"),ctx().F.limit(100)),s=>{if(!valid())return;renderMessages($("msPartyChat"),s.docs.slice().reverse().filter(d=>!api.blocked?.(d.data().sender)).map(d=>{const m=d.data();return {name:m.sender===uid?"You":members.find(v=>v.id===m.sender)?.username||peerLabel(m.sender),text:m.text,at:m.at};}));},report));note("Party connected.");
  }
  $("msCreate").onclick=async()=>{try{guard();const ref=doc("mangoParties",crypto.randomUUID());await ctx().F.setDoc(ref,{host:uid,members:[uid],invited:[],game:"",closed:false,createdAt:server()});await connectParty(ref.id);}catch(e){report(e);}};
  $("msAcceptParty").onclick=async()=>{try{guard();if(partyId)throw Error("Leave your current party first.");const id=inviteId;if(!id)return;await ctx().F.updateDoc(doc("mangoParties",id),{members:ctx().F.arrayUnion(uid),invited:ctx().F.arrayRemove(uid)});await connectParty(id);}catch(e){report(e);}};
  $("msDeclineParty").onclick=()=>{inviteId=null;renderParty();note("Invitation dismissed.");};
  $("msLeaveParty").onclick=async()=>{try{guard();if(!party)return;await stopVoice(true);const id=partyId;if(party.host===uid)await ctx().F.updateDoc(doc("mangoParties",id),{closed:true});else await ctx().F.updateDoc(doc("mangoParties",id),{members:ctx().F.arrayRemove(uid)});resetParty();note("You left the party.");}catch(e){report(e);}};
  $("msInvite").onclick=async()=>{try{guard();const peer=$("msInviteFriend").value,r=roomFor(peer);if(!r||!party||party.host!==uid)throw Error("Choose a friend.");if(party.members.includes(peer))throw Error("Already in the party.");await ctx().F.updateDoc(doc("mangoParties",partyId),{invited:ctx().F.arrayUnion(peer)});await sendEvent(r.id,{type:"party",id:partyId});note("Party invitation sent.");}catch(e){report(e);}};
  $("msSetGame").onclick=async()=>{try{guard();if(!party||party.host!==uid)return;await ctx().F.updateDoc(doc("mangoParties",partyId),{game:$("msPartyGame").value});}catch(e){report(e);}};
  $("msJoinGame").onclick=()=>{const title=party?.game;if(!title)return;const card=[...document.querySelectorAll(".mango-game-card")].find(c=>c.querySelector("h2")?.textContent.trim()===title);const play=card?.querySelector("button:not(.mx-fav),a.mango-game-link");if(!play){note("This game is unavailable on this device.");return;}dialog.close();$("gamesTab").click();play.click();};
  $("msPartyForm").onsubmit=async e=>{e.preventDefault();const input=$("msPartyInput"),text=input.value.trim();if(!text||!partyReady)return;try{await ctx().F.addDoc(col("mangoParties",partyId,"chat"),{sender:uid,text,at:server()});if(input.value.trim()===text)input.value="";}catch(e){report(e);}};
  function renderMessages(list,items){const bottom=list.scrollHeight-list.scrollTop-list.clientHeight<45;list.replaceChildren();for(const m of items){const p=el("p");const stamp=m.at?.toDate?.()?.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})||"Sending";p.append(el("strong",m.name+" "),el("small",stamp),el("div",m.text));list.append(p);}if(bottom)list.scrollTop=list.scrollHeight;}
  function mountDm(){
    const player=$("mangoPlayer"),toolbar=player?.querySelector(".mango-player-toolbar");if(!toolbar||$("msGameChat"))return;
    const b=button("💬 Friend chat",()=>{guard();dmPanel.hidden=!dmPanel.hidden;if(dmPanel.hidden){closeDm();}else{fillFriends();if($("msDmSelect").value)openDm($("msDmSelect").value);}});b.id="msGameChat";toolbar.append(b);
    dmPanel=el("div",null,"ms-panel ms-wrap");dmPanel.hidden=true;dmPanel.innerHTML='<div class="ms-line"><strong>💬 Friend chat</strong><button id="msDmClose">Close</button></div><select id="msDmSelect" aria-label="Choose friend"></select><div id="msDmList" class="ms-chat" role="log"></div><p id="msDmStatus" class="ms-status"></p><form id="msDmForm" class="ms-input"><input id="msDmInput" maxlength="1900" required placeholder="Message friend"><button>Send</button></form>';
    player.append(dmPanel);dmList=$("msDmList");$("msDmClose").onclick=()=>{dmPanel.hidden=true;closeDm();};$("msDmSelect").onchange=()=>openDm($("msDmSelect").value);
    $("msDmForm").onsubmit=async e=>{e.preventDefault();const inp=$("msDmInput"),text=inp.value.trim();if(!dmRoom||!text)return;try{await api.sendChat(dmRoom,text);if(inp.value.trim()===text)inp.value="";}catch(e){$("msDmStatus").textContent=e.message;}};
    new MutationObserver(()=>{if(player.hidden){dmPanel.hidden=true;closeDm();}}).observe(player,{attributes:true,attributeFilter:["hidden"]});
  }
  function closeDm(){dmStop?.();dmStop=null;dmRoom=null;if(dmList)dmList.replaceChildren();if($("msDmInput"))$("msDmInput").disabled=true;}
  function openDm(peer){closeDm();const r=roomFor(peer);if(!r)return;dmRoom=r.id;$("msDmInput").disabled=false;$("msDmStatus").textContent="Latest messages · Same conversation as Friends";const owner=uid;dmStop=ctx().F.onSnapshot(ctx().F.query(col("friendRooms",r.id,"messages"),ctx().F.orderBy("createdAt","desc"),ctx().F.limit(100)),s=>{if(uid!==owner||dmRoom!==r.id)return;renderMessages(dmList,s.docs.slice().reverse().flatMap(d=>{const m=d.data(),text=api.displayMessage(m);return text==null?[]:[{name:m.sender===uid?"You":peerLabel(peer),text,at:m.createdAt}];}));if(!document.hidden&&document.hasFocus()&&!dmPanel.hidden)api.markMessages(r.id);},e=>{$("msDmStatus").textContent=e.message;});}
  function voiceLive(v){return !!v?.voice&&v.updatedAt?.toMillis?.()>Date.now()-90000;}
  async function updateVoice(on){if(!ready()||!partyId)return;await ctx().F.setDoc(doc("mangoParties",partyId,"members",uid),{username:name,voice:on,session:on?voiceSession:"",updatedAt:server()});}
  function closePeer(peer){const p=peers.get(peer);if(!p)return;p.pc.close();p.audio.remove();peers.delete(peer);}
  async function stopVoice(write=true){voiceToken++;voiceStop?.();voiceStop=null;for(const p of [...peers.keys()])closePeer(p);mic?.getTracks().forEach(t=>t.stop());mic=null;voiceSession=null;$("msVoiceStatus").textContent="Microphone is off.";renderParty();if(write&&partyId&&ready())await updateVoice(false);}
  function voiceState(){const count=[...peers.values()].filter(p=>p.pc.connectionState==="connected").length;$("msVoiceStatus").textContent=mic?(count+" connected · "+(mic.getAudioTracks()[0]?.enabled?"Mic on":"Muted")+(count?"":" · Waiting for friends / network")):"Microphone is off.";}
  function newPeer(peer,session){closePeer(peer);const pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});const audio=el("audio");audio.autoplay=true;audio.hidden=true;document.body.append(audio);const p={pc,audio,session};peers.set(peer,p);mic.getTracks().forEach(t=>pc.addTrack(t,mic));pc.ontrack=e=>{audio.srcObject=e.streams[0]||new MediaStream([e.track]);audio.play().catch(()=>{$("msVoiceStatus").textContent="Click Mute / Unmute if audio playback is blocked.";});};pc.onconnectionstatechange=()=>{voiceState();if(pc.connectionState==="failed"){$("msVoiceStatus").textContent="Voice connection failed. Try reconnecting; some networks require TURN.";}};return p;}
  async function gather(pc){if(pc.iceGatheringState==="complete")return;await new Promise(resolve=>{let timeout;const done=()=>{clearTimeout(timeout);pc.removeEventListener("icegatheringstatechange",change);resolve();};const change=()=>{if(pc.iceGatheringState==="complete")done();};pc.addEventListener("icegatheringstatechange",change);timeout=setTimeout(done,8000);});}
  async function sendSignal(peer,session,type,description){if(!mic||!partyId)return;await ctx().F.addDoc(col("mangoParties",partyId,"signals"),{from:uid,to:peer,fromSession:voiceSession,toSession:session,type,sdp:description.sdp,at:server()});}
  async function offer(peer,session){const token=voiceToken,p=newPeer(peer,session);try{await p.pc.setLocalDescription(await p.pc.createOffer());await gather(p.pc);if(token===voiceToken&&peers.get(peer)===p)await sendSignal(peer,session,"offer",p.pc.localDescription);}catch(e){if(token===voiceToken){closePeer(peer);report(e);}}}
  function reconcileVoice(){if(!mic)return;const active=new Map(members.filter(v=>v.id!==uid&&!api.blocked?.(v.id)&&party?.members.includes(v.id)&&voiceLive(v)&&v.session).map(v=>[v.id,v.session]));for(const [peer,p] of peers)if(active.get(peer)!==p.session)closePeer(peer);for(const [peer,session] of active)if(uid<peer&&!peers.has(peer))offer(peer,session);voiceState();}
  async function handleSignal(d,token){const s=d.data();if(!mic||token!==voiceToken||s.toSession!==voiceSession||s.from===uid||api.blocked?.(s.from)||!party?.members.includes(s.from))return;try{if(s.type==="offer"&&s.from<uid){const p=newPeer(s.from,s.fromSession);await p.pc.setRemoteDescription({type:"offer",sdp:s.sdp});await p.pc.setLocalDescription(await p.pc.createAnswer());await gather(p.pc);if(token===voiceToken&&peers.get(s.from)===p)await sendSignal(s.from,s.fromSession,"answer",p.pc.localDescription);}else if(s.type==="answer"){const p=peers.get(s.from);if(p?.session===s.fromSession&&p.pc.signalingState==="have-local-offer")await p.pc.setRemoteDescription({type:"answer",sdp:s.sdp});}}catch(e){if(token===voiceToken)report(e);}}
  $("msVoiceJoin").onclick=async()=>{let stream;try{guard();if(!partyReady||mic)return;if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error("Voice requires a secure browser with microphone support.");const token=++voiceToken,id=partyId,owner=uid;$("msVoiceJoin").disabled=true;stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});if(token!==voiceToken||uid!==owner||partyId!==id){stream.getTracks().forEach(t=>t.stop());return;}mic=stream;voiceSession=crypto.randomUUID();const F=ctx().F;voiceStop=F.onSnapshot(F.query(col("mangoParties",id,"signals"),F.where("to","==",uid)),s=>{if(token!==voiceToken)return;for(const c of s.docChanges())if(c.type==="added"&&!c.doc.metadata.hasPendingWrites){handleSignal(c.doc,token).finally(()=>F.deleteDoc(c.doc.ref).catch(()=>{}));}},report);await updateVoice(true);renderParty();reconcileVoice();}catch(e){stream?.getTracks().forEach(t=>t.stop());await stopVoice(false);report(e);}};
  $("msVoiceMute").onclick=()=>{if(!mic)return;const t=mic.getAudioTracks()[0];t.enabled=!t.enabled;$("msVoiceMute").textContent=t.enabled?"Mute":"Unmute";voiceState();};$("msVoiceLeave").onclick=()=>stopVoice(true).catch(report);
  function reset(user,username){const next=user?.uid||null;if(next!==uid){resetParty();closeDm();if(dmPanel)dmPanel.hidden=true;for(const stop of peerStops.values())stop();peerStops.clear();presence.clear();inviteId=null;uid=next;lastPresence="";lastWrite=0;lastAttempt=0;status.value="online";try{const s=localStorage.getItem("mango-status-"+uid);if(labels[s])status.value=s;}catch{}if(dialog.open)dialog.close();}name=username;status.disabled=!uid||!name;partyButton.disabled=!uid;refreshFriends();syncPresence(true);}
  window.addEventListener("pagehide",()=>{mic?.getTracks().forEach(t=>t.stop());for(const p of peers.values())p.pc.close();});
  mountDm();
  return {reset,refreshFriends,availability,requestFriend,respondFriend,openParty,getPresence:id=>{const p=presence.get(id);return p?{...p,live:livePresence(p)}:null;},dmVisible:id=>dmRoom===id&&!dmPanel?.hidden&&!$("mangoPlayer")?.hidden};
}

