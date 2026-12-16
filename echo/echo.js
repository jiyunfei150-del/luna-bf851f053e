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
  const res=await fetch('shelf.bin?v=pair3',{credentials:'omit',redirect:'error'});
  if(!res.ok)throw Error('unavailable');
  const b=new Uint8Array(await res.arrayBuffer()),aad=new TextEncoder().encode('echo-v1');
  const payload=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12),additionalData:aad},key,b.subarray(12));
  await start(JSON.parse(new TextDecoder().decode(payload)));
  $('gate').remove();$('app').hidden=false;
 }catch(err){
  $('hint').textContent=err.name==='OperationError'?'密钥不匹配，请使用这本图鉴的完整链接。':'图鉴暂时无法打开，请检查网络后重试。';
  $('retry').hidden=false;$('retry').onclick=()=>location.reload();
 }
}
async function start(data){
 const {game,ships}=data,viewer=$('view'),grid=$('items'),search=$('q');
 const norm=x=>x.toLowerCase().normalize('NFKC').replace(/[\s·\-_.（）()]/g,'');
 document.title=game+' · 角色图鉴';document.querySelector('#app header h1').textContent=game;
 const all=[],byId=new Map(),owners=new Map();
 for(const s of ships){
  s.text=norm([s.name,s.alias,s.py,s.abbr,s.en,s.country,s.hull,s.rarity,s.cv,s.proto,...s.costumes].join(' '));
  for(const o of s.outfits){
   o.text=norm([o.kind,o.kind==='卡面'?'卡牌':'立绘',o.light?'轻装 外服轻装':''].join(' '));
   all.push(o);byId.set(o.id,o);owners.set(o.id,s);
  }
 }
 const owner=o=>owners.get(o.id),names=o=>o.light?'轻装·国际服':o.kind==='立绘'?'图鉴立绘':o.kind==='原画'?'角色原画':o.kind==='卡面'?'角色卡面':o.kind+'官网';
 function counterpart(s,o){
  const light=s.outfits.find(v=>v.light);
  return o.light?s.outfits.find(v=>v.kind==='国服'):light;
 }
 const downloads=await makeDownloads(data,all,owner);
 
 function display(img,o,small=true,done=()=>{}){
  
  const oRole=owner(o),card=oRole.outfits.find(x=>x.kind==='卡面');
  const backup=oRole.outfits.find(x=>x.save);
  const useCard=img.classList.contains('cardshot');
  const primary=small&&useCard?card.pic:o.pic;
  const stored=downloads.path(primary);
  const paths=small?[...new Set([stored!==primary?stored:null,useCard?card.pic:o.light?o.pic:o.thumb,downloads.path(o.pic),o.pic,!o.light&&backup?.thumb].filter(Boolean))]:[...new Set([stored,o.pic])];
  if(img.id==='cover'&&o!==backup&&backup)paths.push(downloads.path(backup.pic));
  let i=0;
  if(small&&img.classList.contains('cardshot')&&o.kind!=='卡面')img.addEventListener('error',()=>img.classList.add('fit'),{once:true});
  img.loading=small?'lazy':'eager';img.referrerPolicy='no-referrer';img.decoding='async';
  img.alt=owner(o).name+' · '+names(o);
  img.onerror=()=>{
   if(++i<paths.length)img.src=paths[i];
   else{img.onerror=null;img.removeAttribute('src');done(false)}
  };
  img.onload=()=>done(true,img.src);img.src=paths[0];
 }
 const read=k=>{try{return JSON.parse(localStorage.getItem('echo.1.'+k)||'[]').map(id=>byId.get(id)).filter(Boolean)}catch{return[]}};
 const save=(k,items)=>{try{localStorage.setItem('echo.1.'+k,JSON.stringify(items.map(o=>o.id)))}catch{}};
 const likes=new Set(read('likes'));let recent=read('recent');
 const blank=()=>({kind:'全部',type:'不限',country:'全部',hull:'全部'});
 let filters=blank(),edit,tab='ships',faces=[],flat=[],count=0,seq=[],pos=0,featured=0,dirty=false,limit=24;
 const tabs={ships:'角色图鉴',all:'全部立绘',saved:'我的收藏',recent:'最近浏览'};
 const pick=(o,f)=>{
  const s=owner(o);
  return (f.kind==='全部'||(f.kind==='轻装'?o.light:f.kind==='官网'?o.save:o.kind===f.kind))&&(f.type==='不限'||s.rarity===f.type)&&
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
    if(root==='pills')render();else refreshSheet();
   };
   line.append(b);
  }
  $(root).append(line);
 }
 options('pills','kind','图源',['全部','立绘','原画','轻装','卡面','国服','繁中','国际服']);
 options('pills','type','稀有度',['不限','MR','UR','SSR','SR','R']);
 for(const [k,label] of [['country','阵营'],['hull','定位']])options('selects',k,label,['全部',...new Set(ships.map(s=>s[k]))]);
 function refreshSheet(){
  marks($('selects'),edit);$('apply').textContent='查看 '+matches(edit).length+' 幅立绘';
 }
 $('refine').onclick=()=>{edit={...filters};refreshSheet();$('filters').showModal()};
 $('resetMore').onclick=()=>{edit={...edit,country:'全部',hull:'全部'};refreshSheet()};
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
 $('description').textContent=game+' · '+ships.length+' 位角色，'+all.length.toLocaleString()+' 条图片记录。点角色看不同版本，切到「立绘」可跨角色浏览。';
 for(const [name,href] of Object.entries(data.refs)){
  const link=el('a',name);link.href=href;link.rel='noreferrer noopener';link.target='_blank';$('references').append(link,'　');
 }
 $('references').append('作品权利归原权利人所有。');
 const stars=ships.slice(0,4);
 function feature(i){
  featured=i;const s=stars[i];display($('cover'),s.outfits.find(v=>v.kind==='立绘'),false);
  $('heroName').textContent=s.name;$('flag').textContent=game+'　/　精选';
  $('heroSub').textContent=[s.country,s.rarity,s.hull].join(' · ');
  [...$('dots').children].forEach((b,j)=>b.setAttribute('aria-current',String(i===j)));
 }
 stars.forEach((s,i)=>{const b=el('button');b.setAttribute('aria-label',s.name);b.onclick=()=>feature(i);$('dots').append(b)});
 $('hero').onclick=()=>{const a=stars[featured].outfits;open(a.find(o=>o.kind==='立绘')||a[0],a)};
 feature(0);
 function render(keep=0){
  const f=filters,more=[f.country,f.hull].filter(x=>x!=='全部'),active=more.length>0||f.type!=='不限'||f.kind!=='全部'||!!search.value.trim();
  $('feature').hidden=tab!=='ships'||active;
  $('editionNote').hidden=f.kind!=='轻装';
  for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-current',String(b.dataset.tab===tab));
  $('refine').classList.toggle('on',!!more.length);
  $('refine').lastChild.textContent=more.length?'筛选 '+more.length:'筛选';
  marks($('pills'),f);$('reset').hidden=!active;
  $('heading').textContent=more.length?more.join(' · '):tabs[tab];
  flat=matches(f);
  if(tab==='ships'){
   const map=new Map();
   for(const o of flat){const k=owner(o).id;if(!map.has(k))map.set(k,[]);map.get(k).push(o)}
   faces=[...map.values()];
  }else faces=flat.map(o=>[o]);
  $('count').textContent=(tab==='ships'?faces.length+' 位 · ':'')+flat.length.toLocaleString()+' 幅';
  $('mix').disabled=!flat.length;$('empty').hidden=!!flat.length;
  $('empty').querySelector('h3').textContent=active?'没有匹配的造型':tab==='saved'?'还没有收藏':'还没有浏览记录';
  $('empty').querySelector('p').textContent=active?'可以清空条件，或更换搜索词。':tab==='saved'?'点一下图片上的爱心，就能在这里找到它。':'刚看过的立绘会出现在这里。';
  $('back').textContent=active?'清空条件':'查看图鉴';$('back').onclick=()=>active?$('reset').click():go('ships');
  count=0;grid.replaceChildren();add(Math.max(24,keep));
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
   const list=faces[count],o=list[0],s=owner(o),group=tab==='ships',entry=el('article'),b=el('button',null,'card'),tile=el('span',null,'tile'),img=new Image();
   tile.append(img);if(group&&filters.kind==='全部'&&!o.light||o.kind==='卡面')img.className='cardshot';else img.className='fit';
   if(group&&list.some(v=>v.light)&&filters.kind==='全部')tile.append(el('span','有轻装','editionTag'));
   display(img,o,true,ok=>{if(!ok)tile.append(el('small','点击重试'))});
   tile.append(el('em',group?s.rarity+' · '+s.hull:names(o)));
   b.append(tile,el('b',s.name),el('small',group?[s.name===s.en?'':s.en,list.length+' 幅'].filter(Boolean).join(' · '):[s.rarity,names(o)].join(' · ')));
   b.onclick=()=>open(group&&filters.kind==='全部'?(list.find(v=>v.kind==='立绘')||o):o,group&&filters.kind!=='轻装'?list:flat);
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
 let audio=null;
 function stopAudio(){if(audio){audio.onended=null;audio.pause();audio.removeAttribute('src');audio=null}$('listen').textContent='试听'}
 const zoomIn=el('button','全屏'),zoomOut=el('button','退出全屏');zoomOut.id='unfocus';
 viewer.querySelector('.links').append(zoomIn);viewer.append(zoomOut);
 zoomIn.onclick=()=>{resetView();viewer.classList.add('focus')};
 zoomOut.onclick=()=>{resetView();viewer.classList.remove('focus')};
 let current=null;
 function show(o=seq[pos]){
  current=o;
  const s=owner(o),other=counterpart(s,o);resetView();
  $('edition').hidden=!other;
  $('edition').textContent=o.light?'看国服':'看轻装';
  $('edition').onclick=()=>{
   if(!other)return;
   const target=seq.indexOf(other);
   if(target>=0)pos=target;
   show(other);
  };
  recent=[o,...recent.filter(v=>v!==o)].slice(0,120);save('recent',recent);
  if(tab==='recent')dirty=true;
  $('title').textContent=s.name+' · '+names(o);
  $('sub').textContent=[s.name===s.en?'':s.en,s.proto||s.hull,s.cv?'CV '+s.cv:'',s.rarity].filter(Boolean).join(' · ');
  $('position').textContent=(pos+1)+' / '+seq.length;
  $('prev').disabled=$('next').disabled=seq.length<2;mark($('like'),o);
  $('original').href=o.pic;$('source').href=o.source;
  stopAudio();$('listen').hidden=!s.audio;
  $('listen').onclick=async()=>{
   if(audio){stopAudio();return}
   const instance=audio=new Audio(downloads.path(s.audio));instance.onended=stopAudio;
   try{await instance.play();if(audio===instance)$('listen').textContent='暂停'}
   catch{if(instance===audio){stopAudio();$('listen').textContent='重试'}}
  };
  const dl=$('save');dl.hidden=!o.save;dl.disabled=false;dl.textContent='下载';
  dl.onclick=async()=>{
   dl.disabled=true;dl.textContent='准备中';
   try{
    const r=await fetch(downloads.path(o.pic),{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
    if(!r.ok)throw Error();const blob=await r.blob();
    if(!blob.type.startsWith('image/')||!viewer.open||current!==o)return;
    const a=el('a');a.href=URL.createObjectURL(blob);a.download=s.name+'-'+(o.light?'轻装-国际服':o.kind)+'.'+(blob.type.split('/')[1]||'png');
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   }catch{if(current===o)dl.textContent='重试下载'}
   finally{if(current===o){dl.disabled=false;if(dl.textContent==='准备中')dl.textContent='下载'}}
  };
  const img=new Image();img.id='art';img.draggable=false;img.fetchPriority='high';
  $('art').replaceWith(img);$('notice').hidden=false;$('notice').textContent='正在打开静图…';
  display(img,o,false,(ok,url)=>{
   if(!img.isConnected)return;
   $('notice').hidden=ok;
   if(ok)$('original').href=url.startsWith('https:')?url:o.pic;
   else $('notice').textContent='图源暂时不可用，请点「资料」查看来源页。';
  });
  const strip=$('strip');strip.replaceChildren();
  $('wardrobe').hidden=!s.costumes.length;
  $('wardrobe').textContent='服装目录 · '+s.costumes.length;
  $('wardrobe').onclick=()=>{
   $('outfitTitle').textContent=s.name+' · 服装目录';
   $('costumes').replaceChildren(...s.costumes.map(n=>el('li',n)));$('outfits').showModal();
  };
  $('compare').onclick=()=>compare(s,o);
  const from=Math.max(0,Math.min(seq.length-13,pos-6));
  for(let i=from;i<Math.min(from+13,seq.length);i++){
   const item=i===pos?o:seq[i],btn=el('button'),mini=new Image();display(mini,item);mini.loading='eager';
   btn.append(mini,el('span',filters.kind==='轻装'||owner(item).id!==s.id?owner(item).name:item.light?'轻装':item.kind));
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
  const pair=(o.light||o.kind==='国服')&&counterpart(s,o);
  left.value=o.id;right.value=(pair||list.find(p=>p.kind===(o.kind==='立绘'?'原画':'立绘'))||list.find(p=>p!==o)).id;
  $('compareTitle').textContent=s.name+' · 版本对比';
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
  stopAudio();viewer.classList.remove("focus");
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
 render();
}
unlock();
