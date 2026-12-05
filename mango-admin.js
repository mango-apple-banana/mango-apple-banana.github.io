// Admin rights are issued only by a Firebase project owner. All protected
// reads and moderation writes are authorized by the published Firestore rules.
export function installMangoAdmin({auth,A,F,db}) {
  const E=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
  const button=(text,fn,cls)=>{const b=E("button",text,cls);b.type="button";b.onclick=fn;return b;};
  const doc=(...p)=>F.doc(db,...p), col=(...p)=>F.collection(db,...p);
  const now=()=>F.serverTimestamp(), ms=t=>t?.toMillis?.()||0;
  const date=t=>ms(t)?new Date(ms(t)).toLocaleString():"Unknown";
  const activeBan=b=>!!b&&(b.permanent===true||ms(b.until)>Date.now());
  const banLabel=b=>b?.permanent?"Permanent":activeBan(b)?"Until "+date(b.until):"Not banned";
  const styles=E("style");
  styles.textContent=`
    #maDialog{width:min(1120px,96vw);max-height:90dvh;overflow:auto;color:inherit}
    #maDialog h2,#maDialog h3{margin:4px 0 8px}
    #maDialog .maHead{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    #maDialog .maStats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:9px;margin:12px 0}
    #maDialog .maStats>div,#maDialog .maCard{border:1px solid #8886;border-radius:14px;padding:14px}
    #maDialog .maStats strong{display:block;font-size:26px;color:#ffb74d}
    #maDialog .maTabs,#maDialog .maActions{display:flex;flex-wrap:wrap;gap:7px;margin:9px 0}
    #maDialog .maTabs button[aria-pressed=true]{outline:2px solid #ffbe55;color:#ffbe55}
    #maDialog .maCard{margin:8px 0;overflow-wrap:anywhere}
    #maDialog .maSub{font-size:12px;opacity:.75;overflow-wrap:anywhere}
    #maDialog .maError{color:#ff7777}
    #maDialog .maSearch{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
    #maDialog .maSearch input{flex:1;min-width:120px}
    #maBanner{margin:8px 12px;padding:12px;border:1px solid #d38c44;background:#412b20;color:#fff1db;border-radius:12px;overflow-wrap:anywhere}
    #maBanner button{margin-left:10px}
    #maAdminButton{border:1px solid #e6a842}
    @media(max-width:600px){#maDialog .maStats{grid-template-columns:repeat(2,minmax(0,1fr))}#maDialog .maActions button{flex:1 1 100px}}
  `;
  document.head.append(styles);
  const banner=E("aside",null);banner.id="maBanner";banner.hidden=true;banner.setAttribute("role","alert");
  document.querySelector("header").after(banner);
  const adminButton=button("🛡 Admin",()=>open());adminButton.id="maAdminButton";adminButton.hidden=true;
  document.querySelector("#accountButton").before(adminButton);
  const security=E("section");security.id="maAccountSecurity";security.hidden=true;
  security.style.cssText="border:1px solid #8887;border-radius:12px;padding:12px;margin:12px 0;overflow-wrap:anywhere";
  const uidLine=E("p","","small"),emailLine=E("p","","small"),roleLine=E("p","","small"),securityMessage=E("p","","small");
  const copyUID=button("Copy my User UID",async()=>{try{await navigator.clipboard.writeText(auth.currentUser?.uid||"");securityMessage.textContent="User UID copied.";}catch{securityMessage.textContent="Copy the User UID shown above.";}});
  const verifyEmail=button("Send verification email",()=>sendAdminVerification());
  const refreshRole=button("Refresh account access",()=>refreshAccess());
  verifyEmail.hidden=true;
  security.append(E("strong","Account security"),uidLine,emailLine,roleLine,copyUID,verifyEmail,refreshRole,securityMessage);
  document.querySelector("#accountInfo").after(security);
  const dialog=E("dialog");dialog.id="maDialog";dialog.setAttribute("aria-label","Mango administration");
  const heading=E("div",null,"maHead");heading.append(E("h2","🛡 Mango Admin"),button("Close",()=>dialog.close()));
  const subtitle=E("p","Owner-only moderation • permissions are checked by Firestore","small");
  const consoleLink=E("a","Firebase Authentication user list");consoleLink.href="https://console.firebase.google.com/project/mango-36aa1/authentication/users";consoleLink.target="_blank";consoleLink.rel="noopener noreferrer";consoleLink.style.color="#ffbe55";subtitle.append(E("span"," · "),consoleLink);
  const stats=E("div",null,"maStats"), tabs=E("div",null,"maTabs"), status=E("p","", "small"), content=E("section");
  status.setAttribute("role","status");
  dialog.append(heading,subtitle,stats,tabs,status,content);document.body.append(dialog);
  let owner="", permitted=false, stops=[], epoch=0, viewToken=0, tab="users", busy=false;
  let roleEnabled=false,accessBusy=false,checkedInitialEmail=false,verificationSentAt=0;
  let profiles=[], bans=new Map(), presence=new Map(), queryText="", cursor=null;
  let knownCounts={profiles:"—",active:"—",reports:"—"};
  const reportError=e=>{status.textContent=e?.message||String(e);status.className="maError";};
  const say=x=>{status.textContent=x;status.className="small";};
  const allowed=()=>permitted&&auth.currentUser?.uid===owner&&auth.currentUser?.emailVerified;
  function requireAdmin(){if(!allowed())throw Error("Administrator access required.");}
  function showBanner(text){banner.replaceChildren(E("strong",text),button("Dismiss",()=>{banner.hidden=true;}));banner.hidden=false;}
  async function checkBan(user){
    if(!user)return null;
    try{const d=(await F.getDocFromServer(doc("mangoBans",user.uid))).data();return activeBan(d)?d:null;}catch{return null;}
  }
  function showBan(b){const d=document.querySelector("#accountDialog");if(d?.open)d.close();showBanner("Mango access suspended ("+banLabel(b)+"). Reason: "+(b.reason||"Moderation action")+". Online account features are unavailable.");}
  function updateSecurity(user){
    if(!user)return;
    uidLine.textContent="User UID: "+user.uid;
    emailLine.textContent="Email verification: "+(user.emailVerified?"Verified ✓":"Not verified");
    verifyEmail.hidden=!!user.emailVerified;
    permitted=roleEnabled&&user.emailVerified===true;
    adminButton.hidden=!permitted;
    if(!permitted&&dialog.open)dialog.close();
    roleLine.textContent=roleEnabled?(permitted?"Administrator access: enabled ✓":"Administrator role found — verify your email to unlock it."):"Administrator access: not assigned";
  }
  function acceptRole(snap,user){
    if(snap.metadata.fromCache){roleEnabled=false;updateSecurity(user);roleLine.textContent="Administrator access: waiting for Firebase server";return;}
    roleEnabled=snap.data()?.enabled===true;
    updateSecurity(user);
    if(snap.exists()&&!roleEnabled)roleLine.textContent="Administrator document exists, but enabled must be boolean true.";
  }
  function roleError(error,user){
    roleEnabled=false;updateSecurity(user);
    roleLine.textContent=error?.code==="permission-denied"?"Administrator access: Firestore rules denied the role check. Publish the latest Mango rules.":"Administrator access: could not check role ("+(error?.code||"connection error")+")";
  }
  async function refreshAccess(silent=false){
    const user=auth.currentUser;
    if(!user||user.uid!==owner||accessBusy)return;
    const expected=owner;accessBusy=true;refreshRole.disabled=true;
    if(!silent)securityMessage.textContent="Checking account and administrator permissions…";
    try{
      await A.reload(user);await A.getIdToken(user,true);
      if(auth.currentUser?.uid!==expected||owner!==expected)return;
      const snap=await F.getDocFromServer(doc("mangoAdmins",expected));
      if(auth.currentUser?.uid!==expected||owner!==expected)return;
      acceptRole(snap,user);
      if(!silent||permitted)securityMessage.textContent=permitted?"Administrator access active. Look for the Admin button.":user.emailVerified?"Account status refreshed.":"Check your inbox, click the verification link, then refresh account access.";
    }catch(error){if(owner===expected&&auth.currentUser?.uid===expected){roleError(error,user);securityMessage.textContent=error?.message||"Could not refresh account information.";}}
    finally{accessBusy=false;refreshRole.disabled=false;}
  }
  async function sendAdminVerification(){
    const user=auth.currentUser;
    if(!user||user.uid!==owner)return;
    if(user.emailVerified){await refreshAccess();return;}
    if(Date.now()-verificationSentAt<60000){securityMessage.textContent="Wait one minute before requesting another verification email.";return;}
    verifyEmail.disabled=true;
    try{await A.sendEmailVerification(user);if(owner!==user.uid)return;verificationSentAt=Date.now();securityMessage.textContent="Verification email sent. Click its link and return to Mango.";}
    catch(error){securityMessage.textContent=error?.message||"Could not send the verification email.";}
    finally{verifyEmail.disabled=false;}
  }
  window.addEventListener("focus",()=>{if(roleEnabled&&!auth.currentUser?.emailVerified)refreshAccess(true);});
  function bind(user){
    const next=user?.uid||"";
    if(owner===next&&stops.length)return;
    stops.forEach(stop=>stop());stops=[];owner=next;permitted=false;roleEnabled=false;checkedInitialEmail=false;verificationSentAt=0;adminButton.hidden=true;epoch++;viewToken++;
    if(dialog.open)dialog.close();
    security.hidden=!user;
    if(!user)return;
    securityMessage.textContent="";
    updateSecurity(user);
    roleLine.textContent="Administrator access: checking…";
    banner.hidden=true;
    const token=epoch, current=()=>token===epoch&&auth.currentUser?.uid===user.uid;
    stops.push(F.onSnapshot(doc("mangoAdmins",user.uid),{includeMetadataChanges:true},snap=>{
      if(!current())return;
      acceptRole(snap,auth.currentUser);
      if(roleEnabled&&!auth.currentUser?.emailVerified&&!checkedInitialEmail){checkedInitialEmail=true;refreshAccess(true);}
    },error=>{if(current())roleError(error,auth.currentUser);}));
    stops.push(F.onSnapshot(doc("mangoBans",user.uid),snap=>{
      if(!current()||snap.metadata.fromCache)return;
      const b=snap.data();if(activeBan(b)){showBan(b);A.signOut(auth).catch(()=>{});}
    },()=>{}));
    stops.push(F.onSnapshot(F.query(col("mangoWarnings",user.uid,"items"),F.orderBy("at","desc"),F.limit(5)),snap=>{
      if(!current()||snap.metadata.fromCache||snap.empty)return;
      const last=snap.docs[0];const key="mango-warning-read:"+user.uid;
      let old="";try{old=localStorage.getItem(key)||"";}catch{}
      if(old===last.id)return;
      showBanner("⚠ Official Mango warning: "+last.data().text);
      try{localStorage.setItem(key,last.id);}catch{}
    },()=>{}));
  }
  function renderStats(){
    stats.replaceChildren();
    for(const [name,value] of [["Registered profiles",knownCounts.profiles],["Recently online",knownCounts.active],["Reports",knownCounts.reports]]){
      const box=E("div");box.append(E("div",name,"maSub"),E("strong",String(value)));stats.append(box);
    }
  }
  async function loadStats(token){
    const q=F.query(col("mangoPresence"),F.where("updatedAt",">",F.Timestamp.fromMillis(Date.now()-120000)));
    const calls=await Promise.allSettled([col("userProfiles"),q,col("mangoReports")].map(x=>F.getCountFromServer(x)));
    if(token!==viewToken||!allowed())return;
    for(const [i,k] of ["profiles","active","reports"].entries())knownCounts[k]=calls[i].status==="fulfilled"?calls[i].value.data().count:"—";
    renderStats();
  }
  function tabButtons(){
    tabs.replaceChildren();
    for(const [k,label] of [["users","👥 Users"],["reports","🛡 Reports"],["history","📋 History"]]){
      const b=button(label,()=>{tab=k;render();});b.setAttribute("aria-pressed",String(tab===k));tabs.append(b);
    }
    tabs.append(button("Refresh",()=>render()));
  }
  async function open(){if(!allowed())return;tab="users";if(!dialog.open)dialog.showModal();await render();}
  async function render(){
    if(!allowed()){if(dialog.open)dialog.close();return;}
    const token=++viewToken;tabButtons();say("Loading…");content.replaceChildren();renderStats();loadStats(token).catch(()=>{});
    try{
      if(tab==="users")await renderUsers(token);
      else if(tab==="reports")await renderReports(token);
      else await renderHistory(token);
      if(token===viewToken&&allowed())say("Ready.");
    }catch(e){if(token===viewToken)reportError(e);}
  }
  function expired(token){return token!==viewToken||!allowed()||!dialog.open;}
  function actionButtons(uid,label,b){
    const row=E("div",null,"maActions");
    if(uid===owner){row.append(E("span","Administrator (you)","maSub"));return row;}
    row.append(button("⚠ Warn",()=>moderate(uid,label,"warning")),
      button("⏳ Ban",()=>moderate(uid,label,"ban")),
      button("🚫 Permanent ban",()=>moderate(uid,label,"permanent"),"danger"));
    if(b)row.append(button("Unban",()=>moderate(uid,label,"unban")));
    row.append(button("Delete account…",()=>moderate(uid,label,"remove"),"danger"));
    return row;
  }
  function userCard(p,b,pr){
    const card=E("article",null,"maCard"), name="@"+(p.username||"unknown"), online=ms(pr?.updatedAt)>Date.now()-120000;
    card.append(E("h3",name),E("p","UID: "+p.id+" • Created: "+date(p.createdAt),"maSub"),
      E("p",(online?"🟢 Recently online":"⚪ Offline / unknown")+" · "+banLabel(b)),
      actionButtons(p.id,name,b));return card;
  }
  async function renderUsers(token){
    const controls=E("div",null,"maSearch"),input=E("input");input.placeholder="Search @username or exact UID";input.value=queryText;
    const list=E("div"),tip=E("p","Mango profiles, not the full Firebase Authentication email list. Activity is estimated from recent presence.","maSub");
    const search=async()=>{queryText=input.value.trim();cursor=null;await render();};
    input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();search();}};
    controls.append(input,button("Search",search),button("Clear",()=>{queryText="";cursor=null;render();}));
    content.append(controls,tip,list);
    if(queryText){
      let uid=queryText.replace(/^@/,"");
      if(/^[a-z0-9_]{3,20}$/.test(uid.toLowerCase())){
        const nr=await F.getDocFromServer(doc("usernames",uid.toLowerCase()));
        if(nr.exists())uid=nr.data().uid;
      }
      if(uid.includes("/")||uid.length>128)throw Error("Enter a valid username or UID.");
      const [profile,ban,pr]=await Promise.all([F.getDocFromServer(doc("userProfiles",uid)),F.getDocFromServer(doc("mangoBans",uid)),F.getDocFromServer(doc("mangoPresence",uid))]);
      if(expired(token))return;
      if(profile.exists())list.append(userCard({id:uid,...profile.data()},ban.data(),pr.data()));
      else list.append(E("p","No registered Mango profile found."));
      return;
    }
    const page=await F.getDocsFromServer(F.query(col("userProfiles"),F.orderBy("createdAt","desc"),F.limit(40),...(cursor?[F.startAfter(cursor)]:[])));
    if(expired(token))return;
    const data=await Promise.all(page.docs.map(async p=>{
      const [b,pr]=await Promise.all([F.getDocFromServer(doc("mangoBans",p.id)),F.getDocFromServer(doc("mangoPresence",p.id))]);
      return [{id:p.id,...p.data()},b.data(),pr.data()];
    }));
    if(expired(token))return;
    data.forEach(row=>list.append(userCard(...row)));
    if(!data.length)list.append(E("p","No users on this page."));
    const nav=E("div",null,"maActions");
    if(cursor)nav.append(button("First page",()=>{cursor=null;render();}));
    if(page.docs.length===40)nav.append(button("Next page",()=>{cursor=page.docs[page.docs.length-1];render();}));
    list.append(nav);
  }
  async function moderate(uid,label,action){
    if(busy)return;
    try{
      requireAdmin();if(uid===owner)throw Error("You cannot moderate your own account.");
      let reason="",until=null,permanent=false,logAction=action;
      if(action==="warning"){reason=(prompt("Official warning to "+label+" (max 500 characters):")||"").trim();}
      else if(action==="ban"){
        const value=prompt("Ban length for "+label+": enter 1h, 1d, 7d, or a custom duration in minutes.","1h");
        if(value===null)return;
        const m={"1h":60,"1d":1440,"7d":10080}[value.trim().toLowerCase()]||Number(value);
        if(!Number.isFinite(m)||m<1||m>525600)throw Error("Enter 1h, 1d, 7d or 1–525600 minutes.");
        until=F.Timestamp.fromMillis(Date.now()+m*60000);
        reason=(prompt("Reason for temporary ban:")||"").trim();logAction="ban";
      }else if(action==="permanent"||action==="remove"){
        permanent=true;logAction=action==="remove"?"remove-access":"ban";
        reason=(prompt(action==="remove"?"Reason for removing Mango access (authentication deletion must be done manually in Firebase):":"Reason for permanent ban:")||"").trim();
      }else if(action==="unban"){reason=(prompt("Reason for restoring access:", "Ban lifted")||"").trim();}
      if(!reason)return;if(reason.length>500)throw Error("Use no more than 500 characters.");
      if(!confirm("Confirm "+action+" for "+label+"?"))return;
      requireAdmin();busy=true;
      const batch=F.writeBatch(db);
      if(action==="warning")batch.set(F.doc(col("mangoWarnings",uid,"items")),{text:reason,by:owner,at:now()});
      else if(action==="unban")batch.delete(doc("mangoBans",uid));
      else batch.set(doc("mangoBans",uid),{permanent,until,reason,by:owner,at:now()});
      const detail=(action==="ban"?"Until "+date(until)+": ":permanent?"Permanent: ":"")+reason;
      batch.set(F.doc(col("mangoModerationLog")),{action:logAction,target:uid,detail:detail.slice(0,500),by:owner,at:now()});
      await batch.commit();say("Moderation action saved.");
      if(action==="remove"){try{await navigator.clipboard.writeText(uid);}catch{}alert("Mango access has been blocked. To permanently delete the Firebase Authentication account, open Firebase Authentication > Users and find UID "+uid+". Associated Firestore data is not automatically erased.");window.open("https://console.firebase.google.com/project/mango-36aa1/authentication/users","_blank","noopener");}
      await render();
    }catch(e){reportError(e);}finally{busy=false;}
  }
  async function renderReports(token){
    const r=await F.getDocsFromServer(F.query(col("mangoReports"),F.orderBy("at","desc"),F.limit(100)));
    if(expired(token))return;
    content.append(E("p","Latest 100 private reports. Review status and moderation history are saved separately.","maSub"));
    if(r.empty)content.append(E("p","No reports received."));
    const known=await Promise.all(r.docs.map(async x=>[{id:x.id,...x.data()},(await F.getDocFromServer(doc("mangoReportReviews",x.id))).data()]));
    if(expired(token))return;
    for(const [p,review] of known){
      const c=E("article",null,"maCard");c.append(E("h3",review?.status||"Pending review"),
      E("p","Reported UID: "+p.target+" · Reporter UID: "+p.reporter,"maSub"),E("p",p.reason),E("p",date(p.at),"maSub"));
      if(review)c.append(E("p","Review note: "+(review.note||"—"),"maSub"));
      const b=E("div",null,"maActions");b.append(button("Find reported user",()=>{queryText=p.target;tab="users";cursor=null;render();}),button("Mark reviewed",()=>reviewReport(p,"reviewed")),button("Dismiss report",()=>reviewReport(p,"dismissed")));c.append(b);content.append(c);
    }
  }
  async function reviewReport(p,kind){
    if(busy)return;
    try{requireAdmin();const note=prompt("Optional review note:","");if(note===null)return;if(note.length>500)throw Error("Use no more than 500 characters.");busy=true;
      const batch=F.writeBatch(db);
      batch.set(doc("mangoReportReviews",p.id),{status:kind,note,by:owner,at:now()});
      batch.set(F.doc(col("mangoModerationLog")),{action:"report-"+kind,target:p.target,detail:("Report "+p.id+": "+note).slice(0,500),by:owner,at:now()});
      await batch.commit();await render();
    }catch(e){reportError(e);}finally{busy=false;}
  }
  async function renderHistory(token){
    const snapshot=await F.getDocsFromServer(F.query(col("mangoModerationLog"),F.orderBy("at","desc"),F.limit(100)));
    if(expired(token))return;content.append(E("p","Latest 100 moderation events. Entries cannot be changed or deleted by web clients.","maSub"));
    if(snapshot.empty)content.append(E("p","No moderation actions yet."));
    snapshot.docs.forEach(x=>{const d=x.data(),c=E("article",null,"maCard");c.append(E("h3",d.action),E("p",d.detail),E("p","Target "+d.target+" · Admin "+d.by+" · "+date(d.at),"maSub"));content.append(c);});
  }
  return {bind,checkBan,showBan};
}
