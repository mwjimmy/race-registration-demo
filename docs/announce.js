'use strict';
// Demo V0.11.0: event announcements and simulated notification mail (LocalStorage only). Mirrors src/announcements.php.
const AN_STATE={scheduled:'已排程',published:'已發布',withdrawn:'已撤下'};
const AN_AUDIENCE={all:'已繳費與待繳費',paid:'只有已繳費',pending:'只有待繳費'};
const AN_BLANK='（請填寫）',AN_DAILY=10;
const AN_TEMPLATES={
 reminder:['賽前提醒',e=>'提醒您，「'+e.name+'」將於 '+e.date+' 在 '+e.location+' 舉行。\n\n報到時間：（請填寫）\n報到地點：（請填寫）\n寄物與交通：（請填寫）\n\n請攜帶報到 QR code，並提早到場。'],
 change:['賽事異動',()=>'本賽事有以下異動：\n\n原訂：（請填寫）\n改為：（請填寫）\n\n造成不便，敬請見諒。'],
 weather:['天候應變說明',()=>'因應天候，賽事目前的安排如下：\n\n（請填寫）\n\n最新消息請以賽事頁公告為準。'],
 payment:['繳費提醒',()=>'您的報名尚未完成繳費，逾期將自動取消並釋出名額。\n\n請到「我的報名」查看訂單的繳費期限。'],
 results:['成績公布',()=>'本賽事成績已公布，請到「賽事成績」查詢。\n\n如對成績有疑問，請於 （請填寫） 前與我們聯絡。']};
const anTime=t=>new Date(t+8*3600000).toISOString().slice(0,16).replace('T',' ');
function announceEnsure(){
 db.announcements??=[];db.announceSeq??=0;
 if(!db.announceSeeded){db.announceSeeded=1;
  if(event('CITY2027'))db.announcements.push(
   {id:++db.announceSeq,event:'CITY2027',title:'交通管制與接駁資訊',body:'比賽當天 04:30 起市政府周邊道路管制，請搭乘大會接駁車或提早到場。\n\n接駁車 04:00 起於台北車站東三門發車，每 10 分鐘一班。',page:true,pinned:true,mail:false,audience:'all',cats:[],at:timestamp('2026-12-10T10:00'),mailed:null,count:null,withdrawn:false},
   {id:++db.announceSeq,event:'CITY2027',title:'完賽毛巾款式公布',body:'2027 年完賽毛巾採用河岸晨光設計，完賽後於終點區領取。',page:true,pinned:false,mail:false,audience:'all',cats:[],at:timestamp('2026-12-01T09:00'),mailed:null,count:null,withdrawn:false});
  save()}
 anTick();
}
const anState=(a,now=Date.now())=>a.withdrawn?'withdrawn':a.at>now?'scheduled':'published';
// Order contacts and the runners themselves, each address once.
function anRecipients(eid,audience,cats){let st=audience==='all'?['paid','pending']:[audience],out=new Set();
 for(let o of db.orders)if(o.event===eid&&st.includes(o.status))for(let m of o.members)if(!cats.length||cats.includes(m.category))for(let x of [o.email,m.email]){x=String(x||'').trim().toLowerCase();if(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))out.add(x)}
 return [...out]}
// The backend's bin/announce.php: mails what is due, once.
function anTick(now=Date.now()){let changed=false;for(let a of db.announcements)if(a.mail&&!a.mailed&&!a.withdrawn&&a.at<=now){let e=event(a.event),to=anRecipients(a.event,a.audience,a.cats);for(let x of to)db.market.mail.unshift({to:x,subject:'【'+(e?.name||a.event)+'】'+a.title,at:mkNow(),event:a.event});a.mailed=now;a.count=to.length;changed=true}if(changed)save()}
const anPublic=(eid,now=Date.now())=>(db.announcements||[]).filter(a=>a.event===eid&&a.page&&anState(a,now)==='published').sort((x,y)=>y.pinned-x.pinned||y.at-x.at||y.id-x.id);
function anSave(eid,d,now=Date.now()){
 if(!demoCanWrite())throw Error('沒有權限');let e=event(eid);if(!e)throw Error('賽事不存在');
 let title=String(d.title||'').replace(/\s+/g,' ').trim(),body=String(d.body||'').trim();if(!title||!body)throw Error('請填寫標題與內容');if([...title].length>100||[...body].length>5000)throw Error('標題最多 100 字、內容最多 5,000 字');
 if((title+body).includes(AN_BLANK))throw Error('內容還有「（請填寫）」，請填好或刪除後再發布');
 let old=d.id?db.announcements.find(a=>a.id===Number(d.id)&&a.event===eid):null;if(d.id&&!old)throw Error('查無公告');let state=old&&anState(old,now);
 if(state==='withdrawn')throw Error('這則公告已撤下');
 if(state==='published'){if(!old.page)throw Error('通知信已寄出，不能再修改');Object.assign(old,{title,body,pinned:!!d.pinned});save();return old}
 let page=!!d.page,mail=!!d.mail;if(!page&&!mail)throw Error('請至少選擇「顯示在賽事頁」或「寄 Email」');if(!AN_AUDIENCE[d.audience||'all'])throw Error('收件人設定錯誤');
 let at=d.at?timestamp(d.at):now;if(!Number.isFinite(at)||at>now+366*86400000)throw Error('預定時間最遠只能設定在一年內');at=Math.max(at,now);
 if(mail&&db.announcements.filter(a=>a!==old&&a.event===eid&&a.mail&&!a.withdrawn&&(a.created||0)>now-86400000).length>=AN_DAILY)throw Error('同一場賽事 24 小時內最多寄 10 則通知信，請稍後再試');
 let a={event:eid,title,body,page,pinned:page&&!!d.pinned,mail,audience:d.audience||'all',cats:(d.cats||[]).filter(c=>e.categories.some(x=>x.code===c)),at,mailed:null,count:null,withdrawn:false,created:old?.created??now};
 if(old)a=Object.assign(old,a);else{a.id=++db.announceSeq;db.announcements.push(a)}save();anTick(now);return a}
function anWithdraw(eid,id){if(!demoCanWrite())throw Error('沒有權限');let a=db.announcements.find(x=>x.id===Number(id)&&x.event===eid);if(!a)throw Error('查無公告');a.withdrawn=true;save();return a}
// Called when an event is cancelled: a waiting reminder must not go out any more.
function anStop(eid,now=Date.now()){let n=0;for(let a of db.announcements||[])if(a.event===eid&&anState(a,now)==='scheduled'){a.withdrawn=true;n++}return n}
function announcementBlock(e){let list=anPublic(e.id),m=db.market?.meta?.[e.id];
 return (m?.cancelledAt?'<div class="card notice-stop"><h2>賽事停辦</h2><p class="pre">'+esc(m.cancelNotice)+'</p></div>':m?.postponedAt?'<div class="card notice-stop"><h2>賽事延期</h2><p>原訂 '+esc(m.postponedFrom)+'，改為 '+esc(e.date)+'。</p><p class="pre">'+esc(m.postponeNotice)+'</p></div>':'')+(list.length?'<section class="card"><h2>賽事公告</h2>'+list.map(a=>'<article class="announce"><h3>'+(a.pinned?'<span class="pin">置頂</span> ':'')+esc(a.title)+'</h3><small class="muted">'+esc(anTime(a.at))+'</small><p class="pre">'+esc(a.body)+'</p></article>').join('')+'</section>':'')}
function announceAdminPage(eid,flash=''){if(!demoCanWrite())return admin();let e=event(eid);if(!e)return admin();let editing=null,rows=db.announcements.filter(a=>a.event===eid).sort((x,y)=>y.at-x.at||y.id-x.id);
 app.innerHTML='<a href="#admin">← 返回後台</a><h1>公告與通知信：'+esc(e.name)+'</h1><p class="muted">展示版不會真的寄信，寄信紀錄列在<a href="#market/'+encodeURIComponent(eid)+'">廠商媒合</a>頁的模擬寄信佇列；排程公告在到時間後、下次開啟頁面時發布。</p>'
  +'<form class="card"><h2 id="anHead">新增公告</h2><label id="anTplRow">範本（選填）<select id="anTpl"><option value="">不使用</option>'+Object.entries(AN_TEMPLATES).map(([k,v])=>'<option value="'+k+'">'+v[0]+'</option>').join('')+'</select></label><label>標題<input id="anTitle" maxlength="100" required></label><label>內容<textarea id="anBody" rows="8" maxlength="5000" required></textarea></label>'
  +'<fieldset id="anChannel"><legend>發布方式</legend><label class="inline"><input type="checkbox" id="anPage" checked> 顯示在賽事頁</label><label class="inline"><input type="checkbox" id="anMail"> 寄 Email 給報名者（模擬）</label></fieldset><label class="inline" id="anPinRow"><input type="checkbox" id="anPin"> 置頂</label>'
  +'<fieldset id="anTo" hidden><legend>收件人</legend><label>繳費狀態<select id="anAudience">'+Object.entries(AN_AUDIENCE).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><p>組別（不勾＝全部）</p>'+e.categories.map(c=>'<label class="inline"><input type="checkbox" data-ancat value="'+esc(c.code)+'"> '+esc(c.name)+'</label>').join('')+'<p>目前 <strong id="anCount">0</strong> 個 Email（訂單聯絡人與跑者本人，同一個 Email 只寄一封）</p></fieldset>'
  +'<label id="anAtRow">發布時間（台灣時間，空白＝立即發布）<input id="anAt" type="datetime-local"></label><p class="'+(flash?'ok':'error')+'" id="message">'+esc(flash)+'</p><button id="anSave">立即發布</button> <button type="button" id="anCancel" class="secondary" hidden>取消修改</button></form><h2>公告紀錄</h2>'
  +(rows.length?rows.map(a=>{let s=anState(a);return '<article class="card announce"><p><span class="state '+s+'">'+AN_STATE[s]+'</span>'+(a.pinned?' <span class="pin">置頂</span>':'')+'</p><h3>'+esc(a.title)+'</h3><small class="muted">'+(s==='scheduled'?'預定 ':'')+esc(anTime(a.at))+' · '+[a.page?'賽事頁':'',a.mail?'Email（'+AN_AUDIENCE[a.audience]+(a.cats.length?'，'+esc(a.cats.join('、')):'')+'）'+(a.count==null?'':'，模擬寄出 '+a.count+' 封'):''].filter(Boolean).join(' · ')+'</small><p class="pre">'+esc(a.body)+'</p>'
   +(s==='withdrawn'||(s==='published'&&!a.page)?'':'<div class="row"><button type="button" class="secondary" data-anedit="'+a.id+'">'+(s==='scheduled'?'修改':'更正內容')+'</button><button type="button" class="secondary" data-anwd="'+a.id+'">'+(s==='scheduled'?'取消排程':'撤下')+'</button></div>')+'</article>'}).join(''):'<p class="muted">還沒有公告。</p>');
 const q=k=>document.querySelector('#'+k),cats=()=>[...document.querySelectorAll('[data-ancat]')].filter(x=>x.checked).map(x=>x.value),out=()=>editing&&anState(editing)==='published';
 const draw=()=>{let locked=!!out();q('anTplRow').hidden=!!editing;q('anChannel').hidden=q('anAtRow').hidden=locked;q('anTo').hidden=locked||!q('anMail').checked;q('anPinRow').hidden=!q('anPage').checked;q('anCancel').hidden=!editing;q('anHead').textContent=!editing?'新增公告':locked?'更正賽事頁公告':'修改排程公告';q('anSave').textContent=locked?'儲存更正':q('anAt').value?'排程發布':'立即發布';q('anCount').textContent=anRecipients(eid,q('anAudience').value||'all',cats()).length};
 form().onchange=ev=>{if(ev.target.id==='anTpl'&&q('anTpl').value){let [t,b]=AN_TEMPLATES[q('anTpl').value];if((q('anTitle').value||q('anBody').value)&&!confirm('以範本取代目前的標題與內容？')){q('anTpl').value='';return}q('anTitle').value=t;q('anBody').value=b(e);if(q('anTpl').value==='payment')q('anAudience').value='pending'}draw()};
 q('anCancel').onclick=()=>announceAdminPage(eid);
 document.querySelectorAll('[data-anedit]').forEach(b=>b.onclick=()=>{let a=editing=db.announcements.find(x=>x.id===Number(b.dataset.anedit));form().reset();q('anTitle').value=a.title;q('anBody').value=a.body;q('anPage').checked=a.page;q('anMail').checked=a.mail;q('anPin').checked=a.pinned;q('anAudience').value=a.audience;document.querySelectorAll('[data-ancat]').forEach(x=>x.checked=a.cats.includes(x.value));q('anAt').value=anTime(a.at).replace(' ','T');msg(out()&&a.mail?'只會更正賽事頁的內容，不會重新寄信。':'');draw();form().scrollIntoView({behavior:'smooth'})});
 document.querySelectorAll('[data-anwd]').forEach(b=>b.onclick=()=>{let a=db.announcements.find(x=>x.id===Number(b.dataset.anwd)),s=anState(a);if(!confirm(s==='scheduled'?'取消這則排程公告？':'從賽事頁撤下這則公告？'+(a.mailed?'已寄出的 Email 無法收回。':'')))return;try{anWithdraw(eid,a.id);announceAdminPage(eid,s==='scheduled'?'已取消排程':'已撤下')}catch(err){msg(err.message)}});
 form().onsubmit=ev=>{ev.preventDefault();try{let n=anRecipients(eid,q('anAudience').value,cats()).length,mail=!out()&&q('anMail').checked;if(mail&&!n&&!q('anAt').value)throw Error('目前沒有符合條件的收件人');if((q('anTitle').value+q('anBody').value).includes(AN_BLANK))throw Error('內容還有「（請填寫）」，請填好或刪除後再發布');
  if(mail&&!confirm((q('anAt').value?'將在預定時間寄信，目前符合條件的有 ':'將立即寄信給 ')+n+' 個 Email（模擬）。確定？'))return;let locked=out(),a=anSave(eid,{id:editing?.id,title:q('anTitle').value,body:q('anBody').value,page:q('anPage').checked,mail:q('anMail').checked,pinned:q('anPin').checked,audience:q('anAudience').value,cats:cats(),at:q('anAt').value});
  announceAdminPage(eid,locked?'已更正賽事頁公告':anState(a)==='scheduled'?'已排程':'已發布'+(a.mail?'，模擬寄出 '+a.count+' 封通知信':''))}catch(err){msg(err.message)}};
 draw()}
function announceRoute(p,id){if(p!=='announce')return false;announceAdminPage(id);return true}
