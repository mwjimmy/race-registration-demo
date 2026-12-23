'use strict';
// Fictional payments recorded by the organizer, and the mail about an order (backend V1.0.36), stored only in this browser.
// Mirrors src/payment.php. One payment per order is in force; an undone one stays as history. No money moves and no mail is sent.
const PY_METHOD={transfer:'轉帳',cash:'現金',other:'其他'};
const PY_HOUR=36e5,PY_REMIND=24*PY_HOUR,PY_KEEP=24*PY_HOUR,PY_CODE_DAYS=180;
const PY_HEADER=['訂單編號','聯絡 Email','跑者','應繳金額','繳費期限','狀態','付款方式','付款日期','實收金額','帳號末五碼','備註'];
const pyOrder=id=>db.orders.find(o=>o.id===id),pyLive=o=>(db.payments||[]).find(p=>p.order===o.id&&!p.undoneAt),pyShort=o=>esc(o.id.slice(0,8));
const pyInfo=eid=>db.payInfo?.[eid]||'',pyHow=eid=>pyInfo(eid)||'主辦單位尚未在系統提供繳費方式，請向主辦單位確認。';
const pyLink=o=>'#order/'+encodeURIComponent(o.id),pyMail=(o,subject)=>{if(o.email)acMail(o.email,'【'+event(o.event).name+'】'+subject,pyLink(o),orgOf(o.event))};
const pyTime=t=>new Date(t).toLocaleString('zh-TW');
function paymentsEnsure(){
 if(!db.payInfo){db.payInfo={};for(let e of db.events)if(orgOf(e.id)===SS_DEMO_ORG)db.payInfo[e.id]='展示銀行（000）展示分行\n戶名：示範主辦單位\n帳號：DEMO-0000（虛構帳號，無法匯款）\n轉帳備註請填訂單編號前 8 碼。'}
 // Sample orders that were already paid get a matching record.
 if(!db.payments){db.payments=[];db.paySeq=0;for(let o of db.orders)if(o.status==='paid'&&event(o.event)&&orgOf(o.event)===SS_DEMO_ORG){let n=++db.paySeq,at=o.created||Date.now();db.payments.push({id:n,order:o.id,event:o.event,method:'transfer',amount:o.total,total:o.total,paidOn:twDate(at),ref:String(n*7919%1e5).padStart(5,'0'),note:'',source:'manual',at:pyTime(at)})}}
}
// Registration mail; an order without a price is complete at once.
function pyRegistered(o){if(!o.total)o.status='paid';pyMail(o,o.total?'報名已收到，請於 '+pyTime(o.expires)+' 前繳費 '+money(o.total):'報名完成')}
// One reminder when at most a day, and at most half of the payment period, is left.
function pyRemind(now=Date.now()){let n=0;for(let o of db.orders)if(o.status==='pending'&&!o.reminded&&event(o.event)&&!mkMeta(o.event).cancelledAt&&o.expires>now&&o.expires-now<=PY_REMIND&&now-(o.created||now)>=o.expires-now){o.reminded=now;pyMail(o,'繳費期限提醒：請於 '+pyTime(o.expires)+' 前繳費 '+money(o.total));n++}if(n)save();return n}
function pyWrite(o){if(!demoCanWrite())throw Error('檢視人員不可修改');if(!o)throw Error('找不到這筆訂單');orgAssert(o.event)}
// Checks one entry. A long number could be a bank account or card, which must not be kept.
function pyInput(d,now=Date.now()){
 let on=String(d.paidOn||'').trim(),ref=String(d.ref||'').trim(),note=String(d.note||'').trim().slice(0,200),amount=/^\d{1,10}$/.test(String(d.amount??'').trim())?Number(d.amount):NaN;
 if(!Object.hasOwn(PY_METHOD,d.method))throw Error('付款方式請填：轉帳、現金或其他');
 if(!/^\d{4}-\d\d-\d\d$/.test(on)||!Number.isFinite(Date.parse(on))||new Date(on).toISOString().slice(0,10)!==on)throw Error('日期格式錯誤，請填 年-月-日，例如 2027-01-31');if(on>twDate(now))throw Error('付款日期不可晚於今天');
 if(ref&&!/^\d{5}$/.test(ref))throw Error('帳號末五碼必須是 5 位數字，請不要填完整帳號');if(/\d{9,}/.test(note.replace(/[\s-]/g,'')))throw Error('請不要填寫完整的銀行帳號或卡號');if(!Number.isFinite(amount))throw Error('實收金額格式錯誤');
 return{method:d.method,paidOn:on,ref,note,amount};
}
function pyProblem(o,p){
 if(o.status==='paid')return '這筆訂單已繳費';if(o.status==='cancelled')return '這筆訂單已取消，請直接退款給付款人';if(o.erased)return '這筆訂單的個人資料已刪除，不能登記';
 if(o.created&&p.paidOn<twDate(o.created))return '付款日期早於報名日期';return p.amount!==o.total&&!p.note?'金額與應繳金額不同時，請在備註說明原因':'';
}
// An expired order gave its places and stock back; they must still be free.
function pyRestorable(o){
 let e=event(o.event),n={};for(let m of o.members)n[m.category]=(n[m.category]||0)+1;for(let [code,k] of Object.entries(n))if(used(o.event,code)+k>(e.categories.find(c=>c.code===code)?.quota||0))return '訂單已逾期，名額已被其他人使用，無法恢復；請提高名額或退款給付款人';
 for(let i of o.items||[])if(stockUsed(o.event,i.sku)+i.qty>((supplyConfig(e).products||[]).find(p=>p.sku===i.sku)?.stock||0))return '訂單已逾期，加購商品庫存不足，無法恢復；請增加庫存或退款給付款人';return '';
}
function pyApply(o,p,source,now=Date.now()){
 if(mkMeta(o.event).cancelledAt)throw Error('賽事已停辦，不能登記或撤銷收款');let x=pyProblem(o,p)||(o.status==='expired'?pyRestorable(o):'');if(x)throw Error(x);
 o.status='paid';db.payments.push({id:++db.paySeq,order:o.id,event:o.event,...p,total:o.total,source,at:pyTime(now)});pyMail(o,'已收到您的繳費 '+money(p.amount));
}
function pyRecord(id,d){let o=pyOrder(id);pyWrite(o);pyApply(o,pyInput(d),'manual');save()}
// The button on the runner's order page stands in for the organizer checking the bank account.
function pySimulate(o){pyApply(o,{method:'transfer',paidOn:twDate(Date.now()),ref:'',note:'展示：模擬繳費',amount:o.total},'manual');save()}
function pyUndoBlock(o){
 if(db.refunds.some(r=>['pending','approved','refunded'].includes(r.status)&&(r.order===o.id||pyOrder(r.order)?.splitFrom===o.id)))return '這筆訂單有退費紀錄，不能撤銷收款';
 if(o.members.some(m=>dcHasResult(o,m)))return '已有成績，不能撤銷收款';if(o.members.some((m,i)=>checkinOf(o,i)))return '已有跑者報到，不能撤銷收款';
 return o.members.some(m=>m.bib)?'已分配號碼布，不能撤銷收款；要取消報名請用「取消與退費」':'';
}
function pyUndo(orderId,reason,now=Date.now()){
 let o=pyOrder(orderId);pyWrite(o);reason=String(reason||'').trim().slice(0,200);if(!reason)throw Error('請填寫撤銷原因');if(/\d{9,}/.test(reason.replace(/[\s-]/g,'')))throw Error('請不要填寫完整的銀行帳號或卡號');if(mkMeta(o.event).cancelledAt)throw Error('賽事已停辦，不能登記或撤銷收款');
 let p=pyLive(o);if(!p||o.status!=='paid')throw Error('這筆收款已撤銷，請重新整理');let b=pyUndoBlock(o);if(b)throw Error(b);
 Object.assign(p,{undoneAt:pyTime(now),undoReason:reason});o.status='pending';o.expires=Math.max(o.expires||0,now+PY_KEEP);o.reminded=now;pyMail(o,'繳費狀態更正：目前為待繳費（'+reason+'）');save();
}
function pyInfoSave(eid,text){if(!demoCanWrite())throw Error('檢視人員不可修改');orgAssert(eid);db.payInfo[eid]=String(text||'').trim().slice(0,1000);save()}
// Always answers the same way, whether or not the address has orders.
function pyResend(email,now=Date.now()){
 email=String(email||'').trim().toLowerCase();let since=twDate(now-PY_CODE_DAYS*864e5);
 for(let o of db.orders)if(email&&(o.email||'').toLowerCase()===email&&!o.splitFrom&&['pending','paid','cancelled'].includes(o.status)&&event(o.event)?.date>=since)pyMail(o,'您的報名訂單查詢連結');save();
}
// Excel: each filled row as {row, order, amount, ..., problem}; rows with a problem are shown and skipped.
const pyOpenOrders=eid=>db.orders.filter(o=>o.event===eid&&['pending','expired'].includes(o.status)&&!o.erased);
function pyRows(eid,rows,now=Date.now()){
 let seen=new Set(),byLabel=Object.fromEntries(Object.entries(PY_METHOD).map(([k,v])=>[v,k]));byLabel['匯款']=byLabel['']='transfer';
 return rows.filter(r=>r.values.slice(6).some(Boolean)).map(({n,values:v})=>{
  let o=db.orders.find(x=>x.id===v[0]&&x.event===eid),raw=v[7],on=/^\d{5}$/.test(raw)?new Date(Date.UTC(1899,11,30)+raw*864e5).toISOString().slice(0,10):raw.replace(/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})$/,(_,y,m,d)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'));
  let r={row:n,order:o?.id||'',names:o?o.members.map(m=>m.name).join('、'):'',total:o?.total,expired:o?.status==='expired',problem:''};
  try{if(!o)throw Error('找不到這筆訂單');if(seen.has(o.id))throw Error('同一筆訂單在檔案中重複');seen.add(o.id);r.pay=pyInput({method:byLabel[v[6]],paidOn:on,amount:v[8].replace(/[,\s]|NT\$|\$/g,''),ref:v[9],note:v[10]},now);r.problem=pyProblem(o,r.pay)}catch(e){r.problem=e.message}return r});
}
// All or nothing: a late order whose place is gone stops the whole file and names its row.
function pyImport(eid,rows){
 if(!demoCanWrite())throw Error('檢視人員不可修改');orgAssert(eid);let good=rows.filter(r=>!r.problem);if(!good.length)throw Error('沒有可以登記的資料');let before=JSON.stringify([db.orders,db.payments,db.paySeq,db.account.mail]);
 for(let r of good)try{pyApply(pyOrder(r.order),r.pay,'excel')}catch(e){[db.orders,db.payments,db.paySeq,db.account.mail]=JSON.parse(before);throw Error('Excel 第 '+r.row+' 列：'+e.message)}
 save();return good.length;
}
async function pyWorkbook(eid){let wb=book('payment');excelSheet(wb,'Payments',PY_HEADER,pyOpenOrders(eid).map(o=>[o.id,o.email,o.members.map(m=>m.name).join('、'),o.total,pyTime(o.expires),orderStatus(o.status),'','','','','']),{付款方式:Object.values(PY_METHOD)});await saveBook(wb,'Payments_'+eid+'.xlsx')}

// Pages
const pyText=p=>PY_METHOD[p.method]+' '+money(p.amount)+(p.amount===p.total?'':'（應繳 '+money(p.total)+'）')+' · '+p.paidOn+(p.ref?' · 末五碼 '+p.ref:'')+(p.note?' · '+p.note:'');
// The part of the runner's order page about paying.
function pyOrderBlock(o){let p=pyLive(o);return o.status==='pending'?'<h3>繳費方式</h3><p style="white-space:pre-wrap">'+esc(pyHow(o.event))+'</p><p>繳費期限 '+esc(pyTime(o.expires))+'</p><p class="muted">付款後由主辦單位對帳，完成後會寄信通知。</p>':o.status==='paid'&&p?'<p>付款日期 '+esc(p.paidOn)+'</p>':''}
let pyStage=null;
function pyRecordPage(id){
 let o=pyOrder(id);if(!o||!demoCanWrite()||!orgMine(o.event))return admin();let p=pyLive(o),old=db.payments.filter(x=>x.order===o.id&&x.undoneAt),b=p?pyUndoBlock(o):'';
 dcRender('<p><a href="#orderadmin">← 訂單管理</a>　<a href="#payadmin/'+encodeURIComponent(o.event)+'">收款登記</a></p><h1>登記收款（展示）</h1><p id="flash" class="tag"></p><div class="card"><span class="tag">'+esc(orderStatus(o.status))+'</span><h2>'+esc(event(o.event).name)+'</h2><p>訂單 '+pyShort(o)+' · '+esc(o.members.map(m=>m.name).join('、'))+'</p><p class="metric">'+money(o.total)+'</p></div>'
  +(['pending','expired'].includes(o.status)?'<form class="card" data-dcf="record">'+(o.status==='expired'?'<p>這筆訂單已逾期。登記後會重新保留名額與加購商品；名額或庫存不足時無法登記。</p>':'')+'<div class="grid"><label>付款方式<select name="method">'+Object.entries(PY_METHOD).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>付款日期<input name="paidOn" type="date" value="'+twDate(Date.now())+'" required></label><label>實收金額（元）<input name="amount" type="number" min="0" value="'+Number(o.total)+'" required></label><label>帳號末五碼（選填）<input name="ref" inputmode="numeric" maxlength="5" autocomplete="off"></label></div><label>備註（金額與應繳不同時必填）<input name="note" maxlength="200"></label><p class="muted">登記後訂單改為已繳費，並產生通知信。請不要填寫完整帳號。</p><button>登記收款</button></form>'
  :p?'<div class="card"><h2>收款紀錄</h2><p>'+esc(pyText(p))+'</p><p class="muted">'+esc(p.at)+' 登記'+(p.source==='excel'?'（Excel）':'')+'</p>'+(b?'<p class="muted">'+esc(b)+'</p>':'<form data-dcf="undo"><label>撤銷原因（會寄給跑者）<input name="reason" maxlength="200" required></label><button class="secondary">撤銷收款登記</button></form>')+'</div>':'<div class="card"><p>這筆訂單沒有收款紀錄。</p></div>')
  +(old.length?'<div class="card"><h2>已撤銷的收款</h2>'+old.map(x=>'<p>'+esc(pyText(x))+' · 撤銷於 '+esc(x.undoneAt)+' · '+esc(x.undoReason)+'</p>').join('')+'</div>':''),
  {record:d=>{pyRecord(o.id,d);dcFlash='已登記收款，並產生通知信'},undo:d=>{pyUndo(o.id,d.reason);dcFlash='已撤銷，訂單回到待繳費'}});
}
function pyAdminPage(eid){
 let e=event(eid);if(!e||!demoCanWrite())return admin();let all=db.payments.filter(p=>p.event===eid),live=all.filter(p=>!p.undoneAt).reverse(),old=all.filter(p=>p.undoneAt).reverse(),wait=db.orders.filter(o=>o.event===eid&&o.status==='pending'),sum=(l,k)=>l.reduce((s,x)=>s+x[k],0),open=pyOpenOrders(eid),st=pyStage?.event===eid?pyStage.rows:null,good=st?.filter(r=>!r.problem)||[],link=(id,t)=>'<a href="#payrecord/'+encodeURIComponent(id)+'">'+t+'</a>';
 dcRender('<a href="#admin">← 返回後台</a><h1>收款登記（展示）</h1><p>'+esc(e.name)+'</p><p class="muted">系統不經手金流：請依銀行或現金紀錄登記。</p><p id="flash" class="tag"></p><div class="grid"><div class="card"><small>待繳費（'+wait.length+' 筆）</small><div class="metric">'+money(sum(wait,'total'))+'</div></div><div class="card"><small>已登記收款（'+live.length+' 筆）</small><div class="metric">'+money(sum(live,'amount'))+'</div></div></div>'
  +'<div class="card"><h2>待繳費與逾期訂單</h2>'+(open.length?table(['訂單','跑者','應繳','繳費期限','狀態','操作'],open.map(o=>[pyShort(o),esc(o.members.map(m=>m.name).join('、')),money(o.total),esc(pyTime(o.expires)),esc(orderStatus(o.status)),link(o.id,'登記收款')])):'<p>沒有待繳費的訂單。</p>')+'</div>'
  +'<form class="card" data-dcf="info"><h2>繳費方式</h2><label>給跑者的繳費說明<textarea name="info" maxlength="1000">'+esc(pyInfo(eid))+'</textarea></label><p class="muted">會寫在確認信、提醒信和跑者的訂單頁，不會顯示在公開的賽事頁。展示版請勿填寫真實帳號。</p><button>儲存</button></form>'
  +'<div class="card"><h2>Excel 對帳</h2><ol><li>下載待繳費與逾期的訂單。</li><li>填寫付款日期、實收金額等欄位；沒收到款項的列留空。</li><li>上傳並預覽，確認後登記。</li></ol><button type="button" class="secondary" id="pyExport">下載對帳表</button><label>上傳對帳表<input type="file" id="pyFile" accept=".xlsx"></label>'
  +(st?'<p>可登記 <strong>'+good.length+'</strong> 筆，共 '+money(good.reduce((s,r)=>s+r.pay.amount,0))+(st.length>good.length?'；另有 <strong>'+(st.length-good.length)+'</strong> 筆有問題，不會登記':'')+'。</p>'+table(['列','訂單','跑者','應繳','實收','結果'],st.map(r=>[r.row,esc(r.order.slice(0,8)||'—'),esc(r.names||'—'),r.total===undefined?'—':money(r.total),r.pay?money(r.pay.amount):'—',r.problem?'略過：'+esc(r.problem):r.expired?'可登記（逾期，將恢復名額）':'可登記']))+(good.length?'<p><button data-dc="commit">登記 '+good.length+' 筆收款</button></p>':''):'')+'</div>'
  +'<div class="card"><h2>收款紀錄</h2>'+(live.length?table(['訂單','收款','登記時間','操作'],live.map(p=>[esc(p.order.slice(0,8)),esc(pyText(p)),esc(p.at)+(p.source==='excel'?'（Excel）':''),link(p.order,'查看／撤銷')])):'<p>還沒有收款紀錄。</p>')+(old.length?'<details><summary>已撤銷（'+old.length+'）</summary>'+table(['訂單','收款','撤銷時間','原因'],old.map(p=>[esc(p.order.slice(0,8)),esc(pyText(p)),esc(p.undoneAt),esc(p.undoReason)]))+'</details>':'')+'</div>'+acMailbox(),
  {info:d=>{pyInfoSave(eid,d.info);dcFlash='已儲存繳費方式'},commit:()=>{let n=pyImport(eid,pyRows(eid,pyStage.raw));pyStage=null;dcFlash='已登記 '+n+' 筆收款'}});
 document.querySelector('#pyExport').onclick=()=>pyWorkbook(eid).catch(x=>msg(x.message));
 document.querySelector('#pyFile').onchange=async ev=>{try{let raw=readSheet(await loadBook(ev.target.files[0],'payment'),'Payments',PY_HEADER),rows=pyRows(eid,raw);if(!rows.length)throw Error('檔案中沒有填寫收款資料');pyStage={event:eid,raw,rows};render()}catch(x){msg(x.message)}};
}
let pySent=false;
function pyCodePage(){
 let sent=pySent;pySent=false;
 dcRender('<a href="#lookup">← 訂單查詢</a><h1>補寄訂單查詢連結（展示）</h1><form class="card" data-dcf="send"><p>輸入報名時填寫的聯絡 Email，查詢連結會寄到該信箱。</p><label>聯絡 Email<input name="email" type="email" required></label><button>寄送</button>'+(sent?'<p role="status">如果此 Email 有報名訂單，查詢連結已寄出。</p>':'')+'</form><p class="muted">展示版不會寄信：信件在主辦方「收款登記」與「個資保存」頁的模擬收件匣。</p>',{send:d=>{pyResend(d.email);pySent=true}});
}
function paymentRoute(p,id){if(p!=='payadmin')pyStage=null;if(p==='payadmin'){pyAdminPage(id);return true}if(p==='payrecord'){pyRecordPage(id);return true}if(p==='ordercode'){pyCodePage();return true}return false}
