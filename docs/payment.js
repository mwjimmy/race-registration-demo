'use strict';
// Fictional payments recorded by the organizer, and the mail about an order (backend V1.0.36), stored only in this browser.
// Mirrors src/payment.php. One payment per order is in force; an undone one stays as history. No money moves and no mail is sent.
const PY_METHOD={transfer:'轉帳',cash:'現金',other:'其他'};
const PY_HOUR=36e5,PY_REMIND=24*PY_HOUR,PY_KEEP=24*PY_HOUR,PY_CODE_DAYS=180;
const PY_HEADER=['訂單編號','聯絡 Email','跑者','應繳金額','繳費期限','狀態','付款方式','付款日期','實收金額','帳號末五碼','備註'];
const pyOrder=id=>db.orders.find(o=>o.id===id),pyLive=o=>(db.payments||[]).find(p=>p.order===o.id&&!p.undoneAt),pyShort=o=>esc(o.id.slice(0,8));
const pyInfo=eid=>db.payInfo?.[eid]||'',pyHow=eid=>pyInfo(eid)||'主辦單位尚未在系統提供繳費方式，請向主辦單位確認。';
const pyLink=o=>'#order/'+encodeURIComponent(o.id),pyMail=(o,subject)=>{if(o.email)acMail(o.email,'【'+event(o.event).name+'】'+subject,pyLink(o),orgOf(o.event))};
// An order entered by the organizer may have been paid before it was typed in.
const pyDeskOrder=o=>(o.source||'online')!=='online';
const pyTime=t=>new Date(t).toLocaleString('zh-TW');
function paymentsEnsure(){
 db.payReports??=[];db.payReportMail??={};
 if(!db.payInfo){db.payInfo={};for(let e of db.events)if(orgOf(e.id)===SS_DEMO_ORG)db.payInfo[e.id]='展示銀行（000）展示分行\n戶名：示範主辦單位\n帳號：DEMO-0000（虛構帳號，無法匯款）\n轉帳備註請填訂單編號前 8 碼。'}
 // Sample orders that were already paid get a matching record.
 if(!db.payments){db.payments=[];db.paySeq=0;for(let o of db.orders)if(o.status==='paid'&&event(o.event)&&orgOf(o.event)===SS_DEMO_ORG){let n=++db.paySeq,at=o.created||Date.now();db.payments.push({id:n,order:o.id,event:o.event,method:'transfer',amount:o.total,total:o.total,paidOn:twDate(at),ref:String(n*7919%1e5).padStart(5,'0'),note:'',source:'manual',at:pyTime(at)})}}
}
// Registration mail; an order without a price is complete at once.
function pyRegistered(o){if(!o.total)o.status='paid';pyMail(o,o.total?'報名已收到，請於 '+pyTime(o.expires)+' 前繳費 '+money(o.total):'報名完成')}
// One reminder when at most a day, and at most half of the payment period, is left.
function pyRemind(now=Date.now()){let n=0;for(let o of db.orders)if(o.status==='pending'&&!o.reminded&&!pyWaiting(o)&&event(o.event)&&!mkMeta(o.event).cancelledAt&&o.expires>now&&o.expires-now<=PY_REMIND&&now-(o.created||now)>=o.expires-now){o.reminded=now;pyMail(o,'繳費期限提醒：請於 '+pyTime(o.expires)+' 前繳費 '+money(o.total));n++}if(n)save();return n}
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
 if(!pyDeskOrder(o)&&o.created&&p.paidOn<twDate(o.created))return '付款日期早於報名日期';return p.amount!==o.total&&!p.note?'金額與應繳金額不同時，請在備註說明原因':'';
}
// An expired order gave its places and stock back; they must still be free.
function pyRestorable(o){
 let e=event(o.event),n={};for(let m of o.members)n[m.category]=(n[m.category]||0)+1;for(let [code,k] of Object.entries(n))if(used(o.event,code)+k>(e.categories.find(c=>c.code===code)?.quota||0))return '訂單已逾期，名額已被其他人使用，無法恢復；請提高名額或退款給付款人';
 for(let i of o.items||[])if(stockUsed(o.event,i.sku)+i.qty>((supplyConfig(e).products||[]).find(p=>p.sku===i.sku)?.stock||0))return '訂單已逾期，加購商品庫存不足，無法恢復；請增加庫存或退款給付款人';return '';
}
function pyApply(o,p,source,now=Date.now()){
 if(mkMeta(o.event).cancelledAt)throw Error('賽事已停辦，不能登記或撤銷收款');let x=pyProblem(o,p)||(o.status==='expired'?pyRestorable(o):'');if(x)throw Error(x);
 o.status='paid';db.payments.push({id:++db.paySeq,order:o.id,event:o.event,...p,total:o.total,source,at:pyTime(now)});let r=pyWaiting(o);if(r)r.status='recorded';pyMail(o,'已收到您的繳費 '+money(p.amount));
}
function pyRecord(id,d){let o=pyOrder(id);pyWrite(o);pyApply(o,pyInput(d),'manual');save()}
// The button on the runner's order page stands in for the organizer checking the bank account.
function pySimulate(o){pyApply(o,{method:'transfer',paidOn:twDate(Date.now()),ref:'',note:'展示：模擬繳費',amount:o.total},'manual');save()}
function pyUndoBlock(o){
 if(db.refunds.some(r=>['pending','approved','refunded'].includes(r.status)&&(r.order===o.id||pyOrder(r.order)?.splitFrom===o.id)))return '這筆訂單有退費紀錄，不能撤銷收款';
 if(db.changes.some(c=>c.order===o.id&&c.settle==='done'&&c.settled.amount))return '這筆訂單已登記換組差額，請先撤銷差額登記';
 if(o.members.some(m=>dcHasResult(o,m)))return '已有成績，不能撤銷收款';if(o.members.some((m,i)=>checkinOf(o,i)))return '已有跑者報到，不能撤銷收款';
 if(o.parcel)return '物資已寄出，不能撤銷收款；請先撤銷出貨登記';
 return o.members.some(m=>m.bib)?'已分配號碼布，不能撤銷收款；要取消報名請用「取消與退費」':'';
}
function pyUndo(orderId,reason,now=Date.now()){
 let o=pyOrder(orderId);pyWrite(o);reason=String(reason||'').trim().slice(0,200);if(!reason)throw Error('請填寫撤銷原因');if(/\d{9,}/.test(reason.replace(/[\s-]/g,'')))throw Error('請不要填寫完整的銀行帳號或卡號');if(mkMeta(o.event).cancelledAt)throw Error('賽事已停辦，不能登記或撤銷收款');
 let p=pyLive(o);if(!p||o.status!=='paid')throw Error('這筆收款已撤銷，請重新整理');let b=pyUndoBlock(o);if(b)throw Error(b);
 Object.assign(p,{undoneAt:pyTime(now),undoReason:reason});for(let c of db.changes)if(c.order===o.id&&c.settle==='due')pyReprice(o,pyMember(c),c.feeDiff);pyVoid(o);o.status='pending';o.expires=Math.max(o.expires||0,now+PY_KEEP);o.reminded=now;pyMail(o,'繳費狀態更正：目前為待繳費（'+reason+'）');save();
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
 if(!demoCanWrite())throw Error('檢視人員不可修改');orgAssert(eid);let good=rows.filter(r=>!r.problem);if(!good.length)throw Error('沒有可以登記的資料');let before=JSON.stringify([db.orders,db.payments,db.paySeq,db.account.mail,db.payReports]);
 for(let r of good)try{pyApply(pyOrder(r.order),r.pay,'excel')}catch(e){[db.orders,db.payments,db.paySeq,db.account.mail,db.payReports]=JSON.parse(before);throw Error('Excel 第 '+r.row+' 列：'+e.message)}
 save();return good.length;
}
async function pyWorkbook(eid){let wb=book('payment');excelSheet(wb,'Payments',PY_HEADER,pyOpenOrders(eid).map(o=>[o.id,o.email,o.members.map(m=>m.name).join('、'),o.total,pyTime(o.expires),orderStatus(o.status),'','','','','']),{付款方式:Object.values(PY_METHOD)});await saveBook(wb,'Payments_'+eid+'.xlsx')}

// Transfers reported by runners, fee differences of category changes, and mail about expired orders (backend V1.0.37, src/settlement.php).
const PY_HOLD=72*PY_HOUR,PY_RETRY=24*PY_HOUR,PY_REPORTS=10;
// A report belongs to the order, or to one fee difference of it (r.change).
const pyReports=(o,cid=0)=>(db.payReports||[]).filter(r=>r.order===o.id&&(r.change||0)===cid),pyWaiting=(o,cid)=>pyReports(o,cid).find(r=>r.status==='pending'),pyLastReport=(o,cid)=>pyReports(o,cid).filter(r=>r.status!=='withdrawn').at(-1);
// A new report replaces the waiting one. Only the first gives extra time, so a slow check does not cost the place.
function pyReport(orderId,d,now=Date.now()){
 let o=pyOrder(orderId),cid=Number(d.change)||0;if(!o)throw Error('找不到這筆訂單');let p=pyInput({...d,method:'transfer',note:''},now);if(!p.ref)throw Error('帳號末五碼必須是 5 位數字，請不要填完整帳號');if(!p.amount)throw Error('匯款金額格式錯誤');
 if(!cid&&o.status==='paid')throw Error('這筆訂單已繳費');if(o.status==='cancelled')throw Error('這筆訂單已取消，請聯絡主辦單位');if(o.erased)throw Error('這筆訂單的個人資料已刪除');if(mkMeta(o.event).cancelledAt)throw Error('賽事已停辦，請聯絡主辦單位');if(!pyDeskOrder(o)&&o.created&&p.paidOn<twDate(o.created))throw Error('付款日期早於報名日期');
 if(cid){let c=db.changes.find(x=>x.id===cid&&x.order===o.id);if(!c)throw Error('找不到這筆差額');if(o.status!=='paid'||c.settle!=='due'||c.feeDiff<=0)throw Error('這筆差額已處理，請重新整理')}
 let mine=pyReports(o,cid),old=pyWaiting(o,cid),held=old?.held||0;if(mine.length>=PY_REPORTS)throw Error('回報次數已達上限，請直接聯絡主辦單位');if(old)old.status='withdrawn';
 if(o.status==='pending'&&!mine.length&&o.expires<now+PY_HOLD){held=o.expires;o.expires=now+PY_HOLD}
 db.payReports.push({id:++db.paySeq,order:o.id,event:o.event,...(cid?{change:cid}:{}),paidOn:p.paidOn,amount:p.amount,ref:p.ref,status:'pending',held,note:'',at:pyTime(now)});
 if(!old&&!(now-(db.payReportMail[o.event]||0)<PY_HOUR)){db.payReportMail[o.event]=now;acMail(ssOrg(orgOf(o.event))?.email||'','【待辦】有跑者回報匯款：'+event(o.event).name,'#payadmin/'+encodeURIComponent(o.event),orgOf(o.event))}save();
}
function pyReportResolve(id,ok,note,now=Date.now()){
 let r=db.payReports.find(x=>x.id===+id);if(!r)throw Error('找不到這筆回報');let o=pyOrder(r.order);pyWrite(o);note=String(note||'').trim().slice(0,200);if(r.status!=='pending')throw Error('這筆回報已處理或已由跑者更新，請重新整理');
 if(ok&&r.change)pySettle(r.change,{method:'transfer',paidOn:r.paidOn,amount:r.amount,ref:r.ref,note});
 else if(ok)pyApply(o,pyInput({method:'transfer',paidOn:r.paidOn,amount:r.amount,ref:r.ref,note},now),'report',now);
 else{if(!note)throw Error('請填寫退回說明');Object.assign(r,{status:'rejected',note});if(o.status==='pending')o.expires=Math.max(r.held||o.expires,now+PY_RETRY);pyMail(o,(r.change?'換組差額':'')+'匯款回報未核對成功：'+note)}save();
}
// Differences. m.fee and the order total hold what was really charged; a settled difference is added there.
const pyMember=c=>pyOrder(c.order)?.members[c.member],pyDiffs=eid=>db.changes.filter(c=>c.event===eid&&['due','done'].includes(c.settle)&&pyOrder(c.order)?.status==='paid').reverse();
const pyWant=c=>(c.feeDiff>0?'應補收 ':'應退還 ')+money(Math.abs(c.feeDiff)),pyDone=c=>!c.settled.amount?(c.feeDiff>0?'免收':'不退還'):(c.settled.amount>0?'已補收 ':'已退還 ')+money(Math.abs(c.settled.amount));
function pyReprice(o,m,diff){m.fee=(m.fee??0)+diff;o.subtotal=(o.subtotal??0)+diff;o.total=Math.max(0,o.total+diff)}
const pyVoid=(o,i)=>{for(let c of db.changes||[])if(c.order===o.id&&(i===undefined||c.member===i)&&c.settle==='due')c.settle='void'};
// Called when a category change is approved: an unpaid order is re-priced, a paid one gets an open difference.
function pyCategoryApproved(c,o,m){let diff=c.detail.fee-(m.fee??0);if(o.status==='pending')return pyReprice(o,m,diff);pyVoid(o,c.member);c.feeDiff=diff;if(diff){c.settle='due';pyMail(o,'換組已核准：'+(diff>0?'需補繳差額 ':'主辦單位將退還差額 ')+money(Math.abs(diff)))}}
function pyDiffOpen(id){let c=db.changes.find(x=>x.id===+id),o=c&&pyOrder(c.order);pyWrite(o);if(o.status!=='paid')throw Error('訂單目前不是已繳費，不能處理差額');if(rfPending(o))throw Error('訂單有待審核的退費申請，請先處理退費');return[c,o]}
function pySettle(id,d){
 let [c,o]=pyDiffOpen(id),p=pyInput(d),max=Math.abs(c.feeDiff);if(c.settle!=='due')throw Error('這筆差額已處理，請重新整理');if(p.amount>max)throw Error('金額不可超過差額');if(p.amount!==max&&!p.note)throw Error('金額與差額不同時，請填寫說明');
 let signed=c.feeDiff<0?-p.amount:p.amount;if(o.total+signed<0)throw Error('退還金額超過訂單已收金額');Object.assign(c,{settle:'done',settled:{...p,amount:signed}});pyReprice(o,pyMember(c),signed);let w=pyWaiting(o,c.id);if(w)w.status='recorded';pyMail(o,'換組差額'+pyDone(c));save();
}
function pySettleUndo(id,reason){
 let [c,o]=pyDiffOpen(id);reason=String(reason||'').trim().slice(0,200);if(!reason)throw Error('請填寫撤銷原因');if(c.settle!=='done')throw Error('這筆差額已處理，請重新整理');if(db.changes.some(x=>x.id>c.id&&x.order===c.order&&x.member===c.member&&x.kind==='category'&&x.status==='approved'))throw Error('跑者之後又換過組別，不能撤銷這筆差額');if(o.total-c.settled.amount<0)throw Error('退還金額超過訂單已收金額');
 pyReprice(o,pyMember(c),-c.settled.amount);c.settle='due';delete c.settled;pyMail(o,'換組差額紀錄更正：'+pyWant(c)+'（'+reason+'）');save();
}
function pyExpired(o){if(event(o.event)&&!mkMeta(o.event).cancelledAt&&Date.now()-o.expires<7*864e5)pyMail(o,'報名逾期未繳費，名額已釋出'+(pyWaiting(o)?'（您回報的匯款仍待核對）':''))}
const pyMethods='<label>方式<select name="method">'+Object.entries(PY_METHOD).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>',pyDigits=(label,need)=>'<label>'+label+'<input name="ref" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" autocomplete="off"'+(need?' required':'')+'></label>';
function pyReportCards(list){return list.map(r=>{let o=pyOrder(r.order),c=r.change&&db.changes.find(x=>x.id===r.change),dead=o.status==='cancelled',gone=dead||(c&&(c.settle!=='due'||r.amount>c.feeDiff));return '<form class="payitem" data-dcf="report" data-id="'+r.id+'"><p><strong>訂單 '+pyShort(o)+'</strong> · '+esc(o.members.map(m=>m.name).join('、'))+(c?' · 換組差額（'+esc(c.detail.from)+' → '+esc(c.detail.to)+'）':'')+'</p><p>'+esc(r.paidOn)+' 匯款 '+money(r.amount)+' · 末五碼 '+esc(r.ref||'—')+'</p><p class="muted">'+esc(r.at)+' 回報'+(o.status==='pending'?' · 名額保留至 '+esc(pyTime(o.expires)):'')+'</p>'+(dead?'<p>訂單已取消：若確實收到款項，請直接退款給付款人，再用「退回」結案。</p>':c?(c.settle!=='due'?'<p>這筆差額已取消或由後續異動取代：若確實收到款項，請另行退還，再用「退回」結案。</p>':r.amount===c.feeDiff?'':'<p>回報金額與差額 '+money(c.feeDiff)+' 不同'+(r.amount>c.feeDiff?'：請在換組差額登記應收的金額並另行退還溢收，或退回請跑者更正。':'，登記時必須填寫說明。')+'</p>'):(o.status==='expired'?'<p>訂單已逾期：登記時會重新保留名額，名額不足則無法登記。</p>':'')+(r.amount===o.total?'':'<p>回報金額與應繳 '+money(o.total)+' 不同，登記時必須填寫說明。</p>'))+'<label>說明（退回時必填，會寄給跑者）<input name="note" maxlength="200"></label>'+(gone?'':'<button name="ok" value="1">核對無誤，'+(c?'登記補收':'登記收款')+'</button> ')+'<button name="ok" value="0" class="secondary">退回</button></form>'}).join('')}
function pyDiffCards(list){return list.map(c=>{let head='<p><strong>訂單 '+esc(c.order.slice(0,8))+'</strong> · '+esc(pyMember(c)?.name)+'（'+esc(c.detail.from)+' → '+esc(c.detail.to)+'） · <strong>'+pyWant(c)+(c.settle==='done'?' · '+pyDone(c):'')+'</strong></p>',up=c.feeDiff>0;
 return c.settle==='due'?'<form class="payitem" data-dcf="settle" data-id="'+c.id+'">'+head+'<div class="grid">'+pyMethods+'<label>日期<input name="paidOn" type="date" value="'+twDate(Date.now())+'" required></label><label>'+(up?'實收金額（免收填 0）':'實退金額（不退填 0）')+'<input name="amount" type="number" min="0" value="'+Math.abs(c.feeDiff)+'" required></label>'+pyDigits('帳號末五碼（選填）')+'</div><label>說明（金額與差額不同時必填）<input name="note" maxlength="200"></label><button>'+(up?'登記補收':'登記退還')+'</button></form>'
  :'<form class="payitem" data-dcf="unsettle" data-id="'+c.id+'">'+head+'<p class="muted">'+esc(PY_METHOD[c.settled.method]+' · '+c.settled.paidOn+(c.settled.ref?' · 末五碼 '+c.settled.ref:'')+(c.settled.note?' · '+c.settled.note:''))+'</p><label>撤銷原因（會寄給跑者）<input name="reason" maxlength="200" required></label><button class="secondary">撤銷差額登記</button></form>'}).join('')}
const pySettleActs={report:d=>{pyReportResolve(d.id,d.submit==='1',d.note);dcFlash=d.submit==='1'?'已登記'+(db.payReports.find(r=>r.id===+d.id)?.change?'換組差額':'收款')+'，並產生通知信':'已退回，並產生通知信'},settle:d=>{pySettle(d.id,d);dcFlash='已登記差額，並產生通知信'},unsettle:d=>{pySettleUndo(d.id,d.reason);dcFlash='已撤銷差額登記'}};
function pyReportForm(o,c){
 let r=pyLastReport(o,c?.id),wait=r?.status==='pending';
 return (r?'<div class="payitem" role="status"><strong>'+(wait?'已回報匯款，等待主辦單位核對':r.status==='rejected'?'上次回報未核對成功':'上次回報已處理')+'</strong><p>'+esc(r.paidOn)+' · '+money(r.amount)+' · 末五碼 '+esc(r.ref||'—')+'</p>'+(r.note?'<p>主辦單位說明：'+esc(r.note)+'</p>':'')+'</div>':'')
  +'<details><summary>'+(wait?'更正回報內容':c?'我已補繳，回報給主辦單位':'我已匯款，回報給主辦單位')+'</summary><form class="reportForm"><input type="hidden" name="change" value="'+(c?.id||0)+'"><div class="grid"><label>匯款日期<input name="paidOn" type="date" value="'+twDate(Date.now())+'" required></label><label>匯款金額（元）<input name="amount" type="number" min="1" value="'+Number(c?c.feeDiff:o.total)+'" required></label>'+pyDigits('匯款帳號末五碼',true)+'</div><p class="muted">請用虛構資料。只需要末五碼，主辦單位核對後會模擬寄信通知。</p><button>送出回報</button><p class="error" role="alert"></p></form></details>';
}
function pyBindOrder(o){for(let f of document.querySelectorAll('.reportForm'))f.onsubmit=ev=>{ev.preventDefault();try{pyReport(o.id,Object.fromEntries(new FormData(f)));render()}catch(x){f.querySelector('.error').textContent=x.message}}}

// Pages
const pyText=p=>PY_METHOD[p.method]+' '+money(p.amount)+(p.amount===p.total?'':'（應繳 '+money(p.total)+'）')+' · '+p.paidOn+(p.ref?' · 末五碼 '+p.ref:'')+(p.note?' · '+p.note:'');
// The part of the runner's order page about paying.
function pyOrderBlock(o){
 let p=pyLive(o),due=(db.changes||[]).filter(c=>c.order===o.id&&c.settle==='due'&&o.status==='paid');
 if(due.length)return (due.some(c=>c.feeDiff>0)?'<h3>繳費方式</h3><p style="white-space:pre-wrap">'+esc(pyHow(o.event))+'</p>':'')+'<h3>換組差額</h3><ul>'+due.map(c=>'<li>'+esc(maskName(pyMember(c).name))+'（'+esc(c.detail.from)+' → '+esc(c.detail.to)+'）：'+(c.feeDiff>0?'需補繳 ':'主辦單位將退還 ')+money(Math.abs(c.feeDiff))+(c.feeDiff>0?pyReportForm(o,c):'')+'</li>').join('')+'</ul>';
 if(o.status==='expired')return '<p>名額已經釋出，請不要再匯款。若您已經付款，請在下方回報；還有名額時，主辦單位可以恢復報名。</p>'+pyReportForm(o);
 return o.status==='pending'?'<h3>繳費方式</h3><p style="white-space:pre-wrap">'+esc(pyHow(o.event))+'</p><p>繳費期限 '+esc(pyTime(o.expires))+'</p>'+pyReportForm(o):o.status==='paid'&&p?'<p>付款日期 '+esc(p.paidOn)+'</p>':''}
let pyStage=null;
function pyRecordPage(id){
 let o=pyOrder(id);if(!o||!demoCanWrite()||!orgMine(o.event))return admin();let p=pyLive(o),old=db.payments.filter(x=>x.order===o.id&&x.undoneAt),b=p?pyUndoBlock(o):'',wait=db.payReports.filter(r=>r.order===o.id&&r.status==='pending'),diffs=pyDiffs(o.event).filter(c=>c.order===o.id);
 dcRender('<p><a href="#orderadmin">← 訂單管理</a>　<a href="#payadmin/'+encodeURIComponent(o.event)+'">收款登記</a></p><h1>登記收款（展示）</h1><p id="flash" class="tag"></p><div class="card"><span class="tag">'+esc(orderStatus(o.status))+'</span><h2>'+esc(event(o.event).name)+'</h2><p>訂單 '+pyShort(o)+' · '+esc(o.members.map(m=>m.name).join('、'))+'</p>'+(pyDeskOrder(o)?'<p>'+esc(RP_SOURCE[o.source])+(o.sourceNote?'（'+esc(o.sourceNote)+'）':'')+'</p>':'')+'<p class="metric">'+money(o.total)+'</p></div>'
  +(wait.length?'<div class="card"><h2>匯款回報</h2>'+pyReportCards(wait)+'</div>':'')+(diffs.length?'<div class="card"><h2>換組差額</h2>'+pyDiffCards(diffs)+'</div>':'')
  +(['pending','expired'].includes(o.status)?'<form class="card" data-dcf="record">'+(o.status==='expired'?'<p>這筆訂單已逾期。登記後會重新保留名額與加購商品；名額或庫存不足時無法登記。</p>':'')+'<div class="grid"><label>付款方式<select name="method">'+Object.entries(PY_METHOD).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>付款日期<input name="paidOn" type="date" value="'+twDate(Date.now())+'" required></label><label>實收金額（元）<input name="amount" type="number" min="0" value="'+Number(o.total)+'" required></label><label>帳號末五碼（選填）<input name="ref" inputmode="numeric" maxlength="5" autocomplete="off"></label></div><label>備註（金額與應繳不同時必填）<input name="note" maxlength="200"></label><p class="muted">登記後訂單改為已繳費，並產生通知信。請不要填寫完整帳號。</p><button>登記收款</button></form>'
  :p?'<div class="card"><h2>收款紀錄</h2><p>'+esc(pyText(p))+'</p><p class="muted">'+esc(p.at)+' 登記'+(p.source==='excel'?'（Excel）':'')+'</p>'+(b?'<p class="muted">'+esc(b)+'</p>':'<form data-dcf="undo"><label>撤銷原因（會寄給跑者）<input name="reason" maxlength="200" required></label><button class="secondary">撤銷收款登記</button></form>')+'</div>':'<div class="card"><p>這筆訂單沒有收款紀錄。</p></div>')
  +(old.length?'<div class="card"><h2>已撤銷的收款</h2>'+old.map(x=>'<p>'+esc(pyText(x))+' · 撤銷於 '+esc(x.undoneAt)+' · '+esc(x.undoReason)+'</p>').join('')+'</div>':''),
  {...pySettleActs,record:d=>{pyRecord(o.id,d);dcFlash='已登記收款，並產生通知信'},undo:d=>{pyUndo(o.id,d.reason);dcFlash='已撤銷，訂單回到待繳費'}});
}
function pyAdminPage(eid){
 let e=event(eid);if(!e||!demoCanWrite())return admin();let all=db.payments.filter(p=>p.event===eid),live=all.filter(p=>!p.undoneAt).reverse(),old=all.filter(p=>p.undoneAt).reverse(),wait=db.orders.filter(o=>o.event===eid&&o.status==='pending'),sum=(l,k)=>l.reduce((s,x)=>s+x[k],0),open=pyOpenOrders(eid),reports=db.payReports.filter(r=>r.event===eid&&r.status==='pending'),diffs=pyDiffs(eid),due=diffs.filter(c=>c.settle==='due'),done=diffs.filter(c=>c.settle==='done'),st=pyStage?.event===eid?pyStage.rows:null,good=st?.filter(r=>!r.problem)||[],link=(id,t)=>'<a href="#payrecord/'+encodeURIComponent(id)+'">'+t+'</a>';
 dcRender('<a href="#admin">← 返回後台</a><h1>收款登記（展示）</h1><p>'+esc(e.name)+'</p><p class="muted">系統不經手金流：請依銀行或現金紀錄登記。</p><p id="flash" class="tag"></p><div class="grid"><div class="card"><small>待繳費（'+wait.length+' 筆）</small><div class="metric">'+money(sum(wait,'total'))+'</div></div><div class="card"><small>已登記收款（'+live.length+' 筆）</small><div class="metric">'+money(sum(live,'amount'))+'</div>'+(done.length?'<p>換組差額另計 '+dcMoney(done.reduce((n,c)=>n+c.settled.amount,0))+'</p>':'')+'</div></div>'
  +(reports.length?'<div class="card"><h2>待核對的匯款回報（'+reports.length+'）</h2><p class="muted">請先對照銀行明細，確認款項入帳後再登記。</p>'+pyReportCards(reports)+'</div>':'')
  +(diffs.length?'<div class="card"><h2>換組差額</h2><p class="muted">已繳費的跑者換到不同價格的組別時產生。登記後會併入訂單金額與收入報表。</p>'+(pyDiffCards(due)||'<p>沒有待處理的差額。</p>')+(done.length?'<details><summary>已處理（'+done.length+'）</summary>'+pyDiffCards(done)+'</details>':'')+'</div>':'')
  +'<div class="card"><h2>待繳費與逾期訂單</h2>'+(open.length?table(['訂單','跑者','應繳','繳費期限','狀態','操作'],open.map(o=>[pyShort(o),esc(o.members.map(m=>m.name).join('、')),money(o.total),esc(pyTime(o.expires)),esc(orderStatus(o.status)),link(o.id,'登記收款')])):'<p>沒有待繳費的訂單。</p>')+'</div>'
  +'<form class="card" data-dcf="info"><h2>繳費方式</h2><label>給跑者的繳費說明<textarea name="info" maxlength="1000">'+esc(pyInfo(eid))+'</textarea></label><p class="muted">會寫在確認信、提醒信和跑者的訂單頁，不會顯示在公開的賽事頁。展示版請勿填寫真實帳號。</p><button>儲存</button></form>'
  +'<div class="card"><h2>Excel 對帳</h2><ol><li>下載待繳費與逾期的訂單。</li><li>填寫付款日期、實收金額等欄位；沒收到款項的列留空。</li><li>上傳並預覽，確認後登記。</li></ol><button type="button" class="secondary" id="pyExport">下載對帳表</button><label>上傳對帳表<input type="file" id="pyFile" accept=".xlsx"></label>'
  +(st?'<p>可登記 <strong>'+good.length+'</strong> 筆，共 '+money(good.reduce((s,r)=>s+r.pay.amount,0))+(st.length>good.length?'；另有 <strong>'+(st.length-good.length)+'</strong> 筆有問題，不會登記':'')+'。</p>'+table(['列','訂單','跑者','應繳','實收','結果'],st.map(r=>[r.row,esc(r.order.slice(0,8)||'—'),esc(r.names||'—'),r.total===undefined?'—':money(r.total),r.pay?money(r.pay.amount):'—',r.problem?'略過：'+esc(r.problem):r.expired?'可登記（逾期，將恢復名額）':'可登記']))+(good.length?'<p><button data-dc="commit">登記 '+good.length+' 筆收款</button></p>':''):'')+'</div>'
  +'<div class="card"><h2>收款紀錄</h2>'+(live.length?table(['訂單','收款','登記時間','操作'],live.map(p=>[esc(p.order.slice(0,8)),esc(pyText(p)),esc(p.at)+({excel:'（Excel）',report:'（跑者回報）'}[p.source]||''),link(p.order,'查看／撤銷')])):'<p>還沒有收款紀錄。</p>')+(old.length?'<details><summary>已撤銷（'+old.length+'）</summary>'+table(['訂單','收款','撤銷時間','原因'],old.map(p=>[esc(p.order.slice(0,8)),esc(pyText(p)),esc(p.undoneAt),esc(p.undoReason)]))+'</details>':'')+'</div>'+acMailbox(),
  {...pySettleActs,info:d=>{pyInfoSave(eid,d.info);dcFlash='已儲存繳費方式'},commit:()=>{let n=pyImport(eid,pyRows(eid,pyStage.raw));pyStage=null;dcFlash='已登記 '+n+' 筆收款'}});
 document.querySelector('#pyExport').onclick=()=>pyWorkbook(eid).catch(x=>msg(x.message));
 document.querySelector('#pyFile').onchange=async ev=>{try{let raw=readSheet(await loadBook(ev.target.files[0],'payment'),'Payments',PY_HEADER),rows=pyRows(eid,raw);if(!rows.length)throw Error('檔案中沒有填寫收款資料');pyStage={event:eid,raw,rows};render()}catch(x){msg(x.message)}};
}
let pySent=false;
function pyCodePage(){
 let sent=pySent;pySent=false;
 dcRender('<a href="#lookup">← 訂單查詢</a><h1>補寄訂單查詢連結（展示）</h1><form class="card" data-dcf="send"><p>輸入報名時填寫的聯絡 Email，查詢連結會寄到該信箱。</p><label>聯絡 Email<input name="email" type="email" required></label><button>寄送</button>'+(sent?'<p role="status">如果此 Email 有報名訂單，查詢連結已寄出。</p>':'')+'</form><p class="muted">展示版不會寄信：信件在主辦方「收款登記」與「個資保存」頁的模擬收件匣。</p>',{send:d=>{pyResend(d.email);pySent=true}});
}
// Registration entered by the organizer (backend V1.0.38, src/desk.php): walk-ins, phone calls and sponsored places.
// Works for a published event until race day, also outside the registration period and below the group minimum.
function pyDeskPlan(eid,d,now=Date.now()){
 if(!demoCanWrite())throw Error('檢視人員不可修改');orgAssert(eid);let e=event(eid);if(!e.published)throw Error('賽事尚未發布，請先發布');if(mkMeta(eid).cancelledAt)throw Error('賽事已停辦，不能新增報名');if(e.date<twDate(now))throw Error('比賽日期已過，不能再新增報名');
 if(d.source==='online'||!Object.hasOwn(RP_SOURCE,d.source))throw Error('請選擇報名來源');let email=String(d.email||'').trim();if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Email 格式錯誤');
 if(!d.members?.length||d.members.length>100)throw Error('請填寫 1 到 100 位跑者');d.members.forEach((m,i)=>{let x=memberError(m,e)||eligibility(m,e)||gdError(m,e);if(x)throw Error('跑者 '+(i+1)+'：'+x)});
 let raised=[];for(let c of e.categories){let over=used(eid,c.code)+d.members.filter(m=>m.category===c.code).length-c.quota;if(over>0&&d.members.some(m=>m.category===c.code)){if(!d.extend)throw Error(c.name+' 名額不足。若要額外開放，請勾選「額滿時增加名額」');raised.push({code:c.code,name:c.name,by:over})}}
 let full=d.waive?{...demoDiscount(e,d.members,'',now),kind:'waived',promo:null,ignored:false}:demoDiscount(e,d.members,d.promo,now);if(d.waive)full.discount=full.subtotal;
 let quote=supplyQuote(e,d.items||{},d.method,d.members.length,full.subtotal-full.discount,d.address||''),pay=d.pay&&quote.total?pyInput({...d.pay,amount:quote.total},now):null;
 return{e,email,raised,pay,disc:full,quote};
}
function pyDeskSave(eid,d,now=Date.now()){
 if(!d.consent)throw Error('請確認已取得跑者同意');let {e,email,raised,pay,disc,quote}=pyDeskPlan(eid,d,now),r=settings(e);for(let x of raised){e.categories.find(c=>c.code===x.code).quota+=x.by;wlLog('event','代客報名時增加名額',eid,x.name+' +'+x.by)}
 let o={id:crypto.randomUUID(),event:eid,email,source:d.source,sourceNote:String(d.note||'').trim().slice(0,200),fields:fieldKeys(e),members:d.members.map(m=>({...gdStamp(m,e,'desk'),fee:price(e,e.categories.find(c=>c.code===m.category),now)})),mode:d.members.length>1?'group':'single',refund:r.refund,...quote,subtotal:disc.subtotal,discount:disc.discount,discountKind:disc.discount?disc.kind:null,promo:disc.promo,status:'pending',created:now,expires:now+r.payHours*PY_HOUR};
 db.orders.push(o);if(pay)pyApply(o,pay,'manual',now);else pyRegistered(o);save();return o;
}
let pyDeskDone=null;
function pyDeskPage(eid){
 let e=event(eid);if(!e||!demoCanWrite()||!orgMine(eid))return admin();let done=pyDeskDone?.event===eid?pyOrder(pyDeskDone.id):null,members=[{name:'',category:e.categories[0]?.code||''}],$=q=>document.querySelector(q);pyDeskDone=null;
 app.innerHTML='<p><a href="#admin">← 返回後台</a>　<a href="#orderadmin">訂單管理</a></p><h1>代客報名（展示）</h1><p>'+esc(e.name)+' · '+esc(e.date)+'</p><p class="muted">替現場、電話或贊助名額的跑者建立報名。報名期間以外也可以使用，到比賽當天為止。請使用虛構資料。</p>'
  +(done?'<div class="card" id="deskDone" role="status"><h2>已建立訂單 '+pyShort(done)+'</h2><p><span class="tag">'+esc(orderStatus(done.status))+'</span> '+esc(done.members.map(m=>m.name).join('、'))+' · '+money(done.total)+'</p>'+(done.status==='paid'?'':'<p>繳費期限 '+esc(pyTime(done.expires))+'，逾期會自動釋出名額。</p>')+(done.email?'<p>已模擬寄信通知 '+esc(done.email)+'。</p>':'<p>跑者沒有留 Email，請把查詢連結交給跑者：<a href="'+pyLink(done)+'">查看訂單</a></p>')+'</div>':'')
  +'<form><div class="card"><h2>來源與聯絡方式</h2><div class="grid"><label>報名來源<select name="source">'+Object.entries(RP_SOURCE).filter(([k])=>k!=='online').map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>來源說明（選填，跑者看不到）<input name="note" maxlength="200"></label><label>聯絡 Email（選填）<input name="email" type="email"></label></div></div><div id="members"></div><p><button type="button" class="secondary" id="add">新增跑者</button></p>'+supplyControls(e)
  +'<div class="card"><h2>費用與名額</h2><label><input type="checkbox" name="waive"> 免報名費（加購與運費照收）</label><label id="deskPromo">優惠碼（選填）<input name="promo" autocomplete="off"></label><label><input type="checkbox" name="extend"> 額滿時增加名額，讓這筆報名加入</label><label>收款<select name="pay"><option value="">尚未收款，請跑者在期限內繳費</option><option value="1">已收到全額，現在登記</option></select></label><div class="grid" id="deskPay" hidden><label>付款方式<select name="payMethod">'+Object.entries(PY_METHOD).map(([k,v])=>'<option value="'+k+'"'+(k==='cash'?' selected':'')+'>'+v+'</option>').join('')+'</select></label><label>付款日期<input name="paidOn" type="date" value="'+twDate(Date.now())+'"></label>'+pyDigits('帳號末五碼（選填）')+'</div></div>'
  +'<div class="card"><label><input type="checkbox" name="consent" required> 已向跑者說明個資用途、競賽規則與退費規則，並取得同意</label><p class="metric" id="total"></p><p id="message" class="error" role="status"></p><button>建立報名</button></div></form>';
 let f=form(),el=f.elements,rows=()=>[...document.querySelectorAll('.member')].map(gdRead);
 let read=()=>({source:el.source.value,note:el.note.value,email:el.email.value,members:rows(),items:Object.fromEntries([...document.querySelectorAll('[data-sku]')].map(n=>[n.dataset.sku,n.value])),method:$('#deliveryMethod').value,address:$('#deliveryAddress').value,waive:el.waive.checked,promo:el.waive.checked?'':el.promo.value,extend:el.extend.checked,consent:el.consent.checked,pay:el.pay.value?{method:el.payMethod.value,paidOn:el.paidOn.value,ref:el.ref.value,note:''}:null});
 // The total shows as soon as everything needed is filled in; until then the reason is shown on submit only.
 let total=()=>{gdSync();$('#deskPay').hidden=!el.pay.value;$('#deskPromo').hidden=el.waive.checked;$('#addressLabel').hidden=$('#deliveryMethod').value!=='delivery';try{let p=pyDeskPlan(eid,read());$('#total').textContent='應收 '+money(p.quote.total)+(p.raised.length?'（將增加名額：'+p.raised.map(x=>x.name+' +'+x.by).join('、')+'）':'')}catch{$('#total').textContent=''}};
 let draw=()=>{$('#members').innerHTML=members.map((m,i)=>'<section class="card member"><h3>跑者 '+(i+1)+'</h3><div class="grid">'+activeFields(e).map(([k,label,type])=>memberInput(m,e,k,label,type)).join('')+'</div>'+gdBlock(m,e,true)+(members.length>1?'<button type="button" class="secondary remove" data-i="'+i+'">移除跑者</button>':'')+'</section>').join('');document.querySelectorAll('.remove').forEach(b=>b.onclick=()=>{members=rows();members.splice(+b.dataset.i,1);draw()});total()};
 $('#add').onclick=()=>{members=rows();if(members.length<100)members.push({name:'',category:e.categories[0].code});draw()};f.oninput=f.onchange=total;f.onsubmit=ev=>{ev.preventDefault();expire();try{pyDeskDone={event:eid,id:pyDeskSave(eid,read()).id};render()}catch(x){msg(x.message)}};draw();
}
function paymentRoute(p,id){if(p!=='payadmin')pyStage=null;if(p==='payadmin'){pyAdminPage(id);return true}if(p==='payrecord'){pyRecordPage(id);return true}if(p==='deskreg'){pyDeskPage(id);return true}if(p==='ordercode'){pyCodePage();return true}if(p==='receipt'){rcPage(id);return true}return false}
// Proof of payment (backend V1.0.41, src/receipt.php): made from the records each time, nothing is kept, no runner names.
function rcData(o){
 if(!o||o.splitFrom)throw Error('請從原團體訂單下載繳費證明');let pay=(db.payments||[]).find(p=>p.order===o.id&&!p.undoneAt);if(!pay)throw Error('訂單尚未繳費');
 let refunds=(db.refunds||[]).filter(r=>['approved','refunded'].includes(r.status)&&(r.order===o.id||pyOrder(r.order)?.splitFrom===o.id)),all=[o,...db.orders.filter(s=>s.splitFrom===o.id&&refunds.some(r=>r.order===s.id))],e=event(o.event),fees={},lines=[];
 for(let m of all.flatMap(x=>x.members)){let k=m.category,f=fees[k]??={label:'報名費　'+(e.categories.find(c=>c.code===k)?.name||k),quantity:0,amount:0};f.quantity++;f.amount+=m.fee??0}
 lines.push(...Object.values(fees).filter(f=>f.amount));for(let i of o.items||[])if(!i.included&&i.amount)lines.push({label:'加購　'+(i.name+' '+(i.variant||'')).trim(),quantity:i.qty,amount:i.amount});
 if(o.shipping)lines.push({label:'宅配運費',quantity:1,amount:o.shipping});let off=all.reduce((n,x)=>n+(x.discount||0),0);if(off)lines.push({label:'折扣',quantity:1,amount:-off});
 let settled=db.changes.filter(c=>c.settle==='done'&&c.settled&&all.some(x=>x.id===c.order)).reduce((n,c)=>n+c.settled.amount,0),due=pay.total+settled,rest=due-lines.reduce((n,l)=>n+l.amount,0);if(rest)lines.push({label:lines.length?'其他調整':'報名費',quantity:1,amount:rest});
 let paidBack=refunds.filter(r=>r.status==='refunded'&&r.amount),received=pay.amount+settled,net=received-paidBack.reduce((n,r)=>n+r.amount,0);if(net<=0)throw Error('款項已全數退還，沒有可證明的金額');
 return{order:o.id.slice(0,8),event:e.name+'（'+e.date+'）',org:ssOrg(orgOf(o.event)),paidOn:pay.paidOn,method:PY_METHOD[pay.method],lines,due,received,refunds:paidBack.map(r=>r.amount),waiting:refunds.filter(r=>r.status==='approved').reduce((n,r)=>n+r.amount,0),net};
}
const rcCan=o=>{try{return !!rcData(o)}catch{return false}};
function rcPayer(d={}){let title=String(d.title||'').trim(),taxId=String(d.taxId||'').trim();if(title.length>100)throw Error('抬頭最多 100 個字');if(taxId&&!mkValidTaxId(taxId))throw Error('統一編號錯誤，請確認 8 位數字');return{title,taxId}}
function rcHtml(r,p){let day=twDate(),cash=n=>(n<0?'−':'')+money(Math.abs(n));
 return '<div class="receipt"><h1>繳費證明</h1><p class="error">展示資料，沒有實際收款</p><dl>'+[['證明編號',r.order+'-'+day.replace(/-/g,'')],['開立日期',day],['抬頭',p.title],['統一編號',p.taxId],['賽事',r.event],['收款單位',(r.org?.name||'')+(r.org?.taxId?'（統一編號 '+r.org.taxId+'）':'')],['付款日期',r.paidOn+'（'+r.method+'）']].filter(x=>x[1]).map(x=>'<dt>'+x[0]+'</dt><dd>'+esc(x[1])+'</dd>').join('')+'</dl>'
  +table(['項目','數量','金額'],[...r.lines.map(l=>[esc(l.label),l.quantity,cash(l.amount)]),['<strong>應繳金額</strong>','',cash(r.due)],...(r.received!==r.due?[['<strong>實收金額</strong>','',cash(r.received)]]:[]),...r.refunds.map(n=>['退款','',cash(-n)]),['<strong>實際支付淨額</strong>','','<strong>'+cash(r.net)+'</strong>']])
  +(r.waiting?'<p>另有已核准、尚未匯出的退款 '+cash(r.waiting)+'。</p>':'')+'<p class="muted">本證明依主辦單位在系統登記的收款紀錄產生，不是統一發票或收據，不能作為扣抵稅額的憑證。抬頭與統一編號由下載者填寫。若需要發票，請洽主辦單位。</p></div>'}
let rcForm={};
function rcPage(id){let o=pyOrder(id);if(!o)return orders();if(rcForm.id!==id)rcForm={id};let r;try{r=rcData(o)}catch(e){app.innerHTML='<a href="#order/'+encodeURIComponent(id)+'">← 返回訂單</a><h1>繳費證明</h1><p>'+esc(e.message)+'</p>';return}
 dcRender('<div class="no-print"><a href="#order/'+encodeURIComponent(id)+'">← 返回訂單</a><form class="card" data-dcf="fill"><h2>抬頭與統一編號</h2><p class="muted">只顯示在這張證明上，不會保存。正式版直接下載 PDF，展示版請用瀏覽器列印並選擇「另存為 PDF」。</p><div class="row"><label>抬頭（選填）<input name="title" maxlength="100" value="'+esc(rcForm.title)+'"></label><label>統一編號（選填）<input name="taxId" inputmode="numeric" maxlength="8" value="'+esc(rcForm.taxId)+'"></label></div><button class="secondary">套用</button> <button type="button" data-dc="print">列印／存成 PDF</button></form></div>'+rcHtml(r,rcForm.title||rcForm.taxId?rcForm:{}),{fill:d=>{rcForm={id,...rcPayer(d)}},print:()=>{window.print();return false}})}
