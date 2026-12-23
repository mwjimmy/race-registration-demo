'use strict';
// Fictional cancellation and refund of paid orders (backend V1.0.30), stored only in this browser. Mirrors src/refund.php.
// pending (runner asked) -> approved (order cancelled, place released, money still to be sent) -> refunded. No money moves.
const RF_STATUS={pending:'待審核',approved:'已取消，待退款',refunded:'已結案',rejected:'未核准',withdrawn:'已撤回'};
const RF_CLOSED={not_paid:'只有已繳費的訂單可以取消退費',result:'已有成績，不能取消',checked:'已有跑者報到，不能取消',erased:'個人資料已刪除，請直接聯絡主辦方',pending:'已有一筆待審核的申請',none:'本賽事沒有開放線上申請退費，請直接聯絡主辦方',late:'已超過可退費的期限'};
const rfDays=(from,to)=>Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/864e5);
const rfTierDay=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')-days*864e5).toISOString().slice(0,10);
function refundsEnsure(){
 db.refundSeq??=0;
 if(!db.refundRules){db.refundRules={};
  // The sample events say "80% before registration closes": the same day, counted back from the race.
  for(let id of ['CITY2027','TRAIL2027','COAST2027','RIVER2026']){let e=event(id),end=e&&settings(e).regEnd;if(end)db.refundRules[id]={tiers:[{days:Math.max(0,rfDays(end.slice(0,10),e.date)),percent:80}],fee:0}}}
 if(!db.refunds){db.refunds=[];let o=db.orders.find(o=>o.id.startsWith('d3m00005')&&o.event==='CITY2027');if(o&&!rfClosed(o))rfAdd(o,'runner','膝蓋受傷，無法參賽')}
}
const rfRules=eid=>db.refundRules?.[eid]||{tiers:[],fee:0};
function rfQuote(o,now=Date.now()){let e=event(o.event),r=rfRules(o.event),days=rfDays(twDate(now),e.date),stop=marketCancelled(e),t=stop?{percent:100}:r.tiers.find(t=>days>=t.days),fee=t&&!stop?r.fee:0;return{total:o.total,days,percent:t?t.percent:null,fee,amount:t?Math.max(0,Math.floor(o.total*t.percent/100)-fee):0}}
function rfBlock(o){return o.status!=='paid'?'not_paid':o.members.some(m=>dcHasResult(o,m))?'result':db.checkins.some(k=>k.order===o.id)?'checked':''}
const rfOpen=o=>(db.refunds||[]).some(r=>r.order===o.id&&['pending','approved'].includes(r.status));
const rfPending=o=>(db.refunds||[]).find(r=>r.order===o.id&&r.status==='pending');
function rfClosed(o,now=Date.now()){return rfBlock(o)||(o.erased?'erased':rfPending(o)?'pending':rfQuote(o,now).percent!==null?'':rfRules(o.event).tiers.length?'late':'none')}
function rfAdd(o,source,reason,now=Date.now()){let q=rfQuote(o,now),r={id:++db.refundSeq,order:o.id,event:o.event,source,status:'pending',reason:String(reason||'').trim().slice(0,500),total:q.total,days:q.days,percent:q.percent??0,fee:q.fee,calculated:q.amount,amount:null,note:'',reference:'',at:mkNow()};db.refunds.push(r);return r}
function rfRequest(orderId,reason,now=Date.now()){let o=db.orders.find(x=>x.id===orderId);if(!o)throw Error('查無訂單');let c=rfClosed(o,now);if(c)throw Error(RF_CLOSED[c]);let r=rfAdd(o,'runner',reason,now);mkNotify(mkOrgKey(o.event),'「'+event(o.event).name+'」有一筆取消退費申請（#'+r.id+'）待審核。');save();return r}
function rfWithdraw(id){let r=db.refunds.find(x=>x.id===+id);if(r?.status!=='pending')throw Error('此申請已處理');r.status='withdrawn';save()}
function rfWrite(eid){if(!demoCanWrite())throw Error('檢視人員不能處理');orgAssert(eid)}
function rfAmount(v,calculated,total,note){let a=String(v??'').trim()===''?calculated:Number(v);if(!Number.isInteger(a)||a<0)throw Error('退費金額請填 0 以上的整數');if(a>total)throw Error('退費金額不能高於訂單金額');if(a!==calculated&&!note)throw Error('金額與規則計算的不同時，請填寫說明');return a}
function rfApply(r,o,amount,note){
 for(let c of db.changes)if(c.order===o.id&&c.status==='pending')Object.assign(c,{status:'withdrawn',detail:dcSummary(c)});
 let bibs=o.members.map(m=>m.bib).filter(Boolean);for(let m of o.members){delete m.bib;delete m.chip}
 o.status='cancelled';o.cancelReason='取消退費 #'+r.id;Object.assign(r,{status:amount?'approved':'refunded',amount,note});
 if(o.email)acMail(o.email,'報名已取消'+(amount?'，待退費 '+money(amount):'，沒有退費金額'),'',orgOf(o.event));waitTick();save();return bibs}
function rfResolve(id,approve,amount,note=''){
 let r=db.refunds.find(x=>x.id===+id);if(!r)throw Error('找不到申請');rfWrite(r.event);if(r.status!=='pending')throw Error('此申請已處理');note=String(note).trim();let o=db.orders.find(x=>x.id===r.order);
 if(!approve){if(!note)throw Error('退回必須填寫原因');Object.assign(r,{status:'rejected',note});if(o.email)acMail(o.email,'取消退費申請未核准，報名仍然有效','',orgOf(o.event));save();return[]}
 let b=rfBlock(o);if(b)throw Error(RF_CLOSED[b]);return rfApply(r,o,rfAmount(amount,r.calculated,r.total,note),note)}
function rfDirect(orderId,amount,note=''){
 let o=db.orders.find(x=>x.id===orderId);if(!o)throw Error('請選擇訂單');rfWrite(o.event);note=String(note).trim();if(!note)throw Error('請填寫取消原因');let b=rfBlock(o)||(rfPending(o)?'pending':'');if(b)throw Error(RF_CLOSED[b]);
 let q=rfQuote(o),a=rfAmount(amount,q.amount,q.total,note);return rfApply(rfAdd(o,'organizer',''),o,a,note)}
function rfPaid(id,reference){let r=db.refunds.find(x=>x.id===+id);if(!r)throw Error('找不到申請');rfWrite(r.event);reference=String(reference||'').trim();if(r.status!=='approved')throw Error('此申請已處理');if(!reference)throw Error('請填寫退款紀錄');if(/\d{9,}/.test(reference))throw Error('請不要填完整帳號或卡號，填退款日期與帳號末 5 碼即可');Object.assign(r,{status:'refunded',reference:reference.slice(0,100)});let o=db.orders.find(x=>x.id===r.order);if(o?.email)acMail(o.email,'退款完成通知 '+money(r.amount),'',orgOf(r.event));save()}
function rfSaveRules(eid,tiers,fee){
 rfWrite(eid);if(!event(eid))throw Error('找不到賽事');if(!Number.isInteger(fee)||fee<0||fee>1000000)throw Error('手續費請填 0 以上的整數');
 let seen=new Set();for(let t of tiers){if(!Number.isInteger(t.days)||t.days<0||t.days>365||!Number.isInteger(t.percent)||t.percent<1||t.percent>100)throw Error('天數請填 0–365，退費比例請填 1–100');if(seen.has(t.days))throw Error('退費規則的天數重複');seen.add(t.days)}
 tiers=[...tiers].sort((a,b)=>b.days-a.days);if(tiers.some((t,i)=>i&&t.percent>tiers[i-1].percent))throw Error('越接近比賽日，退費比例不可越高');db.refundRules[eid]={tiers,fee};save()}
function rfReport(eid){let l=db.refunds.filter(r=>r.event===eid),done=l.filter(r=>['approved','refunded'].includes(r.status)),sum=(x,k)=>x.reduce((n,r)=>n+r[k],0);return{orders:done.length,paid:sum(done,'total'),due:sum(done.filter(r=>r.status==='approved'),'amount'),refunded:sum(done.filter(r=>r.status==='refunded'),'amount'),kept:sum(done,'total')-sum(done,'amount'),waiting:l.filter(r=>r.status==='pending').length}}

// Pages
const rfRule=q=>q.percent?'訂單 '+money(q.total)+' × '+q.percent+'%'+(q.fee?' − 手續費 '+money(q.fee):'')+' ＝ '+money(q.amount):'依規則已不可退費';
function rfTable(e){let r=rfRules(e.id);return r.tiers.length?table(['申請日','退費比例'],r.tiers.map(t=>[rfTierDay(e.date,t.days)+' 以前',t.percent+'%']))+(r.fee?'<p class="muted">每筆訂單另扣手續費 '+money(r.fee)+'。</p>':''):''}
function refundOrderPage(orderId){let o=db.orders.find(x=>x.id===orderId);if(!o)return orders();let e=event(o.event),q=rfQuote(o),c=rfClosed(o),list=db.refunds.filter(r=>r.order===o.id).slice().reverse();
 dcRender('<a href="#order/'+encodeURIComponent(o.id)+'">← 訂單</a><h1>取消與退費（展示）</h1><p id="flash" class="tag"></p><div class="card"><h2>'+esc(e.name)+'</h2><p>比賽日 '+esc(e.date)+' · 訂單金額 '+money(o.total)+'</p>'+(marketCancelled(e)?'<p>賽事已停辦或延期，退費金額由主辦方決定。</p>':'')+rfTable(e)+'</div>'
  +(!c?'<form class="card" data-dcf="ask"><h2>申請取消整筆訂單</h2><p>今天申請的預估退費</p><p class="metric">'+money(q.amount)+'</p><p class="muted">'+rfRule(q)+'。實際金額以主辦方核准為準。</p><p>核准後，訂單內所有跑者的報名與加購商品都會取消，名額釋出後無法復原。審核期間報名仍然有效。</p><label>原因（選填）<input name="reason" maxlength="500"></label><label><input type="checkbox" name="sure" required> 我了解取消後無法復原</label><button>送出申請</button></form>':o.status==='cancelled'?'':'<div class="card"><p>'+RF_CLOSED[c]+'</p></div>')
  +(list.length?'<div class="card"><h2>申請紀錄</h2>'+list.map(r=>'<p>#'+r.id+' · '+RF_STATUS[r.status]+' · '+(r.amount===null?'預估 '+money(r.calculated):'退費 '+money(r.amount))+(r.note?' · '+esc(r.note):'')+' · '+esc(r.at)+(r.status==='pending'?' <button class="secondary" data-dc="back" data-id="'+r.id+'">撤回申請</button>':'')+'</p>').join('')+'</div>':''),{
  ask:d=>{rfRequest(o.id,d.reason);dcFlash='已送出申請'},back:d=>{rfWithdraw(d.id);dcFlash='已撤回'}})}
function refundAdminPage(eid){let e=event(eid);if(!e||!demoCanWrite()||!orgMine(eid))return admin();
 let rules=rfRules(eid),rank={pending:0,approved:1},list=db.refunds.filter(r=>r.event===eid).sort((a,b)=>(rank[a.status]??2)-(rank[b.status]??2)||b.id-a.id),open=db.orders.filter(o=>o.event===eid&&!rfBlock(o)&&!rfPending(o)),rep=rfReport(eid),done=b=>'訂單已取消，名額已釋出'+(b.length?'。已收回號碼布：'+b.join('、'):'');
 let slots=[...rules.tiers,{},{},{}].slice(0,Math.max(3,rules.tiers.length+1));
 dcRender('<a href="#admin">← 返回後台</a><h1>取消與退費（展示）</h1><p><strong>'+esc(e.name)+'</strong> · '+esc(e.date)+'</p><p id="flash" class="tag"></p><p class="muted">核准後訂單立即取消並釋出名額、庫存與號碼布。系統不會匯款：請自行退款後，再按「登記已退款」。</p>'+(rep.due?'<p>待退款共 <strong>'+money(rep.due)+'</strong></p>':'')
  +(list.map(r=>{let o=db.orders.find(x=>x.id===r.order);return '<div class="card"><h2>#'+r.id+' · '+RF_STATUS[r.status]+'</h2><p>訂單 '+esc(r.order.slice(0,8))+' · '+esc(o?.members.map(m=>m.name).join('、'))+' · '+esc(o?.email||'—')+'</p><p>'+(r.source==='runner'?'跑者申請':'主辦方取消')+' · '+esc(r.at)+' · 比賽前 '+r.days+' 天</p><p>'+rfRule({...r,amount:r.calculated})+'</p>'+(r.reason?'<p>跑者說明：'+esc(r.reason)+'</p>':'')+(r.amount!==null?'<p>核定退費 <strong>'+money(r.amount)+'</strong></p>':'')+(r.note?'<p>主辦方說明：'+esc(r.note)+'</p>':'')+(r.reference?'<p>退款紀錄：'+esc(r.reference)+'</p>':'')
   +(r.status==='pending'?'<form data-dcf="resolve" data-id="'+r.id+'"><label>退費金額（元）<input name="amount" type="number" min="0" max="'+r.total+'" step="1" value="'+r.calculated+'"></label><label>說明（退回或調整金額時必填）<input name="note" maxlength="500"></label><button name="ok" value="1">核准並取消訂單</button> <button name="ok" value="0" class="secondary">退回申請</button></form>':'')
   +(r.status==='approved'?'<form data-dcf="paid" data-id="'+r.id+'"><label>退款紀錄（日期、方式、帳號末 5 碼）<input name="reference" maxlength="100" required></label><button>登記已退款</button></form>':'')+'</div>'}).join('')||'<p class="muted">還沒有取消退費的紀錄。</p>')
  +(open.length?'<form class="card" data-dcf="direct"><h2>直接取消已繳費訂單</h2><label>訂單<select name="order" required><option value="">請選擇</option>'+open.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.id.slice(0,8)+' '+o.members.map(m=>m.name).join('、'))+'（'+money(o.total)+'，依規則退 '+money(rfQuote(o).amount)+'）</option>').join('')+'</select></label><label>退費金額（空白＝依規則計算）<input name="amount" type="number" min="0" step="1"></label><label>原因（會寄給跑者）<input name="note" maxlength="500" required></label><button>取消訂單</button></form>':'')
  +'<form class="card" data-dcf="rules"><h2>退費規則</h2><p class="muted">跑者可以在期限內線上申請取消已繳費的訂單。全部留空就不開放線上申請。</p>'+slots.map((t,i)=>'<div class="row"><label>比賽前幾天以前<input name="days'+i+'" type="number" min="0" max="365" step="1" value="'+(t.days??'')+'"></label><label>退費比例（%）<input name="percent'+i+'" type="number" min="1" max="100" step="1" value="'+(t.percent??'')+'"></label></div>').join('')+'<label>每筆訂單扣除的手續費（元）<input name="fee" type="number" min="0" step="1" value="'+rules.fee+'" required></label><button>儲存規則</button></form>',{
  resolve:d=>{let ok=d.submit==='1',b=rfResolve(d.id,ok,d.amount,d.note);dcFlash=ok?done(b):'已退回申請'},paid:d=>{rfPaid(d.id,d.reference);dcFlash='已登記退款'},direct:d=>{dcFlash=done(rfDirect(d.order,d.amount,d.note))},
  rules:d=>{let tiers=[];for(let i=0;i<slots.length;i++){let a=String(d['days'+i]??'').trim(),p=String(d['percent'+i]??'').trim();if(!a&&!p)continue;if(!a||!p)throw Error('天數與退費比例要一起填');tiers.push({days:Number(a),percent:Number(p)})}rfSaveRules(eid,tiers,Number(d.fee));dcFlash='已儲存退費規則'}})}
function refundRoute(p,id){if(p==='refund'){refundOrderPage(id);return true}if(p==='refundadmin'){refundAdminPage(id);return true}return false}
