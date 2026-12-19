'use strict';
const $=id=>document.getElementById(id);
const el=(tag,label,cls)=>{const e=document.createElement(tag);if(label!=null)e.textContent=label;if(cls)e.className=cls;return e};
const fhash=location.hash.slice(1);
addEventListener('hashchange',()=>location.reload());
async function unlock(){
 if(!/^[\w-]{43}$/.test(fhash))return;
 try{
  $('hint').textContent='正在打开图鉴…';
  const bytes=Uint8Array.from(atob(fhash.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);bytes.fill(0);
  const bytesOf=async file=>{
   const res=await fetch(file+'?rev=121901',{cache:'no-cache',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
   if(!res.ok)throw Error('unavailable');
   const b=new Uint8Array(await res.arrayBuffer()),additionalData=new TextEncoder().encode('jd163/'+file);
   return crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12),additionalData},key,b.subarray(12));
  };
  await start(JSON.parse(new TextDecoder().decode(await bytesOf('shelf.bin'))),bytesOf);
  $('gate').remove();$('app').hidden=false;
 }catch(err){
  $('hint').textContent=err.name==='OperationError'?'密钥不匹配，请使用这本图鉴的完整链接。':'图鉴暂时无法打开，请检查网络后重试。';
  $('retry').hidden=false;$('retry').onclick=()=>location.reload();
 }
}
async function start(data,bytesOf){
 const {game,ships}=data,viewer=$('view'),grid=$('items'),search=$('q');
 const norm=x=>x.toLowerCase().normalize('NFKC').replace(/[\s·\-_.（）()]/g,'');
 document.title=game+' · 角色图鉴';document.querySelector('#app header h1').textContent=game;
 const all=[],byId=new Map(),owners=new Map();
 for(const s of ships){
  s.text=norm([s.name,s.alias,s.country,s.hull,s.rarity,s.place].join(' '));
  for(const o of s.outfits){
   o.text=norm([o.kind,o.name,o.scene,'立绘',o.kind==='邀约'?'好感度 二级':o.kind==='晚装'?'三级':o.kind==='卸甲'?'四级':''].join(' '));
   all.push(o);byId.set(o.id,o);for(const legacy of o.aliases||[])byId.set(legacy,o);owners.set(o.id,s);
  }
 }
 const owner=o=>owners.get(o.id),names=o=>o.name;
 const urls=new Map(),tasks=new Map();
 async function resource(file){
  if(urls.has(file))return urls.get(file);
  if(!tasks.has(file))tasks.set(file,bytesOf(file).then(raw=>{
    const url=URL.createObjectURL(new Blob([raw],{type:new Uint8Array(raw)[0]===137?'image/png':'image/webp'}));urls.set(file,url);return url;
  }).finally(()=>tasks.delete(file)));
  return tasks.get(file);
 }
 const lazy=new IntersectionObserver(hits=>{for(const h of hits)if(h.isIntersecting){lazy.unobserve(h.target);h.target.begin?.()}},{rootMargin:'480px'});
 function display(img,o,small=true,done=()=>{}){
  const file=small?o.thumb:o.pic;
  img.dataset.for=file;img.alt=owner(o).name+' · '+names(o);img.decoding='async';
  img.removeAttribute('src');
  img.begin=async()=>{
   try{
    const url=await resource(file);
    if(img.dataset.for!==file)return;
    img.onload=()=>done(true,url);img.onerror=()=>done(false);img.src=url;
   }catch{if(img.dataset.for===file)done(false)}
  };
  if(small)lazy.observe(img);else img.begin();
 }
 setupDownloads(data,all,owner,bytesOf);
 const read=k=>{try{return JSON.parse(localStorage.getItem('jiangdong.163.'+k)||'[]').map(id=>byId.get(id)).filter(Boolean)}catch{return[]}};
 const save=(k,items)=>{try{localStorage.setItem('jiangdong.163.'+k,JSON.stringify(items.map(o=>o.id)))}catch{}};
 const likes=new Set(read('likes'));let recent=[...new Set(read('recent'))];
 const blank=()=>({group:'全部',kind:'全部',type:'不限',country:'全部',hull:'全部'});
 let filters=blank(),edit,tab='ships',faces=[],flat=[],count=0,seq=[],pos=0,featured=0,dirty=false,limit=24;
 const tabs={ships:'角色图鉴',all:'全部立绘',saved:'我的收藏',recent:'最近浏览'};
 const collections=['全部','衣装','皮肤','共浴','近景','私藏'];
 const shelf=o=>['试装','私藏'].includes(o.kind)?'私藏':['皮肤','动图','姿势'].includes(o.kind)?'皮肤':['共浴','近景'].includes(o.kind)?o.kind:'衣装';
 const detail=(o,k)=>k==='全部'||(k==='本期上新'?o.edition===121806:k==='侧身引蝶'?o.id===488||o.scene?.startsWith('侧身引蝶'):o.kind===k);
 const pick=(o,f)=>{
  const s=owner(o);
  return (f.group==='全部'||shelf(o)===f.group)&&detail(o,f.kind)&&(f.type==='不限'||s.rarity===f.type)&&
   (f.country==='全部'||s.country===f.country)&&(f.hull==='全部'||s.hull===f.hull);
 };
 const source=()=>tab==='saved'?[...likes].reverse():tab==='recent'?recent:ships.flatMap(s=>s.outfits);
 const matches=(f)=>{
  const terms=search.value.trim().split(/\s+/).map(norm).filter(Boolean);
  return source().filter(o=>pick(o,f)&&terms.every(t=>owner(o).text.includes(t)||o.text.includes(t)));
 };
 function marks(container,f){
  for(const b of container.querySelectorAll('[data-field]'))b.setAttribute('aria-pressed',String(f[b.dataset.field]===b.dataset.value));
 }
 function options(root,k,title,values){
  const line=el('div',null,'row');line.setAttribute('role','group');line.setAttribute('aria-label',title);line.append(el('span',title));
  for(const v of values){
   const b=el('button',v);b.type='button';b.dataset.field=k;b.dataset.value=v;
   b.onclick=()=>{
    const f=root==='pills'?filters:edit;
    f[k]=v===f[k]?values[0]:v;
    if(root==='pills'){f.kind='全部';render()}else refreshSheet();
   };
   line.append(b);
  }
  $(root).append(line);
 }
 options('pills','group','图集',collections);
 options('selects','type','稀有度',['不限',...new Set(ships.map(s=>s.rarity))]);
 options('selects','country','名册',['全部',...new Set(ships.map(s=>s.country))]);
 function dropdown(k,title,values){
  const line=el('label',title,'select-line'),select=el('select');
  select.id='by-'+k;select.setAttribute('aria-label',title);
  for(const v of values)select.add(new Option(v==='本期上新'?'九套焕新':v==='私藏'?'最新私藏':v,v));
  select.onchange=()=>{edit[k]=select.value;if(k==='kind'&&edit.kind!=='全部')edit.group='全部';refreshSheet()};
  line.append(select);$('selects').append(line);
 }
 dropdown('kind','细分专题',['全部','私藏','试装','本期上新','侧身引蝶',...new Set(all.map(o=>o.kind).filter(v=>v!=='试装'&&v!=='私藏'))]);
 dropdown('hull','角色身份',['全部',...new Set(ships.map(s=>s.hull))]);
 function refreshSheet(){
  $('by-kind').value=edit.kind;$('by-hull').value=edit.hull;marks($('selects'),edit);$('apply').textContent='查看 '+matches(edit).length+' 幅立绘';
 }
 $('refine').onclick=()=>{edit={...filters};refreshSheet();$('filters').showModal()};
 $('resetMore').onclick=()=>{edit=blank();refreshSheet()};
 $('apply').onclick=e=>{e.preventDefault();filters=edit;$('filters').close();render()};
 $('filters').onclick=e=>{if(e.target===$('filters'))$('filters').close()};
 function go(t){tab=t;filters=blank();search.value='';render();window.scrollTo(0,0)}
 for(const b of document.querySelectorAll('nav button'))b.onclick=()=>go(b.dataset.tab);
 $('reset').onclick=()=>{filters=blank();search.value='';render()};
 $('mix').onclick=()=>{if(flat.length)open(flat[Math.floor(Math.random()*flat.length)],flat)};
 $('more').onclick=()=>add(24);search.oninput=()=>render();
 search.onkeydown=e=>{if(e.key==='Enter')search.blur()};
 $('closeVault').onclick=()=>location.replace(location.pathname);
 $('about').onclick=()=>$('credits').showModal();$('dismiss').onclick=()=>$('credits').close();
 $('description').textContent=game+' · '+ships.length+' 位角色，'+all.length+' 幅立绘。';
 const first=byId.get(358),lead=owner(first);
 const stars=[lead,...ships.filter(s=>s!==lead&&s.outfits.some(o=>o.featured))],best=s=>s===lead?first:s.outfits.find(o=>o.featured);
 function feature(i){
  featured=i;const s=stars[i];const cover=$('cover'),look=best(s);
  cover.style.objectPosition=['50% 26%','50% 15%','48% 15%','50% 8%','50% 8%'][i];
  display(cover,look,true,ok=>{
   if(ok&&look===first&&featured===i&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!navigator.connection?.saveData){
    resource(look.pic).then(url=>{const next=new Image();next.onload=()=>{if(featured===i&&cover.dataset.for===look.thumb){cover.onload=null;cover.src=url}};next.src=url}).catch(()=>{});
   }
  });
  $('heroName').textContent=s.name;$('flag').textContent=s===lead?'传说　·　动态皮肤':'江东绮影　·　'+best(s).kind;
  $('heroSub').textContent=best(s).name;
  [...$('dots').children].forEach((b,j)=>b.setAttribute('aria-current',String(i===j)));
 }
 stars.forEach((s,i)=>{const b=el('button');b.setAttribute('aria-label',s.name);b.onclick=()=>feature(i);$('dots').append(b)});
 $('hero').onclick=()=>{const a=stars[featured].outfits;open(best(stars[featured]),a)};
 feature(0);
 function render(keep=0){
  const f=filters,more=[f.kind==='本期上新'?'九套焕新':f.kind==='私藏'?'最新私藏':f.kind,f.type,f.country,f.hull].filter(x=>x!=='全部'&&x!=='不限'),active=more.length>0||f.group!=='全部'||!!search.value.trim();
  $('feature').hidden=tab!=='ships'||active;

  for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-current',String(b.dataset.tab===tab));
  $('refine').classList.toggle('on',!!more.length);
  $('refine').lastChild.textContent=more.length?'筛选 '+more.length:'筛选';
  marks($('pills'),f);$('reset').hidden=!active;
  $('heading').textContent=more.length?more.join(' · '):tabs[tab];
  flat=matches(f);
  if(tab==='ships'){
   const map=new Map();
   for(const o of flat){const k=owner(o).id;if(!map.has(k))map.set(k,[]);map.get(k).push(o)}
   faces=[...map.values()];if(!active)faces.sort((a,b)=>Number(owner(b[0])===lead)-Number(owner(a[0])===lead));
  }else faces=flat.map(o=>[o]);
  $('count').textContent=(tab==='ships'?faces.length+' 位 · ':'')+flat.length.toLocaleString()+' 幅';
  $('mix').disabled=!flat.length;$('empty').hidden=!!flat.length;
  $('empty').querySelector('h3').textContent=active?'没有匹配的造型':tab==='saved'?'还没有收藏':'还没有浏览记录';
  $('empty').querySelector('p').textContent=active?'可以清空条件，或更换搜索词。':tab==='saved'?'点一下图片上的爱心，就能在这里找到它。':'刚看过的立绘会出现在这里。';
  $('back').textContent=active?'清空条件':'查看图鉴';$('back').onclick=()=>active?$('reset').click():go('ships');
  for(const old of grid.querySelectorAll("img"))lazy.unobserve(old);count=0;grid.replaceChildren();add(Math.max(24,keep));
 }
 function mark(b,o){b.setAttribute('aria-pressed',String(likes.has(o)));b.setAttribute('aria-label',likes.has(o)?'取消收藏':'收藏当前立绘')}
 function toggle(o){
  if(likes.has(o))likes.delete(o);else likes.add(o);
  save('likes',[...likes]);for(const b of grid.querySelectorAll('.fav'))if(+b.dataset.id===o.id)mark(b,o);
  if(viewer.open)mark($('like'),o);
  if(tab==='saved'){if(viewer.open)dirty=true;else render(count)}
 }
 function add(n){
  limit=Math.min(faces.length,count+n);
  for(;count<limit;count++){
   const list=faces[count],group=tab==='ships',o=group&&list.includes(first)?first:list[0],s=owner(o),entry=el('article'),b=el('button',null,'card'),tile=el('span',null,'tile'),img=new Image();
   tile.append(img);img.className=group?'cardshot':'fit';
   display(img,o,true,ok=>{if(!ok)tile.append(el('small','点击重试'))});
   tile.append(el('em',group?s.rarity:o.kind));
   b.append(tile,el('b',s.name),el('small',group?s.hull+' · '+list.length+' 幅':names(o)));
   b.onclick=()=>open(o,group?list:flat);
   const fav=el('button',null,'fav');fav.innerHTML='<svg><use href="#heart"/></svg>';fav.dataset.id=o.id;mark(fav,o);fav.onclick=()=>toggle(o);
   entry.append(b,fav);grid.append(entry);
  }
  $('more').hidden=count>=faces.length;$('more').textContent='查看更多　'+count+' / '+faces.length;
 }
 const stage=$('stage'),points=new Map();
 let zoom=1,x=0,y=0,startPoint=null,pinch=null,tap=0;
 function transform(){
  const lim=(v,w)=>Math.max(-w,Math.min(w,v));
  x=lim(x,(zoom-1)*stage.clientWidth/2);y=lim(y,(zoom-1)*stage.clientHeight/2);
  $('art').style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')';
 }
 function resetView(){zoom=1;x=y=0;pinch=startPoint=null;points.clear();tap=0;transform()}
 function open(o,list){seq=list;pos=seq.indexOf(o);viewer.showModal();show()}
 function step(n){if(seq.length>1){pos=(pos+n+seq.length)%seq.length;show()}}
 const zoomIn=el('button','全屏'),zoomOut=el('button','退出全屏');zoomOut.id='unfocus';
 viewer.querySelector('.links').append(zoomIn);viewer.append(zoomOut);
 zoomIn.onclick=()=>{resetView();viewer.classList.add('focus');if(current?.kind==='近景'){zoom=1.28;y=stage.clientHeight*.11;transform()}};
 zoomOut.onclick=()=>{resetView();viewer.classList.remove('focus')};
 let current=null;
 function show(o=seq[pos]){
  current=o;
  const s=owner(o);resetView();
  recent=[o,...recent.filter(v=>v!==o)].slice(0,120);save('recent',recent);
  if(tab==='recent')dirty=true;
  $('title').textContent=s.name+' · '+names(o);
  $('sub').textContent=[s.rarity,s.hull,o.kind,o.kind==='动图'?'8 秒循环':o.width+' × '+o.height].join(' · ');
  $('position').textContent=(pos+1)+' / '+seq.length;
  $('prev').disabled=$('next').disabled=seq.length<2;mark($('like'),o);
  $('original').removeAttribute('href');
  const dl=$('save');dl.hidden=false;dl.disabled=true;dl.textContent='下载';
  dl.onclick=async()=>{const a=el('a');a.href=await resource(o.pic);a.download=s.name+'-'+o.name+(o.format==='png'?'.png':'.webp');a.click()};
  const img=new Image();img.id='art';img.draggable=false;img.fetchPriority='high';
  $('art').replaceWith(img);$('notice').hidden=false;$('notice').textContent=o.kind==='动图'?'正在打开 8 秒动画…':'正在打开静图…';
  display(img,o,false,(ok,url)=>{
   if(!img.isConnected)return;
   $('notice').hidden=ok;
   if(ok){$('original').href=url;dl.disabled=false;
    if(o.kind==='近景'&&(o.edition||0)<172&&current===o&&zoom===1){zoom=1.28;y=stage.clientHeight*.11;transform()}
   }
   else $('notice').textContent='读取失败，请检查网络并重新打开。';
  });
  const strip=$('strip');for(const old of strip.querySelectorAll('img'))lazy.unobserve(old);strip.replaceChildren();
  $('wardrobe').hidden=s.outfits.length<2;
  $('wardrobe').textContent='衣装与姿势 · '+s.outfits.length;
  $('wardrobe').onclick=()=>{
   $('outfitTitle').textContent=s.name+' · 衣装与姿势';
   $('costumes').replaceChildren(...s.outfits.map(p=>{const li=el('li'),b=el('button',p.kind+'　'+p.name);b.onclick=()=>{$('outfits').close();seq=s.outfits;pos=seq.indexOf(p);show()};li.append(b);return li}));$('outfits').showModal();
  };
  $('compare').hidden=s.outfits.length<2;$('compare').onclick=()=>compare(s,o);
  const from=Math.max(0,Math.min(seq.length-13,pos-6));
  for(let i=from;i<Math.min(from+13,seq.length);i++){
   const item=i===pos?o:seq[i],btn=el('button'),mini=new Image();display(mini,item);mini.loading='eager';
   btn.append(mini,el('span',owner(item).id!==s.id?owner(item).name:item.name));
   btn.setAttribute('aria-current',String(pos===i));btn.title=owner(item).name+' · '+names(item);
   btn.onclick=()=>{pos=i;show()};strip.append(btn);
  }
  const selected=strip.querySelector('[aria-current=true]');
  strip.scrollLeft=selected.offsetLeft-strip.offsetLeft+(selected.clientWidth-strip.clientWidth)/2;
 }
 const compareBox=$('compareView'),left=$('leftSelect'),right=$('rightSelect'),split=$('compareStage').querySelector('input');
 $('outfitClose').onclick=()=>$('outfits').close();$('compareClose').onclick=()=>compareBox.close();
 compareBox.onclose=()=>{for(const id of ['leftImg','rightImg']){$(id).removeAttribute('src')}};
 split.oninput=()=>$('compareStage').style.setProperty('--cut',split.value+'%');
 function compare(s,o){
  const list=s.outfits;
  for(const sel of [left,right])sel.replaceChildren(...list.map(p=>new Option(names(p),p.id)));
  left.value=o.id;right.value=(list.find(p=>p!==o&&p.scene&&p.scene===o.scene)||list.find(p=>p!==o)).id;
  $('compareTitle').textContent=s.name+' · 立绘对比';
  const stage=$('compareStage'),toggle=$('compareMode');
  function describe(){
   const pair=stage.classList.contains('paired');
   toggle.textContent=pair?'滑动对比':'并排看图';
   $('compareInfo').textContent=pair?'按所选顺序显示两张完整图，点名称可换版本。':'拖动分隔线看差别，点版本名称可更换图片。';
  }
  toggle.onclick=()=>{stage.classList.toggle('paired');describe()};
  stage.classList.add('paired');
  function draw(){
   describe();
   for(const [id,sel,other] of [['leftImg',left,right],['rightImg',right,left]]){
    for(const option of sel.options)option.disabled=option.value===other.value;
    const img=new Image();img.id=id;img.draggable=false;$(id).replaceWith(img);
    display(img,byId.get(+sel.value),false,ok=>{if(!ok&&img.isConnected&&compareBox.open)$('compareInfo').textContent='图片暂时无法打开，请换一个版本。'});
   }
  }
  left.onchange=right.onchange=draw;
  $('swap').onclick=()=>{[left.value,right.value]=[right.value,left.value];draw()};
  split.value=50;split.oninput();compareBox.showModal();draw();
 }
 $('like').onclick=()=>toggle(current);$('exit').onclick=()=>viewer.close();
 $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
 viewer.onclose=()=>{
  viewer.classList.remove("focus");
  const img=new Image();img.id='art';$('art').replaceWith(img);$('strip').replaceChildren();
  if(dirty){dirty=false;render(count)}
 };
 addEventListener('keydown',e=>{if(viewer.open&&!compareBox.open&&!$('outfits').open){if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}});
 function distance(){const [a,b]=[...points.values()];return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
 stage.onpointerdown=e=>{
  if(e.button!==0)return;
  stage.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(points.size===1)startPoint={x:e.clientX,y:e.clientY,ox:x,oy:y};
  if(points.size===2){pinch={d:distance(),z:zoom};startPoint=null}
 };
 stage.onpointermove=e=>{
  if(!points.has(e.pointerId))return;
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(points.size>=2&&pinch)zoom=Math.min(5,Math.max(1,pinch.z*distance()/pinch.d));
  else if(startPoint&&zoom>1){x=startPoint.ox+e.clientX-startPoint.x;y=startPoint.oy+e.clientY-startPoint.y}
  transform();
 };
 stage.onpointerup=e=>{
  points.delete(e.pointerId);
  if(points.size||!startPoint)return;
  const dx=e.clientX-startPoint.x,dy=e.clientY-startPoint.y;startPoint=null;
  if(zoom===1&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.25)step(dx<0?1:-1);
  else if(Math.hypot(dx,dy)<10){
   const now=Date.now();
   if(now-tap<320){
    const r=stage.getBoundingClientRect();zoom=zoom>1?1:2.3;
    x=(r.left+r.width/2-e.clientX)*(zoom-1);y=(r.top+r.height/2-e.clientY)*(zoom-1);transform();tap=0;
   }else tap=now;
  }
 };
 stage.onpointercancel=()=>{points.clear();startPoint=pinch=null};
 if(new URLSearchParams(location.search).get('album')==='butterflies'){tab='all';filters.group='共浴';filters.kind='侧身引蝶'}
 if(new URLSearchParams(location.search).get('album')==='suyuan'){tab='all';search.value='苏鸢'}
 if(new URLSearchParams(location.search).get('album')==='jade1218'){tab='all';filters.group='私藏';filters.kind='私藏'}
 if(new URLSearchParams(location.search).get('album')==='try1218'){tab='all';filters.group='私藏';filters.kind='试装'}
 if(new URLSearchParams(location.search).get('album')==='new179'){tab='all';filters.kind='本期上新'}
 if(new URLSearchParams(location.search).get('album')==='springyuan'){tab='all';search.value='苏鸢 春庭'}
 render();
}
unlock();


// Plain ZIP export is generated only on the reader's device.
function setupDownloads(data,all,owner,bytesOf){
 const name='jiangdong-121901-v1';
 const files=['./','index.html','atlas.css?v=121901','atlas.js?v=121901','shelf.bin','folio.bin',...all.flatMap(o=>[o.pic,o.thumb])].map(f=>f.endsWith('.bin')?f+'?rev=121901':f);
 let busy=false,last;
 const readable=n=>(n/1048576).toFixed(1)+' MB';
 $('offlineInfo').textContent=data.ships.length+' 位角色 · '+all.length+' 幅高清图和缩略图，约 '+readable(data.size);
 $('zipInfo').textContent='按角色分文件夹，约 '+readable(all.reduce((n,o)=>n+o.size,0));
 const worker='serviceWorker' in navigator&&location.protocol!=='file:'?navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>null):Promise.resolve(null);
 const disable=flag=>{busy=flag;for(const id of ['cacheAll','forget','zipBuild','htmlBuild'])$(id).disabled=flag};
 $('downloadAll').onclick=async()=>{
  $('bulk').showModal();
  if(!('caches' in window)||!await worker){$('cacheAll').hidden=true;$('bulkState').textContent='此浏览器暂不支持离线缓存，可下载 ZIP。';return}
  $('forget').hidden=!await caches.has(name);
 };
 $('bulkClose').onclick=()=>$('bulk').close();
 $('forget').onclick=async()=>{await caches.delete(name);$('forget').hidden=true;$('bulkState').textContent='本册离线缓存已清除。';$('meter').value=0};
 $('cacheAll').onclick=async()=>{
  if(busy)return;disable(true);
  try{
   await navigator.serviceWorker.ready;
   const cache=await caches.open(name);let n=0;const pending=files.slice();
   const update=()=>{$('meter').value=n/files.length;$('bulkState').textContent='已缓存 '+n+' / '+files.length};
   update();let failures=0;
   await Promise.all(Array.from({length:4},async()=>{while(pending.length){
    const f=pending.pop();try{
    if(!await cache.match(f)){const r=await fetch(f,{credentials:'omit'});if(!r.ok)throw Error();await cache.put(f,r)}
    n++;update()}catch{failures++}
   }}));if(failures)throw Error();
   $('bulkState').textContent='已可离线查看。请保留带密钥的完整链接。';
  }catch{$('bulkState').textContent='缓存未完成，请检查网络和剩余空间后重试。'}
  finally{$('forget').hidden=false;disable(false)}
 };
 let htmlUrl=null;
 const htmlButton=$('htmlBuild'),htmlSave=$('htmlSave'),htmlState=$('htmlState');
 function b64(bytes){
  let out='';
  for(let i=0;i<bytes.length;i+=24576)out+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
  return out;
 }
 htmlButton.onclick=async()=>{
   if(busy)return;
   if(htmlUrl){htmlSave.click();return}
   disable(true);htmlButton.textContent='正在准备…';
   htmlState.textContent='正在载入离线模板…';
   try{
     const [before,after]=JSON.parse(new TextDecoder().decode(await bytesOf('folio.bin')));
     const files=all.flatMap(o=>[o.pic,o.thumb]),items=Array(files.length);
     let next=0,finished=0;
     const worker=async()=>{
       while(next<files.length){
         const i=next++,f=files[i],b=new Uint8Array(await bytesOf(f));
         const piece='<script>raw['+JSON.stringify(f)+']=\"'+b64(b)+'\";<\/script>';
         items[i]=new Blob([piece]);
         htmlState.textContent='正在打包 '+Math.floor(++finished/2)+' / '+all.length+' 幅高清图';
       }
     };
     const outcomes=await Promise.allSettled([worker(),worker(),worker(),worker()]);
     if(outcomes.some(r=>r.status!=='fulfilled'))throw Error('unavailable');
     const html=new Blob([before,...items,after],{type:'text/html;charset=utf-8'});
     htmlUrl=URL.createObjectURL(html);htmlSave.href=htmlUrl;
     htmlButton.textContent='保存 HTML 到设备';
     htmlState.textContent='已就绪 · '+all.length+' 幅 · '+readable(html.size)+'。若浏览器没有自动下载，请点上方保存。';
     htmlSave.click();
   }catch{
     htmlButton.textContent='重试下载 HTML';
     htmlState.textContent='部分文件暂时没能读取，请保持网络连接并重试。';
   }finally{disable(false)}
 };
 if(new URLSearchParams(location.search).get('download')==='html'){
   setTimeout(()=>{$('downloadAll').click();htmlButton.click()},0);
 }
 const table=Uint32Array.from({length:256},(_,v)=>{for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xedb88320:0);return v});
 const crc=b=>{let c=-1;for(const n of b)c=(c>>>8)^table[(c^n)&255];return (c^-1)>>>0};
 const pack=(...items)=>{const a=[];for(const [n,size] of items)for(let j=0;j<size;j++)a.push((n>>>(j*8))&255);return Uint8Array.from(a)};
 const u=n=>[n,2],d=n=>[n,4];
 $('zipBuild').onclick=async()=>{
  if(busy)return;disable(true);
  try{
   $('zipSave').hidden=true;if(last)URL.revokeObjectURL(last);
   const parts=[],headers=[],encoder=new TextEncoder();let offset=0,count=0,cd=0;
   for(const o of all){
    $('zipState').textContent='准备高清图 '+(++count)+' / '+all.length;
    const b=new Uint8Array(await bytesOf(o.pic)),file=encoder.encode(owner(o).name+'/'+String(o.id).padStart(3,'0')+'-'+o.name+(o.format==='png'?'.png':'.webp'));
    const common=[u(20),u(2048),u(0),u(0),u(0x5d91),d(crc(b)),d(b.length),d(b.length),u(file.length),u(0)];
    const head=pack(d(0x04034b50),...common),catalog=pack(d(0x02014b50),u(20),...common,u(0),u(0),u(0),d(0),d(offset));
    parts.push(head,file,b);headers.push(catalog,file);cd+=catalog.length+file.length;offset+=head.length+file.length+b.length;
   }
   const end=pack(d(0x06054b50),u(0),u(0),u(count),u(count),d(cd),d(offset),u(0));
   last=URL.createObjectURL(new Blob([...parts,...headers,end],{type:'application/zip'}));
   $('zipSave').download='江东绮影-全员高清图.zip';$('zipSave').href=last;$('zipSave').hidden=false;
   $('zipState').textContent='已备好 '+count+' 幅图。';
  }catch{$('zipState').textContent='下载中断，请检查网络后重试。'}finally{disable(false)}
 };
}
