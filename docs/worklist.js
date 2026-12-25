'use strict';
// Demo V0.16.0: audit log (操作紀錄) and to-do reminders (待辦提醒), as in backend V1.0.32.
// Loaded after the other modules and before app.js. Actions are logged by wrapping the functions that carry them out,
// so a refused action (one that throws) leaves no entry, and an action that calls another one is logged once.
const WL_PLATFORM='PLATFORM',WL_MAX=500;
const WL_GROUPS={event:'賽事設定',order:'報名與訂單',refund:'退費',result:'號碼布、成績與證書',checkin:'現場報到',announce:'公告',vendor:'廠商媒合',people:'人員與單位',review:'平台審核'};
function worklistEnsure(){accountEnsure();changesEnsure();db.refunds??=[];db.auditLog??=[];db.refundMailAt??={}}
let wlDepth=0;
// The log names the record, never a runner.
function wlLog(group,action,eid='',what='',x={}){worklistEnsure();db.auditLog.unshift({at:mkNow(),org:x.org||(eid?orgOf(eid):curOrg()),who:x.who||demoRoleLabels[demoRole()],group,action,event:eid,what});db.auditLog.length=Math.min(db.auditLog.length,WL_MAX);save()}
const wlVendor=vid=>({who:'廠商：'+(mkVendor(vid)?.name||vid)}),wlOrder=id=>'訂單 '+String(id).slice(0,8);
const wlFind=(list,id)=>list.find(x=>String(x.id)===String(id))||{},wlOrderEvent=id=>wlFind(db.orders,id).event;
const wlRequest=id=>wlFind(db.market.requests,id),wlAssign=id=>wlFind(db.market.assigns,id);
// name: [group, label, event, record, extra], each a value or a function of the call's arguments; read before the call, as some calls remove the record.
const WL_ACTIONS={
 wvSave:['event','儲存起跑分區',a=>a[0],a=>a[1]],wvAuto:['event','分配起跑分區',a=>a[0],a=>a[1]],wvAssign:['event','分配起跑分區',a=>a[0],a=>a[1]],wvPublish:['event',a=>a[1]?'公布起跑分區':'取消公布起跑分區',a=>a[0]],gdRemind:['order','寄送監護人同意提醒'],gdRecord:['order','登記監護人同意',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],exSave:['order','匯出報名資料',a=>a[0]],dpResolve:['result',a=>a[1]?'更正成績（成績疑義）':'退回成績疑義',a=>wlFind(db.disputes,a[0]).event,a=>'疑義 #'+a[0]],
 dvShip:['order','登記出貨',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],dvCommit:['order','Excel 登記出貨',a=>a[0]],dvMove:['order',a=>({deliver:'登記送達',return:'登記包裹退回',undo:'撤銷出貨登記'})[a[1]],a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],dvAddress:['order','更正宅配地址',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],dvList:['order','匯出報名資料',a=>a[0],'宅配出貨清單'],pxConfirm:['event',a=>a[3]===false?'重新開啟延期檢查項目':'確認延期檢查項目',a=>a[0]],
 applyBib:['result','分配號碼布與晶片',a=>a[0]],demoIssue:['result','發行證書',a=>a[0],a=>'號碼布 '+a[1]],demoCertBatch:['result','批次發行證書',a=>a[0]],demoRevoke:['result','撤銷證書',a=>(db.demoCertificates||[]).find(c=>c.token===a[0])?.event,a=>'號碼布 '+(db.demoCertificates||[]).find(c=>c.token===a[0])?.bib],
 mkImportReview:['result',a=>a[1]?'發布成績批次':'退回成績批次',a=>wlFind(db.market.imports,a[0]).event,a=>'批次 '+a[0]],mwSync:['result','同步 MW 成績',a=>a[0]],mwResolve:['result','手動對應 MW 成績',a=>a[0]],mkUpload:['result','上傳成績批次',a=>a[1],'',a=>wlVendor(a[0])],
 pyDeskSave:['order','代客報名',a=>a[0],a=>RP_SOURCE[a[1].source]+' '+(a[1].members?.length||0)+' 人'],pyRecord:['order','登記收款',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],pyReportResolve:['order',a=>a[1]?'登記收款':'退回匯款回報',a=>wlFind(db.payReports,a[0]).event,a=>wlOrder(wlFind(db.payReports,a[0]).order)],pySettle:['order','登記換組差額',a=>wlFind(db.changes,a[0]).event,a=>'申請 #'+a[0]],pySettleUndo:['order','撤銷換組差額登記',a=>wlFind(db.changes,a[0]).event,a=>'申請 #'+a[0]],pyUndo:['order','撤銷收款登記',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],pyImport:['order','登記收款（Excel）',a=>a[0],a=>a[1].filter(r=>!r.problem).length+' 筆'],pyInfoSave:['event','儲存繳費方式',a=>a[0]],
 demoCancelOrder:['order','取消未繳費訂單',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],demoCancelRunners:['order','取消未繳費跑者',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],dcCorrect:['order','更正跑者資料',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],dcResolve:['order',a=>a[1]?'核准報名異動':'退回報名異動',a=>wlFind(db.changes,a[0]).event,a=>'申請 #'+a[0]],acErasureResolve:['order',a=>a[1]?'核准個資刪除':'退回個資刪除',a=>wlOrderEvent(wlFind(db.account.erasures,a[0]).order),a=>'申請 #'+a[0]],
 rfResolve:['refund',a=>a[1]?'核准取消與退費':'退回退費申請',a=>wlFind(db.refunds,a[0]).event,a=>'申請 #'+a[0]],rfDirect:['refund','核准取消與退費',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],rfPaid:['refund','登記已退款',a=>wlFind(db.refunds,a[0]).event,a=>'申請 #'+a[0]],rfSaveRules:['event','儲存退費規則',a=>a[0]],
 dpSave:['event','儲存優惠碼',a=>a[0],a=>'優惠碼 '+String(a[1].code||'').trim().toUpperCase()],dcSaveRules:['event','儲存頒獎設定',a=>a[0]],tmSave:['event','儲存團體成績設定',a=>a[0]],tmPublish:['result',a=>a[1]?'公布團體成績':'取消公布團體成績',a=>a[0]],mkTasksGenerate:['event','產生籌備待辦',a=>a[0]],mkCancel:['event','停辦',a=>a[0]],mkPostpone:['event','延期',a=>a[0]],
 dkMark:['checkin','報到',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],dkUndo:['checkin','撤銷報到',a=>wlOrderEvent(a[0]),a=>wlOrder(a[0])],
 anSave:['announce','儲存公告',a=>a[0],a=>String(a[1].title||'').trim()],anWithdraw:['announce','撤下公告',a=>a[0],a=>wlFind(db.announcements,a[1]).title],
 mkRequestSave:['vendor','發布服務需求',a=>a[0]],mkRequestClose:['vendor','關閉服務需求',a=>wlRequest(a[0]).event],mkAward:['vendor','選定廠商',a=>wlRequest(a[0]).event],mkRevoke:['vendor','取消廠商合作',a=>wlAssign(a[0]).event,a=>mkVendor(wlAssign(a[0]).vendor)?.name],mkQuote:['vendor','送出報價',a=>wlRequest(a[1]).event,'',a=>wlVendor(a[0])],mkContactSave:['vendor','更新現場聯絡人',a=>wlAssign(a[1]).event,'',a=>wlVendor(a[0])],
 mkRate:['vendor',a=>a[2]==='o2v'?'評價廠商':'評價主辦方',a=>a[0],a=>mkVendor(a[1])?.name,a=>a[2]==='o2v'?{}:wlVendor(a[1])],
 demoStaffChange:['people',a=>a[1]==='remove'?'移除人員':'人員設為'+demoRoleLabels[a[1]],'',a=>db.demoStaff?.[a[0]]?.name],
 mkReview:['review',a=>a[1]==='approved'?'廠商通過或恢復':a[1]==='rejected'?'退回廠商申請':'暫停廠商','',a=>mkVendor(a[0])?.name,{org:WL_PLATFORM,who:'平台管理員'}],
 ssOrgReview:['review',a=>a[1]==='approved'?'主辦單位通過或恢復':a[1]==='rejected'?'退回主辦單位申請':'暫停主辦單位','',a=>ssOrg(a[0])?.name,{org:WL_PLATFORM,who:'平台管理員'}]
};
const wlGet=(v,a)=>typeof v==='function'?v(a):v||'';
for(const [name,[group,label,ev,what,extra]] of Object.entries(WL_ACTIONS)){
 const run=globalThis[name];
 globalThis[name]=(...a)=>{let entry=null;if(!wlDepth)try{entry=[group,wlGet(label,a),wlGet(ev,a)||'',wlGet(what,a)||'',wlGet(extra,a)||{}]}catch{}
  wlDepth++;let out;try{out=run(...a)}finally{wlDepth--}
  if(entry){wlLog(...entry);if(name==='ssOrgReview')wlLog(group,entry[1],'',entry[3],{org:a[0],who:'平台管理員'})}return out};
}

// Reminder mail: applications go to the platform once the e-mail is verified, refund requests to the organizer.
{const org=ssOrgVerify,vendor=mkVerify,refund=rfRequest,tell=(label,name)=>{worklistEnsure();acMail('platform.demo@example.com','【平台待辦】'+label+'申請待審核：'+name,'#platform/pending',WL_PLATFORM);save()};
 globalThis.ssOrgVerify=id=>{let first=!ssOrg(id).verified;org(id);if(first)tell('主辦單位',ssOrg(id).name)};
 globalThis.mkVerify=id=>{let first=!mkVendor(id).verified;vendor(id);if(first)tell('廠商',mkVendor(id).name)};
 // At most one mail per event and hour; the to-do list shows every request.
 globalThis.rfRequest=(...a)=>{let r=refund(...a),now=Date.now();worklistEnsure();if(!(now-db.refundMailAt[r.event]<3600000)){db.refundMailAt[r.event]=now;acMail(ssOrg(orgOf(r.event))?.email||'','【待辦】有新的退費申請：'+event(r.event).name,'#refundadmin/'+encodeURIComponent(r.event),orgOf(r.event))}save();return r}}

// Counted from the records, so an item disappears once it is handled.
function wlTodos(){
 marketEnsure();worklistEnsure();
 let out=[],add=(label,page,list,eventOf)=>{let n={};for(let x of list){let e=eventOf(x);if(e&&event(e)&&orgMine(e))n[e]=(n[e]||0)+1}for(let e in n)out.push({label,event:e,count:n[e],link:page+(page==='changeadmin'||page==='privacyadmin'?'':'/'+encodeURIComponent(e))})},own=x=>x.event,wait=x=>x.status==='pending';
 add('退費申請待審核','refundadmin',db.refunds.filter(wait),own);add('退費已核准，待匯款並登記','refundadmin',db.refunds.filter(r=>r.status==='approved'),own);
 add('個資刪除申請待處理（30 天內）','privacyadmin',db.account.erasures.filter(wait),q=>wlOrderEvent(q.order));add('報名異動待審核','changeadmin',db.changes.filter(wait),own);
 add('匯款回報待核對','payadmin',(db.payReports||[]).filter(wait),own);add('換組差額待補收或退還','payadmin',db.changes.filter(c=>c.settle==='due'&&!mkMeta(c.event).cancelledAt),own);
 add('成績疑義待處理','disputes',db.disputes.filter(wait),own);add('成績批次待審核','market',db.market.imports.filter(wait),own);add('廠商報價待選定','market',db.market.quotes.filter(q=>q.status==='submitted'&&wlRequest(q.request).status==='open'),q=>wlRequest(q.request).event);
 add('宅配待出貨或已退回','shipping',dvDue(),own);add('缺少法定代理人同意的跑者','orderadmin',gdMissing().map(x=>x.o).filter(o=>!marketCancelled(event(o.event))),own);add('公布後尚未分區的跑者','waves',wvLoose(),own);add('延期後待檢查的項目','postponed',pxOpen(),own);
 return out;
}
function wlTodoCard(){let l=wlTodos();return '<div class="card" id="todos"><h2>待辦事項</h2>'+(l.length?'<ul>'+l.map(t=>'<li>'+esc(event(t.event).name)+' · <a href="#'+t.link+'">'+t.label+'</a>：<strong>'+t.count+'</strong> 件</li>').join('')+'</ul>':'<p>目前沒有待處理的項目。</p>')+'</div>'}
// Applicants who have not verified their e-mail cannot be approved yet and are not counted.
const wlApplications=()=>({orgs:db.orgs.filter(o=>o.status==='pending'&&o.verified).length,vendors:db.market.vendors.filter(v=>v.status==='pending'&&v.verified).length});
function wlPlatformCard(){worklistEnsure();let n=wlApplications(),mail=db.account.mail.filter(m=>m.org===WL_PLATFORM).slice(0,5);
 return '<div class="card" id="todos"><h2>待辦事項</h2><p>'+(n.orgs+n.vendors?'待審核：主辦單位 <strong>'+n.orgs+'</strong> 件、廠商 <strong>'+n.vendors+'</strong> 件':'目前沒有待處理的申請。')+'</p>'+(mail.length?'<p class="muted">已模擬寄信提醒平台管理員：</p><ul>'+mail.map(m=>'<li>'+esc(m.at)+' · '+esc(m.subject)+'</li>').join('')+'</ul>':'')+'<a class="btn secondary" href="#auditlog/platform">平台操作紀錄</a></div>'}

let wlFilter={};
function auditLogPage(platform){
 let org=platform?WL_PLATFORM:curOrg();if(wlFilter.org!==org)wlFilter={org};
 let f=wlFilter,all=db.auditLog.filter(x=>x.org===org),list=all.filter(x=>(!f.group||x.group===f.group)&&(!f.who||x.who===f.who)&&(!f.event||x.event===f.event)&&(!f.from||x.at.slice(0,10)>=f.from)&&(!f.to||x.at.slice(0,10)<=f.to));
 let pick=(k,label,rows)=>'<label>'+label+'<select name="'+k+'"><option value="">全部</option>'+rows.map(([v,t])=>'<option value="'+esc(v)+'"'+(f[k]===v?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>',day=(k,label)=>'<label>'+label+'<input type="date" name="'+k+'" value="'+esc(f[k]||'')+'"></label>';
 dcRender('<a href="#'+(platform?'platform':'admin')+'">← 返回</a><h1>'+(platform?'平台操作紀錄':'操作紀錄')+'（展示）</h1><p class="muted">誰在何時做了什麼，不含跑者資料與修改前後的內容。展示版以角色代替帳號，從這一版開始記錄，最多保留 '+WL_MAX+' 筆。</p>'
  +'<form class="card" data-dcf="find"><div class="row">'+day('from','開始日期')+day('to','結束日期')+(platform?'':pick('group','類別',Object.entries(WL_GROUPS))+pick('who','操作人',[...new Set(all.map(x=>x.who))].map(w=>[w,w]))+pick('event','賽事',myEvents().map(e=>[e.id,e.name])))+'</div><button name="go" value="find">查詢</button> <button class="secondary" type="button" data-dc="clear">清除條件</button> <button class="secondary" type="button" data-dc="csv">下載 CSV</button></form>'
  +'<div class="card"><p>共 '+list.length+' 筆'+(list.length>100?'，顯示最新 100 筆':'')+'</p>'+(list.length?table(['時間','動作','對象',...(platform?[]:['賽事']),'操作人'],list.slice(0,100).map(x=>[x.at,x.action,x.what||'—',...(platform?[]:[x.event?event(x.event)?.name||x.event:'—']),x.who].map(esc))):'<p>'+(all.length?'沒有符合條件的紀錄。':'還沒有紀錄。在後台審核、報到或修改設定後，這裡就會出現。')+'</p>')+'</div>',
  {find:d=>{if(d.from&&d.to&&d.from>d.to)throw Error('開始日期不可晚於結束日期');wlFilter={org,group:d.group,who:d.who,event:d.event,from:d.from,to:d.to}},clear:()=>{wlFilter={org}},
   csv:()=>{download('audit.csv','\ufeff'+[['時間','操作人','類別','動作','賽事','對象'],...list.map(x=>[x.at,x.who,WL_GROUPS[x.group],x.action,x.event,x.what])].map(r=>r.map(cell).join(',')).join('\n'));return false}});
}
function worklistRoute(p,id){
 if(p!=='auditlog')return false;if(id==='platform'){auditLogPage(true);return true}
 if(ssGate('admin'))return true;if(demoRole()!=='owner'){mkFlash='只有主辦方管理員可以查看操作紀錄';admin();return true}
 auditLogPage(false);return true;
}
