'use strict';
// Demo V0.10.0: organizer and vendor sign-up, platform review, password login and per-organizer data scope.
// Simulation only: accounts live in this browser's LocalStorage, so this is not real authentication or tenant isolation.
const SS_DEMO_ORG='ORG1';
const SS_ADMIN_ROUTES=['admin','orderadmin','staff','certmanage','certedit','excel','supply','bib','timing8','edit','copy','preview','import','timing','market','changeadmin','awardadmin','promoadmin','waitadmin','announce','report','refundadmin','refunddirect','payadmin','payrecord','deskreg','disputes','export','shipping','waves','teams','postponed','runneredit','checkindesk','privacyadmin'];
function sessionEnsure(){
 db.orgs??=[{id:SS_DEMO_ORG,name:'示範賽事主辦單位',taxId:'90000038',contact:'王主辦',phone:'0900-000-001',email:'owner.demo@example.com',status:'approved',verified:true}];
 db.session??={org:null,vendor:null};db.loginFails??={};db.resets??={};db.orgSeq??=100;
}

// Scope: events created before organizers existed belong to the demo organizer.
const curOrg=()=>db.session?.org||SS_DEMO_ORG;
const orgOf=eid=>event(eid)?.org||SS_DEMO_ORG;
const orgMine=eid=>orgOf(eid)===curOrg();
const ssOrg=id=>(db.orgs||[]).find(o=>o.id===id);
const myEvents=()=>db.events.filter(e=>(e.org||SS_DEMO_ORG)===curOrg());
const myOrders=()=>db.orders.filter(o=>orgMine(o.event));
const myResults=()=>db.results.filter(r=>orgMine(r.event));
const myStaff=()=>(db.demoStaff||[]).map((s,i)=>[i,s]).filter(([,s])=>(s.org||SS_DEMO_ORG)===curOrg());
function orgAssert(eid){if(event(eid)&&!orgMine(eid))throw Error('賽事代碼 '+eid+' 屬於其他主辦單位')}
// Notification inbox of the organizer that owns the event
const mkOrgKey=eid=>orgOf(eid)===SS_DEMO_ORG?'org':orgOf(eid);

// Accounts
const ssEmail=v=>String(v??'').trim().toLowerCase();
function ssFind(kind,email){email=ssEmail(email);return(kind==='org'?db.orgs:db.market.vendors).find(a=>a.password&&ssEmail(a.email)===email)}
function ssPassword(d){acPw(d.password);if(d.password!==d.password2)throw Error('兩次輸入的密碼不同');return d.password}
function ssEnter(kind,id){db.session[kind]=id;if(kind==='org')db.demoRole='owner';else db.market.vendorRole='admin';save()}
function ssLeave(kind){db.session[kind]=null;if(kind==='org')db.account.pendingCode=false;save()}
function ssLogin(kind,email,pw,now=Date.now()){
 email=ssEmail(email);
 if(kind==='org'&&email===db.account.user.email){let r=acLogin(email,pw,now);if(r==='ok')ssEnter('org',SS_DEMO_ORG);return r}
 let k=kind+'|'+email,fails=(db.loginFails[k]||[]).filter(t=>now-t<AC_WINDOW);
 if(fails.length>=AC_LOCK_LIMIT)throw Error('嘗試次數過多，請 15 分鐘後再試');
 let a=ssFind(kind,email);if(!a||a.password!==pw){db.loginFails[k]=[...fails,now];save();throw Error('Email 或密碼錯誤')}
 delete db.loginFails[k];ssEnter(kind,a.id);return 'ok';
}
function ssOrgSignup(d){
 let name=String(d.name||'').trim(),email=ssEmail(d.email);
 if(!name)throw Error('請填寫單位名稱');if(!mkValidTaxId(d.taxId))throw Error('統一編號格式或檢查碼錯誤');
 if(db.orgs.some(o=>o.taxId===d.taxId))throw Error('此統一編號已註冊');
 if(!String(d.contact||'').trim())throw Error('請填寫聯絡人');if(!/^0\d{8,9}$/.test(mkPhone(d.phone)))throw Error('聯絡電話格式錯誤');
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw Error('Email 格式錯誤');if(db.orgs.some(o=>ssEmail(o.email)===email))throw Error('此 Email 已註冊');
 let o={id:'ORG'+(++db.orgSeq),name,taxId:d.taxId,contact:d.contact.trim(),phone:d.phone,email,password:ssPassword(d),status:'pending',verified:false};
 db.orgs.push(o);save();return o;
}
function ssOrgVerify(id){ssOrg(id).verified=true;save()}
function ssOrgReview(id,status,note=''){
 let o=ssOrg(id);note=String(note).trim();if(!o||id===SS_DEMO_ORG||!['approved','rejected','suspended'].includes(status))throw Error('狀態錯誤');
 if(!o.verified)throw Error('主辦單位尚未完成 Email 驗證');if(status!=='approved'&&!note)throw Error('退回或暫停必須填寫原因');
 o.status=status;o.reviewNote=status==='approved'?'':note;
 mkNotify(o.id,status==='approved'?'主辦單位資格已通過審核，現在可以建立賽事。':'主辦單位資格'+MK_STATUS[status]+'：'+note);save();
}
function ssForgot(kind,email){let a=ssFind(kind,email);if(a){let t=acToken();db.resets[t]={kind,id:a.id,expires:Date.now()+3600000};save();return t}return null}
function ssReset(token,d){let r=db.resets[token];if(!r||Date.now()>r.expires)throw Error('連結無效或已過期');let pw=ssPassword(d),a=r.kind==='org'?ssOrg(r.id):mkVendor(r.id);a.password=pw;delete db.resets[token];delete db.loginFails[r.kind+'|'+ssEmail(a.email)];save();return r.kind}

// Route guard for organizer pages: login first, then approval, then ownership of the event in the URL.
function ssGate(p,id){
 if(!SS_ADMIN_ROUTES.includes(p))return false;
 let o=ssOrg(db.session.org);if(!o){orgEntry();return true}
 if(o.status!=='approved'){orgPending(o);return true}
 if(id&&event(id)&&!orgMine(id)){mkFlash='這場賽事屬於其他主辦單位';admin();return true}
 return false;
}

// Pages
const ssPwFields='<div class="row"><label>密碼（12–72 字元）<input name="password" type="password" minlength="12" maxlength="72" autocomplete="off" required></label><label>再次輸入密碼<input name="password2" type="password" autocomplete="off" required></label></div><p class="muted">密碼只存在這個瀏覽器，請勿使用您在其他網站的真實密碼。</p>';
function ssLoginForm(kind){let code=kind==='org'&&db.account.pendingCode;return '<form class="card" data-mkf="sslogin" data-kind="'+kind+'"><h2>登入</h2>'+(code?'<p>密碼正確，請輸入兩步驟驗證碼。</p><label>驗證碼或備用碼<input name="code" required></label><button>送出驗證碼</button>':'<div class="row"><label>Email<input name="email" type="email" required></label><label>密碼<input name="pw" type="password" autocomplete="off" required></label></div><button>登入</button> <a href="#ssforgot/'+kind+'">忘記密碼？</a>')+'</form>'}
function orgEntry(){mkPage('<h1>主辦方後台</h1><p class="muted">賽事單位在此註冊、登入並管理自己的比賽。展示版的帳號只存在這個瀏覽器，不是真正的登入。</p><div class="card"><h2>先看看示範資料</h2><p>直接進入已有賽事、報名與成績的示範主辦單位，不用註冊。</p><button data-mk="ssdemo">以示範主辦單位進入</button></div>'+ssLoginForm('org')+'<form class="card" data-mkf="orgsignup"><h2>新賽事單位註冊</h2><p class="muted">流程：送出註冊 → 驗證 Email → 平台審核 → 建立比賽。請勿輸入真實資料。</p><label>單位名稱<input name="name" required maxlength="100"></label><div class="row"><label>統一編號<input name="taxId" required inputmode="numeric" maxlength="8" placeholder="例：12345675"></label><label>聯絡人<input name="contact" required></label></div><div class="row"><label>聯絡電話<input name="phone" required placeholder="例：0900000000"></label><label>Email<input name="email" type="email" required></label></div>'+ssPwFields+'<button>送出註冊</button></form><p><a href="#platform">平台管理員：審核主辦單位與廠商 →</a></p>')}
function orgPending(o){mkPage('<h1>'+esc(o.name)+'</h1>'+ssBar()+(o.verified?'':'<div class="card"><h2>模擬收件匣</h2><p>收件者 '+esc(o.email)+'：請驗證您的主辦單位帳號 Email。</p><button data-mk="orgverify" data-o="'+esc(o.id)+'">開啟驗證連結</button></div>')+'<div class="card"><h2>審核狀態：'+esc(MK_STATUS[o.status])+'</h2>'+(o.reviewNote?'<p class="error">'+esc(o.reviewNote)+'</p>':'')+'<p>'+(o.verified?'Email 已驗證。':'請先驗證 Email。')+'平台審核通過後即可建立比賽。</p><p><a href="#platform/'+esc(o.status)+'">展示：以平台管理員身分審核 →</a></p></div>')}
function ssPlatformOrgs(status){let list=db.orgs.filter(o=>o.status===status&&o.id!==SS_DEMO_ORG);return '<h2>主辦單位</h2>'+(list.length?list.map(o=>'<form class="card" data-mkf="orgreview" data-o="'+esc(o.id)+'"><h3>'+esc(o.name)+'</h3><p class="muted">統編 '+esc(o.taxId)+' · 聯絡人 '+esc(o.contact)+' · '+esc(o.phone)+' · '+esc(o.email)+(o.verified?'':' · Email 未驗證')+'</p><label>審核備註（退回或暫停必填）<input name="note" value="'+esc(o.reviewNote||'')+'"></label><button name="status" value="approved">通過</button> <button class="secondary" name="status" value="rejected">退回</button> <button class="secondary" name="status" value="suspended">暫停</button></form>').join(''):'<p class="muted">沒有'+MK_STATUS[status]+'的主辦單位。</p>')}
// Shown at the top of the organizer pages; also carries the one-time success message.
function ssBar(){let o=ssOrg(db.session?.org),f=mkFlash;mkFlash='';return(f?'<p class="tag" role="status">'+esc(f)+'</p>':'')+(o?'<p>目前登入：<strong>'+esc(o.name)+'</strong> · <a href="#orglogout">登出</a></p>':'')}
function ssVendorBar(){let v=mkVendor(db.session.vendor);return v?'<div class="card"><p>目前登入：<strong>'+esc(v.name)+'</strong></p><a class="btn" href="#vendorhome/'+esc(v.id)+'">進入廠商後台</a> <a class="btn secondary" href="#vendorlogout">登出</a></div>':''}
function ssForgotPage(kind,sent=null){let back=kind==='org'?'admin':'vendor';mkPage('<a href="#'+back+'">← 返回登入</a><h1>忘記密碼（展示）</h1><form class="card" data-mkf="ssforgot" data-kind="'+kind+'"><label>註冊時的 Email<input name="email" type="email" required></label><button>寄送重設連結</button></form>'+(sent?'<div class="card"><p>如果此 Email 有註冊帳號，重設連結已寄出，1 小時內有效。</p>'+(sent.token?'<p>模擬收件匣（'+esc(sent.email)+'）：<a href="#ssreset/'+sent.token+'">重設密碼</a></p>':'')+'</div>':'')+(kind==='org'?'<p class="muted">示範主辦單位的密碼請到 <a href="#acforgot">帳號頁</a>重設。</p>':''))}
function ssResetPage(token){let ok=db.resets[token]&&Date.now()<=db.resets[token].expires;mkPage('<h1>重設密碼（展示）</h1>'+(ok?'<form class="card" data-mkf="ssreset" data-token="'+esc(token)+'">'+ssPwFields+'<button>設定密碼</button></form>':'<p class="error">連結無效或已過期</p>'))}
// Registered accounts get their own short account page; the demo organizer keeps the full security demo.
const ssAccounts=()=>[ssOrg(db.session.org),mkVendor(db.session.vendor)].filter(a=>a?.password);
function ssAccountPage(){mkPage('<h1>帳號</h1>'+ssAccounts().map(a=>{let kind=ssOrg(a.id)?'org':'vendor';return '<div class="card"><h2>'+esc(a.name)+'</h2><p>'+(kind==='org'?'主辦單位':'廠商')+' · '+esc(a.email)+' · '+esc(MK_STATUS[a.status])+'</p><a class="btn" href="#'+(kind==='org'?'admin':'vendorhome/'+esc(a.id))+'">進入後台</a> <a class="btn secondary" href="#'+kind+'logout">登出</a><form data-mkf="sspassword" data-kind="'+kind+'" data-id="'+esc(a.id)+'"><h3>變更密碼</h3><label>目前密碼<input name="cur" type="password" autocomplete="off" required></label>'+ssPwFields+'<button>變更密碼</button></form></div>'}).join(''))}
function sessionRoute(p,id){switch(p){
 case'orglogout':ssLeave('org');location.hash='admin';return true;
 case'vendorlogout':ssLeave('vendor');location.hash='vendor';return true;
 case'ssforgot':ssForgotPage(id==='org'?'org':'vendor');return true;
 case'ssreset':ssResetPage(id);return true;
 case'vendorhome':{let v=mkVendor(id);if(v&&db.session.vendor!==id){if(v.password){mkFlash='請先登入此廠商帳號';vendorEntry();return true}db.session.vendor=id;save()}return false}
 case'account':if(ssAccounts().length){ssAccountPage();return true}return false}
 return false}
Object.assign(mkActions,{
 ssdemo:()=>{ssEnter('org',SS_DEMO_ORG);return '已進入示範主辦單位'},
 sslogin:d=>{if(d.kind==='org'&&db.account.pendingCode){acLoginCode(d.code);ssEnter('org',SS_DEMO_ORG);return '登入成功'}if(ssLogin(d.kind,d.email,d.pw)==='need_code')return '密碼正確，請輸入驗證碼';if(d.kind==='vendor')location.hash='vendorhome/'+db.session.vendor;return '登入成功'},
 orgsignup:d=>{let o=ssOrgSignup(d);ssEnter('org',o.id);return '註冊完成，請在下方模擬收件匣驗證 Email'},
 orgverify:d=>{ssOrgVerify(d.o);return 'Email 已驗證，等待平台審核'},
 orgreview:d=>{ssOrgReview(d.o,d.status,d.note);return '已更新主辦單位狀態'},
 ssforgot:d=>{ssForgotPage(d.kind,{email:ssEmail(d.email),token:ssForgot(d.kind,d.email)});return false},
 ssreset:d=>{let kind=ssReset(d.token,d);location.hash=kind==='org'?'admin':'vendor';return '密碼已重設，請重新登入'},
 sspassword:d=>{let a=d.kind==='org'?ssOrg(d.id):mkVendor(d.id);if(a.password!==d.cur)throw Error('目前密碼錯誤');a.password=ssPassword(d);save();return '密碼已變更'}
});
