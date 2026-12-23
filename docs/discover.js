'use strict';
// Demo V0.17.0: event search with filters kept in the address, and picture upload, as in backend V1.0.33.
// Pictures stay in this browser: they are made small and stored as data URLs in LocalStorage.
const DS_PHASE='開放報名',DS_KEYS=['q','region','month','type','format','when','open'];
const DS_FORMAT={physical:'實體賽',online:'線上賽'},DS_WHEN={upcoming:'即將舉行',past:'已結束'};
const dsNorm=v=>String(v??'').replace(/臺/g,'台').toLowerCase();
const dsPublished=()=>db.events.filter(e=>e.published).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
function dsParams(query){let g=new URLSearchParams(query),f={when:'upcoming'};for(let k of DS_KEYS)if(g.has(k))f[k]=g.get(k);return f}
// Every word has to appear in the name or the place. An online event has no county.
function dsFilter(f,today=twDate()){
 let words=dsNorm(f.q).split(/\s+/).filter(Boolean),list=dsPublished().filter(e=>{let m=mkMeta(e.id),past=e.date<today,online=m.format==='online';
  return words.every(w=>dsNorm(e.name).includes(w)||dsNorm(e.location).includes(w))&&(!f.region||!online&&dsNorm(e.location).includes(f.region))&&(!f.month||e.date.startsWith(f.month))&&(!f.type||m.type===f.type)&&(!f.format||(online?'online':'physical')===f.format)&&(!f.when||(f.when==='past')===past)&&(!f.open||!past&&phase(e)===DS_PHASE)});
 return f.when==='past'?list.reverse():list;
}
function home(){
 let f=dsParams(location.hash.startsWith('#home/')?location.hash.slice(6):''),months=[...new Set([...dsPublished().map(e=>e.date.slice(0,7)),...(f.month?[f.month]:[])])].sort();
 let pick=(k,label,rows)=>'<label>'+label+'<select name="'+k+'"><option value="">全部</option>'+rows.map(([v,t])=>'<option value="'+esc(v)+'"'+(f[k]===v?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
 app.innerHTML='<section class="hero"><div class="eyebrow">FIND YOUR NEXT RACE</div><h1>每一步，都是新的起點。</h1><p>探索路跑賽事，挑戰下一個目標。</p><a class="btn secondary" href="#results">查詢賽事成績</a></section><h2>賽事列表</h2><form class="card" id="search" role="search"><label>關鍵字<input name="q" type="search" maxlength="100" placeholder="賽事名稱或地點" value="'+esc(f.q||'')+'"></label><div class="filters">'
  +pick('region','縣市',MK_REGIONS.filter(r=>r!=='全台').map(r=>[r,r]))+pick('month','月份',months.map(m=>[m,Number(m.slice(0,4))+' 年 '+Number(m.slice(5))+' 月']))+pick('type','類型',Object.entries(MK_TYPES))+pick('format','形式',Object.entries(DS_FORMAT))+pick('when','時間',Object.entries(DS_WHEN))
  +'</div><label><input type="checkbox" name="open" value="1"'+(f.open?' checked':'')+'> 只看開放報名中</label><button type="submit">搜尋</button> <button type="button" class="secondary" id="clearSearch">清除條件</button></form><p id="found" role="status"></p><div class="events" id="events"></div>';
 let el=document.querySelector('#search'),draw=f=>{let l=dsFilter(f);document.querySelector('#found').textContent=l.length?'共 '+l.length+' 場賽事':'沒有符合條件的賽事，請放寬條件再試。';document.querySelector('#events').innerHTML=l.map(eventCard).join('')};
 let change=()=>{let v=Object.fromEntries([...new FormData(el)].map(([k,x])=>[k,x.trim()]).filter(([k,x])=>x||k==='when')),keep={...v};if(keep.when==='upcoming')delete keep.when;let s=new URLSearchParams(keep).toString();history.replaceState(null,'','#home'+(s?'/'+s:''));draw(v)};
 el.onsubmit=ev=>{ev.preventDefault();change()};el.oninput=change;
 document.querySelector('#clearSearch').onclick=()=>{for(let n of el.elements)if(n.type==='checkbox')n.checked=false;else if(n.name)n.value=n.name==='when'?'upcoming':'';change()};
 draw(f);
}

const DS_IMAGE={cover:[800,450],certificate:[1400,990]};
const dsIsImage=v=>/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v||'');
async function dsShrink(file,kind){
 let [w,h]=DS_IMAGE[kind],bmp;if(!file?.type.startsWith('image/')||file.size>30*1048576)throw Error('請選擇 30 MB 以下的圖片');try{bmp=await createImageBitmap(file)}catch{throw Error('無法讀取這個檔案，請改用 JPG 或 PNG 圖片')}
 let sw=bmp.width,sh=bmp.height,x=0,y=0,min=kind==='cover'?[600,300]:[1000,700];
 // The middle of the picture fills the A4 landscape certificate; covers keep their shape.
 if(kind==='certificate'){let r=297/210;if(sw/sh>r){let c=Math.round(sh*r);x=(sw-c)/2;sw=c}else{let c=Math.round(sw/r);y=(sh-c)/2;sh=c}}
 if(sw<min[0]||sh<min[1])throw Error('圖片太小，至少需要 '+min.join('×'));
 let s=Math.min(1,w/sw,h/sh),c=document.createElement('canvas');c.width=Math.round(sw*s);c.height=Math.round(sh*s);let g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(bmp,x,y,sw,sh,0,0,c.width,c.height);bmp.close();return c.toDataURL('image/jpeg',.72);
}
function dsImageField(name,label,value,kind){return '<fieldset class="imagefield" data-image="'+kind+'"><legend>'+esc(label)+'</legend><input type="hidden" name="'+name+'" value="'+(dsIsImage(value)?esc(value):'')+'"><img alt="'+esc(label)+'預覽" hidden><label>選擇圖片（JPG、PNG）<input type="file" accept="image/*"></label><p class="muted">'+(kind==='cover'?'建議橫式照片，至少 600×300。':'建議 A4 橫式，至少 1000×700；比例不同時會取中間部分。')+'圖片只存在這個瀏覽器，按儲存後生效。</p><button type="button" class="secondary" data-clear hidden>移除圖片</button><p role="status" data-note></p></fieldset>'}
function dsBindImages(changed=()=>{}){for(let box of app.querySelectorAll('[data-image]')){let v=box.querySelector('[type=hidden]'),file=box.querySelector('[type=file]'),img=box.querySelector('img'),clear=box.querySelector('[data-clear]'),note=box.querySelector('[data-note]');
 let show=()=>{img.hidden=clear.hidden=!v.value;if(v.value)img.src=v.value;else img.removeAttribute('src')};
 clear.onclick=()=>{v.value='';note.textContent='已移除，儲存後生效。';show();changed()};
 file.onchange=async()=>{if(!file.files[0])return;note.textContent='處理中…';try{v.value=await dsShrink(file.files[0],box.dataset.image);note.textContent='圖片已就緒，儲存後生效。';show();changed()}catch(e){note.textContent=e.message}file.value=''};show()}}
