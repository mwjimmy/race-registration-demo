'use strict';
// Demo V0.13.0: operations report from the local fictional data. Mirrors src/report.php.
// Report view, the same code in public/report.js and docs/report.js. Takes the data of eventReport() in src/report.php.
const rpNum=v=>Number(v||0).toLocaleString('zh-TW'),rpCash=v=>(v<0?'−':'')+'NT$'+rpNum(Math.abs(v)),rpPct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
const rpIsNum=v=>typeof v==='number'||/^(−?NT\$|[\d.]+%$|—$)/.test(v);
const rpTable=(head,rows,foot)=>'<div class="tablewrap"><table class="report"><thead><tr>'+head.map((h,i)=>'<th'+(rows.length&&rpIsNum(rows[0][i])?' class="num"':'')+'>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+[...rows,...(foot?[foot]:[])].map((r,i)=>'<tr'+(foot&&i===rows.length?' class="total"':'')+'>'+r.map(v=>'<td'+(rpIsNum(v)?' class="num"':'')+'>'+(typeof v==='number'?rpNum(v):esc(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const rpSum=(rows,k)=>rows.reduce((n,r)=>n+r[k],0);
// Every day from the first to the last order, grouped by 7 days when there are more than 62.
function rpBins(daily){
 if(!daily.length)return [];let ms=d=>Date.parse(d+'T00:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10),from=ms(daily[0].day),days=Math.round((ms(daily.at(-1).day)-from)/864e5)+1,step=days>62?7:1;
 let bins=Array.from({length:Math.ceil(days/step)},(_,i)=>{let a=from+i*step*864e5;return{from:iso(a),to:iso(Math.min(a+(step-1)*864e5,ms(daily.at(-1).day))),paid:0,pending:0}});
 for(let d of daily){let b=bins[Math.floor((ms(d.day)-from)/864e5/step)];b.paid+=d.paid;b.pending+=d.pending}return bins}
const rpSpan=b=>b.from===b.to?b.from:b.from+' 至 '+b.to;
function rpChart(bins){
 let W=Math.max(640,bins.length*18+60),H=220,L=44,B=28,T=20,top=Math.max(...bins.map(b=>b.paid+b.pending)),unit=10**Math.floor(Math.log10(top)),step=Math.max(1,[.2,.5,1,2,5].map(k=>k*unit).find(k=>top/k<=5)||unit),max=Math.ceil(top/step)*step,y=v=>T+(H-T-B)*(1-v/max),band=(W-L-8)/bins.length,w=Math.min(24,band*.7),every=Math.ceil(bins.length/Math.floor((W-L)/70));
 let bar=(x,v0,v1,cls,round)=>{let a=y(v1),b=y(v0),h=b-a,r=round?Math.min(4,h,w/2):0;return h<=0?'':'<path class="'+cls+'" d="M'+x+' '+b+'V'+(a+r)+(r?'Q'+x+' '+a+' '+(x+r)+' '+a:'')+'H'+(x+w-r)+(r?'Q'+(x+w)+' '+a+' '+(x+w)+' '+(a+r):'')+'V'+b+'Z"/>'};
 let peak=bins.findIndex(b=>b.paid+b.pending===top),ticks=[];for(let v=0;v<=max;v+=step)ticks.push(v);
 return '<div class="chartwrap"><svg class="chart" viewBox="0 0 '+W+' '+H+'" style="min-width:'+Math.min(W,1000)+'px" role="group" aria-label="報名趨勢長條圖，數字見下方表格">'+ticks.map(v=>'<line class="grid" x1="'+L+'" x2="'+W+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text x="'+(L-8)+'" y="'+(y(v)+4)+'" text-anchor="end">'+rpNum(v)+'</text>').join('')
  +bins.map((b,i)=>{let x=L+i*band+(band-w)/2,both=b.paid&&b.pending,gap=both?2*max/(H-T-B):0,label=rpSpan(b)+'：已繳費 '+rpNum(b.paid)+' 人，待繳費 '+rpNum(b.pending)+' 人';
   return '<g class="bin" tabindex="0" role="img" aria-label="'+label+'" data-tip="'+label+'"><rect class="hit" x="'+(L+i*band)+'" y="'+T+'" width="'+band+'" height="'+(H-T-B)+'"/>'+bar(x,0,b.paid,'s1',!b.pending)+bar(x,b.paid+Math.min(gap,b.pending/2),b.paid+b.pending,'s2',true)+(i===peak?'<text class="peak" x="'+(x+w/2)+'" y="'+(y(top)-6)+'" text-anchor="middle">'+rpNum(top)+'</text>':'')+'</g>'+(i%every?'':'<text x="'+(x+w/2)+'" y="'+(H-8)+'" text-anchor="middle">'+b.from.slice(5).replace('-','/')+'</text>')}).join('')+'</svg></div>'}
function rpView(r){
 let m=r.money,all=r.runners.paid+r.runners.pending,bins=rpBins(r.daily),weekly=bins.some(b=>b.from!==b.to),tile=(k,v,sub='')=>'<div class="card"><small>'+esc(k)+'</small><div class="metric">'+esc(v)+'</div>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div>',none='<p class="muted">還沒有資料。</p>';
 let shirts=r.shirts,people=r.people.filter(p=>p.total);
 return '<div class="grid">'+tile('已繳費人數',rpNum(r.runners.paid),'待繳費 '+rpNum(r.runners.pending)+' 人')+tile('已收金額',rpCash(m.total),'待收 '+rpCash(m.pending_total))+tile('繳費率',rpPct(r.runners.paid,all),'不含逾期與取消')+tile('已報到',rpNum(r.race.checked),'已繳費的 '+rpPct(r.race.checked,r.runners.paid))+tile('完賽',rpNum(r.race.finished))+'</div>'
 +'<div class="card"><h2>報名趨勢（'+(weekly?'每 7 天':'每日')+'）</h2>'+(bins.length?'<p class="muted">依訂單建立日計算，不含逾期與取消的訂單。</p><p class="legend"><span><i class="s1"></i>已繳費</span><span><i class="s2"></i>待繳費</span></p>'+rpChart(bins)+'<p class="tip" id="rpTip" aria-hidden="true">點選或移到長條上可看人數</p><details><summary>看數字</summary>'+rpTable(['日期','已繳費','待繳費'],bins.filter(b=>b.paid+b.pending).map(b=>[rpSpan(b),b.paid,b.pending]))+'</details>':none)+'</div>'
 +'<div class="card"><h2>收入（已繳費訂單）</h2>'+rpTable(['項目','金額'],[['報名費（折扣前）',rpCash(m.registration)],['折扣',rpCash(-m.discount)],['加購',rpCash(m.addons)],['運費',rpCash(m.shipping)]],['已收金額',rpCash(m.total)])+'<p class="muted">訂單：已繳費 '+rpNum(r.orders.paid)+'、待繳費 '+rpNum(r.orders.pending)+'、逾期 '+rpNum(r.orders.expired)+'、已取消 '+rpNum(r.orders.cancelled)+'。不含線下處理的補差額與退費。</p>'+(r.discounts.length?'<h3>折扣使用</h3>'+rpTable(['優惠碼／折扣','訂單數','折扣金額'],r.discounts.map(x=>[x.label,x.orders,rpCash(x.amount)])):'')+'</div>'
 +'<div class="card"><h2>組別</h2>'+rpTable(['組別','名額','已繳費','待繳費','額滿率','已收報名費（折扣前）'],r.categories.map(c=>[c.name,c.quota,c.paid,c.pending,rpPct(c.paid+c.pending,c.quota),rpCash(c.amount)]),['合計',rpSum(r.categories,'quota'),rpSum(r.categories,'paid'),rpSum(r.categories,'pending'),rpPct(all,rpSum(r.categories,'quota')),rpCash(rpSum(r.categories,'amount'))])+'</div>'
 +'<div class="card"><h2>性別與年齡（已繳費）</h2>'+(people.length?'<p class="muted">年齡以比賽日計算。</p>'+rpTable(['年齡','男','女','其他','未提供','合計'],people.map(p=>[p.band,p.M,p.F,p.X,p.none,p.total]),['合計',...['M','F','X','none','total'].map(k=>rpSum(people,k))]):none)+'</div>'
 +'<div class="card"><h2>衣服尺寸</h2>'+(shirts.length?rpTable(['尺寸','已繳費','待繳費'],shirts.map(s=>[s.size,s.paid,s.pending]),['合計',rpSum(shirts,'paid'),rpSum(shirts,'pending')]):none)+'</div>'
 +'<div class="card"><h2>物資與領取</h2>'+(r.items.length?rpTable(['商品','SKU','庫存','已繳費數量','待繳費數量','已收金額'],r.items.map(i=>[i.name+(i.variant?' '+i.variant:''),i.sku,i.stock,i.paid,i.pending,rpCash(i.amount)])):none)+'<p class="muted">已繳費訂單：現場領取 '+rpNum(r.delivery.onsite)+' 筆，宅配 '+rpNum(r.delivery.delivery)+' 筆。</p></div>'}
function rpBind(root){let tip=document.querySelector('#rpTip'),show=ev=>{let b=ev.target.closest?.('.bin');if(b&&tip)tip.textContent=b.dataset.tip};let box=root.querySelector('.chart');if(box){box.onpointerover=box.onclick=show;box.addEventListener('focusin',show)}}
const rpDay=t=>new Date(t+8*3600000).toISOString().slice(0,10);
// Orders saved before V0.13.0 have no creation time; the payment deadline minus the payment hours is the closest value.
const rpCreated=(o,e)=>o.created??(o.expires-settings(e).payHours*3600000);
function demoReport(eid){
 let e=event(eid),all=db.orders.filter(o=>o.event===eid),live=all.filter(o=>['paid','pending'].includes(o.status)),paid=live.filter(o=>o.status==='paid'),sum=(l,f)=>l.reduce((n,x)=>n+Number(f(x)||0),0),count=(l,s)=>sum(l.filter(o=>o.status===s),o=>o.members.length);
 let group=(key,rows=new Map())=>{for(let o of live)for(let m of o.members){let k=key(o,m);if(!rows.has(k))rows.set(k,{paid:0,pending:0});rows.get(k)[o.status]++}return rows};
 let bands=['未滿 20','20–29','30–39','40–49','50–59','60 以上','未提供'],people=bands.map(band=>({band,M:0,F:0,X:0,none:0,total:0}));
 for(let m of paid.flatMap(o=>o.members)){let a=ageAt(m.birthday,e.date),p=people[!Number.isFinite(a)?6:a<20?0:Math.min(5,Math.floor(a/10)-1)];p[['M','F','X'].includes(m.gender)?m.gender:'none']++;p.total++}
 let sizes=['XS','S','M','L','XL','2XL','3XL'],rank=s=>sizes.includes(s)?sizes.indexOf(s):99,disc=new Map();for(let o of paid)if(o.discount){let k=o.discountKind==='group'?'團體折扣':o.promo,x=disc.get(k)||{label:k,orders:0,amount:0};x.orders++;x.amount+=o.discount;disc.set(k,x)}
 let qty=(sku,s,f)=>sum(live.filter(o=>o.status===s).flatMap(o=>o.items||[]).filter(i=>i.sku===sku),f),goods=supplyConfig(e).products||[];
 return{event:{name:e.name,event_date:e.date,generated_at:mkNow()},runners:{paid:count(live,'paid'),pending:count(live,'pending')},orders:Object.fromEntries(['paid','pending','expired','cancelled'].map(s=>[s,all.filter(o=>o.status===s).length])),
  money:{registration:sum(paid,o=>o.subtotal),discount:sum(paid,o=>o.discount),addons:sum(paid,o=>o.addons),shipping:sum(paid,o=>o.shipping),total:sum(paid,o=>o.total),pending_total:sum(live.filter(o=>o.status==='pending'),o=>o.total)},
  daily:[...group(o=>rpDay(rpCreated(o,e)))].map(([day,v])=>({day,...v})).sort((a,b)=>a.day<b.day?-1:1),
  categories:e.categories.map(c=>({code:c.code,name:c.name,quota:c.quota,...(group((o,m)=>m.category).get(c.code)||{paid:0,pending:0}),amount:sum(paid.flatMap(o=>o.members).filter(m=>m.category===c.code),m=>m.fee)})),people,
  shirts:[...group((o,m)=>m.shirt_size||'未提供')].map(([size,v])=>({size,...v})).sort((a,b)=>rank(a.size)-rank(b.size)),
  items:goods.map(p=>({sku:p.sku,name:p.name,variant:p.variant||'',stock:p.stock,paid:qty(p.sku,'paid',i=>i.qty),pending:qty(p.sku,'pending',i=>i.qty),amount:qty(p.sku,'paid',i=>i.amount)})),
  delivery:{onsite:paid.filter(o=>o.method!=='delivery').length,delivery:paid.filter(o=>o.method==='delivery').length},discounts:[...disc.values()].sort((a,b)=>b.amount-a.amount),
  race:{checked:db.checkins.filter(k=>paid.some(o=>o.id===k.order)).length,finished:db.results.filter(r=>r.event===eid&&r.status==='FINISH').length}}}
function demoReportSheets(r){let m=r.money;return{'摘要':[['項目','數值'],['賽事',r.event.name],['比賽日期',r.event.event_date],['已繳費人數',r.runners.paid],['待繳費人數',r.runners.pending],['報名費（折扣前）',m.registration],['折扣',-m.discount],['加購',m.addons],['運費',m.shipping],['已收金額',m.total],['待收金額',m.pending_total],['已報到人數',r.race.checked],['完賽人數',r.race.finished]],
 '每日報名':[['訂單建立日','已繳費','待繳費'],...r.daily.map(Object.values)],'組別':[['代碼','組別','名額','已繳費','待繳費','已收報名費（折扣前）'],...r.categories.map(c=>[c.code,c.name,c.quota,c.paid,c.pending,c.amount])],
 '性別年齡':[['比賽日年齡','男','女','其他','未提供','合計'],...r.people.map(Object.values)],'衣服尺寸':[['尺寸','已繳費','待繳費'],...r.shirts.map(Object.values)],'加購物資':[['SKU','商品','規格','庫存','已繳費數量','待繳費數量','已收金額'],...r.items.map(Object.values)],'折扣':[['優惠碼／折扣','訂單數','折扣金額'],...r.discounts.map(Object.values)]}}
async function demoReportExcel(eid){let wb=new (excelLib().Workbook)();for(let [name,rows] of Object.entries(demoReportSheets(demoReport(eid)))){let sh=wb.addWorksheet(name,{views:[{state:'frozen',ySplit:1}]});rows.forEach(x=>sh.addRow(x));sh.getRow(1).font={bold:true};rows[0].forEach((_,i)=>{sh.getColumn(i+1).width=name==='摘要'?28:18})}await saveBook(wb,'Report_'+eid+'.xlsx')}
function demoReportPage(eid){let e=event(eid);if(!e||!orgMine(eid)||demoRole()==='checkin')return admin();
 app.innerHTML='<a href="#admin">← 返回後台</a><h1>營運報表（展示）</h1><p><strong>'+esc(e.name)+'</strong> · '+esc(e.date)+'</p><p><button id="reportXlsx">下載 Excel</button></p><p id="message" role="status"></p>'+rpView(demoReport(eid));rpBind(app);document.querySelector('#reportXlsx').onclick=()=>demoReportExcel(eid).catch(err=>msg(err.message))}
function reportRoute(p,id){if(p!=='report')return false;demoReportPage(id);return true}
