'use strict';
// Demo V0.9.9: race-day check-in, waitlist and promo codes, simulated in the browser (LocalStorage only).
// Mirrors src/checkin.php, src/waitlist.php and src/promo.php of the PHP portal. No real QR scanning or e-mail.
const WAIT_HOURS=48;
const WAIT_STATUS={waiting:'候補中',offered:'名額保留中',used:'已報名',expired:'保留逾期',withdrawn:'已取消'};
function checkinEnsure(){
 db.promos??=[];db.waitlist??=[];db.checkins??=[];db.waitSeq??=0;db.promoSeq??=0;
 if(!db.checkinSeeded){db.checkinSeeded=1;let city=event('CITY2027');
  if(city){city.settings={...city.settings,groupDiscountMin:5,groupDiscountPercent:5};
   if(!city.categories.some(c=>c.code==='ELITE'))city.categories.push({code:'ELITE',name:'菁英邀請組',fee:2000,quota:2,startTime:'05:50',earlyFee:null,minAge:18,maxAge:null,gender:''});
   const runner=(n,name,gender,birthday,mobile)=>({id:'d3m0'+n+'-0000-4000-8000-00000000'+n,event:'CITY2027',email:'elite'+n+'@example.com',fields:['name','category','gender','birthday','mobile','email','shirt_size','emergency_name','emergency_phone','club'],members:[{name,gender,birthday,mobile,email:'elite'+n+'@example.com',shirt_size:gender==='F'?'S':'L',emergency_name:'家人',emergency_phone:'0900000000',club:'',category:'ELITE',fee:2000}],mode:'single',refund:'',items:[],method:'onsite',address:'',subtotal:2000,addons:0,shipping:0,total:2000,status:'paid',expires:Date.now()});
   if(!db.orders.some(o=>o.event==='CITY2027'&&o.members.some(m=>m.category==='ELITE')))db.orders.push(runner('0013','周志明','M','1987-06-06','0911000113'),runner('0014','許雅雯','F','1990-10-10','0911000114'));
   db.promos.push({id:++db.promoSeq,event:'CITY2027',code:'CITY200',kind:'amount',value:200,maxUses:50,categories:[],active:true},{id:++db.promoSeq,event:'CITY2027',code:'HALF10',kind:'percent',value:10,maxUses:null,categories:['HALF'],active:true});
   db.waitlist.push({id:++db.waitSeq,event:'CITY2027',category:'ELITE',name:'候補示範',email:'wait.demo@example.com',status:'waiting',created:Date.now()});}
  save()}
 waitTick();
}
// --- Waitlist: held offers count as used places, so nobody else can take them ---
function waitHeld(eid,code){return (db.waitlist||[]).filter(w=>w.event===eid&&w.category===code&&w.status==='offered').length}
function waitPosition(w){return db.waitlist.filter(x=>x.event===w.event&&x.category===w.category&&x.status==='waiting'&&x.id<=w.id).length}
function waitTick(now=Date.now()){let changed=false;
 for(let w of db.waitlist)if(w.status==='offered'&&now>=w.offerExpires){w.status='expired';changed=true}
 let keys=new Set(db.waitlist.filter(w=>w.status==='waiting').map(w=>w.event+'|'+w.category));
 for(let k of keys){let [eid,code]=k.split('|'),e=event(eid),c=e?.categories.find(x=>x.code===code);if(!c||typeof phase!=='function'||phase(e,now)!=='開放報名')continue;
  let free=c.quota-used(eid,code);while(free-->0){let w=db.waitlist.filter(x=>x.event===eid&&x.category===code&&x.status==='waiting').sort((a,b)=>a.id-b.id)[0];if(!w)break;let end=timestamp(settings(e).regEnd);w.status='offered';w.offerExpires=Math.min(now+WAIT_HOURS*3600000,Number.isFinite(end)?end:Infinity);changed=true}}
 if(changed)save()}
function dwJoin(eid,code,name,email){let e=event(eid),c=e?.categories.find(x=>x.code===code);if(!c)throw Error('組別不存在');if(phase(e)!=='開放報名')throw Error('報名期間已結束');
 if(c.quota-used(eid,code)>0)throw Error('此組別還有名額，請直接報名');name=String(name||'').trim();email=String(email||'').trim().toLowerCase();if(!name||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw Error('請填寫姓名與 Email');
 if(db.waitlist.some(w=>w.event===eid&&w.category===code&&w.email===email&&['waiting','offered'].includes(w.status)))throw Error('此 Email 已在候補名單中');
 let w={id:++db.waitSeq,event:eid,category:code,name,email,status:'waiting',created:Date.now()};db.waitlist.push(w);save();return w}
function dwWithdraw(id){let w=db.waitlist.find(x=>x.id===id);if(!w)throw Error('查無候補紀錄');if(['waiting','offered'].includes(w.status)){w.status='withdrawn';save();waitTick()}return w}
// Called by the registration form (docs/app.js): which offer, if any, this registration uses.
function demoWaitOffer(eid){let w=db.waitlist.find(x=>x.id===Number(db.activeOffer)&&x.event===eid&&x.status==='offered');return w||null}
function demoUseOffer(o){let w=demoWaitOffer(o.event);if(!w)return;if(!o.members.some(m=>m.category===w.category))throw Error('候補名額只適用於候補的組別');w.status='used';w.order=o.id;db.activeOffer=null}
// --- Promo codes and group discount (no stacking: the larger discount applies to registration fees) ---
const promoUses=p=>db.orders.filter(o=>o.promo===p.code&&o.event===p.event&&!['expired','cancelled'].includes(o.status)).length;
function demoDiscount(e,members,code,now=Date.now()){
 let rows=members.map(m=>[m.category,price(e,e.categories.find(c=>c.code===m.category),now)]),sub=rows.reduce((s,r)=>s+r[1],0),r=settings(e),group=0,off=0,promo=null;
 if(r.groupDiscountMin&&r.groupDiscountPercent&&members.length>=r.groupDiscountMin)group=Math.floor(sub*r.groupDiscountPercent/100);
 code=String(code||'').trim().toUpperCase();
 if(code){promo=db.promos.find(p=>p.event===e.id&&p.code===code);if(!promo||!promo.active||(promo.starts&&now<timestamp(promo.starts))||(promo.ends&&now>=timestamp(promo.ends)))throw Error('優惠碼無效或不在使用期間');
  if(promo.maxUses!=null&&promoUses(promo)>=promo.maxUses)throw Error('優惠碼已達使用上限');
  let eligible=rows.filter(([c])=>!promo.categories.length||promo.categories.includes(c)).reduce((s,x)=>s+x[1],0);if(!eligible)throw Error('優惠碼不適用所選組別');
  off=promo.kind==='amount'?Math.min(promo.value,eligible):Math.floor(eligible*promo.value/100)}
 if(promo&&off>=group)return{subtotal:sub,discount:off,kind:'promo',promo:promo.code,ignored:false};
 return{subtotal:sub,discount:group,kind:group?'group':null,promo:null,ignored:!!promo}}
function dpSave(eid,d){if(!demoCanWrite())throw Error('沒有權限');let e=event(eid);if(!e)throw Error('賽事不存在');let code=String(d.code||'').trim().toUpperCase();if(!/^[A-Z0-9_-]{3,32}$/.test(code))throw Error('優惠碼格式錯誤（3–32 個英數字）');
 let kind=d.kind,value=Number(d.value);if(!['amount','percent'].includes(kind)||!Number.isInteger(value)||value<1||(kind==='percent'&&value>100))throw Error('折扣數值錯誤');
 let maxUses=d.maxUses===''||d.maxUses==null?null:Number(d.maxUses);if(maxUses!==null&&(!Number.isInteger(maxUses)||maxUses<1))throw Error('使用上限需為正整數');
 let cats=(d.categories||[]).filter(c=>e.categories.some(x=>x.code===c)),id=Number(d.id||0),old=id?db.promos.find(p=>p.id===id&&p.event===eid):null;if(id&&!old)throw Error('查無優惠碼');
 if(db.promos.some(p=>p.event===eid&&p.code===code&&p.id!==id))throw Error('優惠碼已存在');if(old&&maxUses!==null&&maxUses<promoUses(old))throw Error('使用上限不能低於已使用次數');
 let p={id:id||++db.promoSeq,event:eid,code,kind,value,maxUses,categories:cats,active:!!d.active};if(old)Object.assign(old,p);else db.promos.push(p);save();return p}
function dpGroup(eid,min,pct){if(!demoCanWrite())throw Error('沒有權限');let e=event(eid);min=min===''?null:Number(min);pct=pct===''?null:Number(pct);if((min===null)!==(pct===null))throw Error('團體折扣需同時填寫人數與折扣');
 if(min!==null&&(!Number.isInteger(min)||min<2||min>100||!Number.isInteger(pct)||pct<1||pct>90))throw Error('人數 2–100、折扣 1–90%');e.settings={...(e.settings||{}),groupDiscountMin:min,groupDiscountPercent:pct};save()}
// --- Check-in ---
const checkinCode=(o,i)=>{let m=o.members[i];if(!m.checkinCode){m.checkinCode=[...crypto.getRandomValues(new Uint8Array(10))].map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();save()}return m.checkinCode};
const checkinOf=(o,i)=>db.checkins.find(k=>k.order===o.id&&k.i===i);
const canCheckin=()=>['owner','editor','checkin'].includes(demoRole());
function dkFind(eid,q){q=String(q||'').trim();if(!q)return [];let code=/^[A-Fa-f0-9]{20}$/.test(q)?q.toUpperCase():'';
 return db.orders.filter(o=>o.event===eid&&o.status==='paid').flatMap(o=>o.members.map((m,i)=>({o,m,i}))).filter(({m})=>(code&&m.checkinCode===code)||(m.bib&&m.bib===q)||(!code&&[...q].length>=2&&String(m.name).includes(q))).slice(0,20)}
function dkMark(orderId,i,d={}){if(!canCheckin())throw Error('沒有權限');let o=db.orders.find(x=>x.id===orderId);if(!o||!o.members[i])throw Error('查無跑者');if(o.status!=='paid')throw Error('訂單尚未繳費，不能報到');if(checkinOf(o,i))throw Error('此跑者已完成報到');
 if(d.size&&!['XS','S','M','L','XL','2XL','3XL'].includes(d.size))throw Error('尺寸錯誤');let k={order:o.id,i,at:Date.now(),proxy:String(d.proxy||'').trim().slice(0,100),size:d.size||'',note:String(d.note||'').trim().slice(0,200),by:demoRole()};db.checkins.push(k);save();return k}
function dkUndo(orderId,i){if(!['owner','editor'].includes(demoRole()))throw Error('只有管理員或編輯人員可以撤銷');let n=db.checkins.findIndex(k=>k.order===orderId&&k.i===i);if(n<0)throw Error('沒有報到紀錄');db.checkins.splice(n,1);save()}
function dkStats(eid){let e=event(eid),paid=db.orders.filter(o=>o.event===eid&&o.status==='paid'),rows=e.categories.map(c=>{let ms=paid.flatMap(o=>o.members.map((m,i)=>({o,m,i}))).filter(x=>x.m.category===c.code),done=ms.filter(x=>checkinOf(x.o,x.i));return [c.name,ms.length,done.length,done.filter(x=>checkinOf(x.o,x.i).proxy).length]});
 let p=rows.reduce((s,r)=>s+r[1],0),k=rows.reduce((s,r)=>s+r[2],0);return{rows,paid:p,checked:k,rate:p?Math.round(1000*k/p)/10:0}}
function dkMissing(eid){return db.orders.filter(o=>o.event===eid&&o.status==='paid').flatMap(o=>o.members.map((m,i)=>({o,m,i}))).filter(x=>!checkinOf(x.o,x.i))}
// --- Pages ---
const openEvents=()=>myEvents().filter(e=>e.published);
function checkinDeskPage(eid){if(!canCheckin())return admin();if(!eid||!event(eid)){app.innerHTML='<h1>現場報到</h1><p class="muted">選擇賽事。正式版的「現場報到人員」只能使用此頁。</p>'+(openEvents().length?'':'<p>還沒有已發布的賽事。</p>')+openEvents().map(e=>'<div class="card"><h2>'+esc(e.name)+'</h2><p>'+esc(e.date)+'</p><a class="btn" href="#checkindesk/'+encodeURIComponent(e.id)+'">開始報到</a></div>').join('');return}
 let e=event(eid),manager=['owner','editor'].includes(demoRole()),s=dkStats(eid);
 app.innerHTML='<a href="#checkindesk">← 切換賽事</a><h1>現場報到：'+esc(e.name)+'</h1><div class="card"><div class="grid">'+[['已繳費',s.paid],['已報到',s.checked],['報到率',s.rate+'%']].map(x=>'<div><small>'+x[0]+'</small><div class="metric">'+x[1]+'</div></div>').join('')+'</div>'+table(['組別','已繳費','已報到','代領'],s.rows.map(r=>[esc(r[0]),r[1],r[2],r[3]]))+'</div>'
  +'<form class="card"><label>輸入報到碼、號碼布或姓名（正式版可用相機掃描 QR code）<input id="dkq" required></label><button>查詢</button><p class="error" id="message"></p></form><div id="dkFound"></div>'
  +(manager?'<div class="card"><h2>未報到名單</h2><button type="button" id="dkMissing" class="secondary">顯示</button> <button type="button" id="dkCsv" class="secondary">下載 CSV</button><div id="dkMissingRows"></div></div>':'');
 const show=q=>{let rows=dkFind(eid,q),box=document.querySelector('#dkFound');box.innerHTML=rows.length?rows.map(({o,m,i})=>{let k=checkinOf(o,i);return '<div class="card"><h2>'+esc(m.bib||'未分配號碼')+'　'+esc(m.name)+'</h2><p>'+esc(e.categories.find(c=>c.code===m.category)?.name||m.category)+(wvText(eid,m)?' · '+esc(wvText(eid,m)):'')+' · 尺寸 '+esc(m.shirt_size||'—')+' · 手機 '+esc(maskPhone(m.mobile))+'</p>'+(gdState(m,o)?'<p>'+(gdState(m,o)==='given'?'未滿 18 歲 · 已有法定代理人同意':'<strong>未滿 18 歲 · 缺少法定代理人同意</strong>，請先補登記')+'</p>':'')+((o.items||[]).length?'<p>物資：'+o.items.map(x=>esc(x.name+' ×'+x.qty)).join('、')+'</p>':'')
  +(k?'<p class="ok">已報到 '+esc(new Date(k.at).toLocaleString('zh-TW'))+(k.proxy?' · 代領：'+esc(k.proxy):'')+(k.size?' · 發放尺寸 '+esc(k.size):'')+'</p>'+(manager?'<button type="button" class="secondary" data-undo="'+esc(o.id)+'|'+i+'">撤銷報到</button>':'')
  :'<div class="grid"><label>代領人（本人免填）<input data-proxy="'+i+'"></label><label>發放尺寸<select data-size="'+i+'"><option value="">同報名</option>'+['XS','S','M','L','XL','2XL','3XL'].map(x=>'<option>'+x+'</option>').join('')+'</select></label></div><button type="button" data-mark="'+esc(o.id)+'|'+i+'">確認報到</button>')+'</div>'}).join(''):'<div class="card"><p>查無已繳費跑者</p></div>';
  box.querySelectorAll('[data-mark]').forEach(b=>b.onclick=()=>{let [oid,i]=b.dataset.mark.split('|'),card=b.closest('.card');try{dkMark(oid,+i,{proxy:card.querySelector('[data-proxy]').value,size:card.querySelector('[data-size]').value});checkinDeskPage(eid);document.querySelector('#dkq').value=q;show(q);msg('報到完成')}catch(err){msg(err.message)}});
  box.querySelectorAll('[data-undo]').forEach(b=>b.onclick=()=>{let [oid,i]=b.dataset.undo.split('|');if(!confirm('確定撤銷這筆報到？'))return;try{dkUndo(oid,+i);checkinDeskPage(eid);document.querySelector('#dkq').value=q;show(q)}catch(err){msg(err.message)}})};
 form().onsubmit=ev=>{ev.preventDefault();show(document.querySelector('#dkq').value)};
 if(manager){document.querySelector('#dkMissing').onclick=()=>{let rows=dkMissing(eid);document.querySelector('#dkMissingRows').innerHTML='<p>共 '+rows.length+' 人</p>'+table(['號碼布','姓名','組別','手機','Email'],rows.map(({o,m})=>[esc(m.bib||'—'),esc(m.name),esc(m.category),esc(m.mobile||'—'),esc(o.email)]))};
  document.querySelector('#dkCsv').onclick=()=>download('checkin-missing.csv','bib,name,category,mobile,email\n'+dkMissing(eid).map(({o,m})=>[m.bib,m.name,m.category,m.mobile,o.email].map(cell).join(',')).join('\n'))}}
function checkinQrPage(orderId){let o=db.orders.find(x=>x.id===orderId);if(!o||o.status!=='paid')return orders();
 app.innerHTML='<a href="#order/'+encodeURIComponent(o.id)+'">← 返回訂單</a><h1>報到 QR code</h1><p class="muted">比賽當天出示給報到人員。展示版只顯示報到碼；正式版會顯示可掃描的 QR code。</p><div class="grid">'+o.members.map((m,i)=>{let k=checkinOf(o,i);return '<div class="card"><h2>'+esc(maskName(m.name))+'</h2><p>'+esc(m.category)+(m.bib?' · '+esc(m.bib):'')+'</p><p style="font:700 1.3rem monospace;letter-spacing:.08em;border:3px solid currentColor;padding:.8rem;text-align:center;word-break:break-all">'+esc(checkinCode(o,i))+'</p>'+(k?'<p class="ok">已報到 '+esc(new Date(k.at).toLocaleString('zh-TW'))+'</p>':'')+'</div>'}).join('')+'</div>'}
function waitJoinPage(eid){let e=event(eid);if(!e)return home();let full=e.categories.filter(c=>c.quota-used(eid,c.code)<=0);
 app.innerHTML='<a href="#event/'+encodeURIComponent(eid)+'">← 返回報名</a><h1>加入候補名單</h1><p>'+esc(e.name)+'</p>'+(full.length&&phase(e)==='開放報名'?'<form class="card"><p class="muted">有人取消或逾期未繳費時，依登記順序通知，名額保留 '+WAIT_HOURS+' 小時（展示版不寄信，請到候補狀態頁查看）。</p><label>組別<select id="wjCat">'+full.map(c=>'<option value="'+esc(c.code)+'">'+esc(c.name)+'</option>').join('')+'</select></label><label>姓名<input id="wjName" required></label><label>Email（虛構）<input id="wjEmail" type="email" required></label><label><input type="checkbox" required> 同意接收候補通知（測試資料）</label><p class="error" id="message"></p><button>登記候補</button></form>':'<div class="card"><p>目前沒有額滿的組別，請直接報名。</p></div>');
 if(full.length&&phase(e)==='開放報名')form().onsubmit=ev=>{ev.preventDefault();try{let w=dwJoin(eid,document.querySelector('#wjCat').value,document.querySelector('#wjName').value,document.querySelector('#wjEmail').value);location.hash='waitlist/'+w.id}catch(err){msg(err.message)}}}
function waitStatusPage(id){let w=db.waitlist.find(x=>x.id===Number(id));if(!w){app.innerHTML='<h1>候補狀態</h1><p>查無候補紀錄。</p>'+waitMine();return}let e=event(w.event),c=e?.categories.find(x=>x.code===w.category);
 app.innerHTML='<h1>候補狀態</h1><div class="card"><h2>'+esc(e?.name)+'</h2><p>'+esc(c?.name||w.category)+' · '+esc(maskName(w.name))+'</p><p class="metric">'+esc(WAIT_STATUS[w.status])+'</p>'+(w.status==='waiting'?'<p>目前順位：第 '+waitPosition(w)+' 位</p>':'')+(w.status==='offered'?'<p>請於 '+esc(new Date(w.offerExpires).toLocaleString('zh-TW'))+' 前完成報名。</p><button id="wsUse">前往報名</button> ':'')+(['waiting','offered'].includes(w.status)?'<button id="wsLeave" class="secondary">取消候補</button>':'')+'</div>'+waitMine();
 document.querySelector('#wsUse')?.addEventListener('click',()=>{db.activeOffer=w.id;save();location.hash='event/'+encodeURIComponent(w.event)});
 document.querySelector('#wsLeave')?.addEventListener('click',()=>{if(confirm('確定取消候補？')){dwWithdraw(w.id);render()}})}
const waitMine=()=>db.waitlist.length?'<div class="card"><h2>本機的候補紀錄</h2>'+table(['#','賽事','組別','狀態'],db.waitlist.map(w=>['<a href="#waitlist/'+w.id+'">'+w.id+'</a>',esc(event(w.event)?.name||w.event),esc(w.category),esc(WAIT_STATUS[w.status])]))+'</div>':'';
function waitAdminPage(eid){if(!demoCanWrite())return admin();let e=event(eid);if(!e)return admin();
 app.innerHTML='<a href="#admin">← 返回後台</a><h1>候補名單：'+esc(e.name)+'</h1><div class="card"><p class="muted">名額釋出（取消、逾期、換組、調高名額）時自動依序保留給下一位，保留 '+WAIT_HOURS+' 小時。</p>'+table(['#','組別','姓名','Email','狀態','登記時間','保留至'],db.waitlist.filter(w=>w.event===eid).map(w=>[w.id,esc(w.category),esc(w.name),esc(w.email),esc(WAIT_STATUS[w.status]),esc(new Date(w.created).toLocaleString('zh-TW')),w.offerExpires?esc(new Date(w.offerExpires).toLocaleString('zh-TW')):'—']))+'</div>'}
function promoAdminPage(eid){if(!demoCanWrite())return admin();let e=event(eid);if(!e)return admin();let r=settings(e);
 app.innerHTML='<a href="#admin">← 返回後台</a><h1>優惠碼與團體折扣：'+esc(e.name)+'</h1><div class="card">'+table(['ID','優惠碼','折扣','已用／上限','適用組別','狀態'],db.promos.filter(p=>p.event===eid).map(p=>[p.id,esc(p.code),p.kind==='amount'?money(p.value):p.value+'%',promoUses(p)+' / '+(p.maxUses??'不限'),esc(p.categories.join(', ')||'全部'),p.active?'啟用':'停用']))+'</div>'
  +'<form class="card" id="promoForm"><h2>新增或修改優惠碼</h2><p class="muted">與團體折扣不併用，自動採用折扣較高者；只折報名費。</p><label>ID（新增免填）<input id="pId" type="number"></label><label>優惠碼<input id="pCode" required></label><label>類型<select id="pKind"><option value="amount">固定金額</option><option value="percent">百分比</option></select></label><label>折扣<input id="pValue" type="number" required></label><label>使用上限（空白＝不限）<input id="pMax" type="number"></label><fieldset><legend>適用組別（不勾＝全部）</legend>'+e.categories.map(c=>'<label><input type="checkbox" data-pcat value="'+esc(c.code)+'"> '+esc(c.name)+'</label>').join('')+'</fieldset><label><input type="checkbox" id="pActive" checked> 啟用</label><p class="error" id="message"></p><button>儲存</button></form>'
  +'<form class="card" id="groupForm"><h2>團體折扣</h2><label>人數門檻（空白＝不提供）<input id="gMin" type="number" value="'+esc(r.groupDiscountMin??'')+'"></label><label>折扣 %<input id="gPct" type="number" value="'+esc(r.groupDiscountPercent??'')+'"></label><p class="error" id="groupMessage"></p><button>儲存團體折扣</button></form>';
 document.querySelector('#promoForm').onsubmit=ev=>{ev.preventDefault();try{dpSave(eid,{id:document.querySelector('#pId').value,code:document.querySelector('#pCode').value,kind:document.querySelector('#pKind').value,value:document.querySelector('#pValue').value,maxUses:document.querySelector('#pMax').value,categories:[...document.querySelectorAll('[data-pcat]')].filter(x=>x.checked).map(x=>x.value),active:document.querySelector('#pActive').checked});promoAdminPage(eid)}catch(err){msg(err.message)}};
 document.querySelector('#groupForm').onsubmit=ev=>{ev.preventDefault();try{dpGroup(eid,document.querySelector('#gMin').value,document.querySelector('#gPct').value);promoAdminPage(eid)}catch(err){document.querySelector('#groupMessage').textContent=err.message}}}
function checkinRoute(p,id){switch(p){case'checkindesk':checkinDeskPage(id);return true;case'checkinqr':checkinQrPage(id);return true;case'waitjoin':waitJoinPage(id);return true;case'waitlist':waitStatusPage(id);return true;case'waitadmin':waitAdminPage(id);return true;case'promoadmin':promoAdminPage(id);return true}return false}
