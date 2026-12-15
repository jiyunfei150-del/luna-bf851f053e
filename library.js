'use strict';
function startLibrary(data,pull){
const $=id=>document.getElementById(id),rows=data.rows,keys=Object.keys(rows),icon=i=>'<svg aria-hidden="true"><use href="#'+i+'"></use></svg>';
const read=(key,def)=>{try{return JSON.parse(localStorage.getItem('vault.bf851f053e.'+key))??def}catch{return def}};
const save=(key,v)=>{try{localStorage.setItem('vault.bf851f053e.'+key,JSON.stringify(v));return true}catch{return false}};
const thumbs=new Map(),pending=new Map();
function imageType(bytes){return bytes[0]===137?'image/png':'image/webp'}
async function imageURL(id,signal){
 const bytes=await pull(id,signal);
 return URL.createObjectURL(new Blob([bytes],{type:imageType(bytes)}));
}
const watch=new IntersectionObserver(entries=>{
 for(const ent of entries){
  if(!ent.isIntersecting)continue;
  const img=ent.target;watch.unobserve(img);fetchPreview(img,img.dataset.asset);
 }
},{rootMargin:'200px'});
function fetchPreview(img,id){
 if(!id)return;
 let job=pending.get(id);
 if(!job){
  job=thumbs.has(id)?Promise.resolve(thumbs.get(id)):imageURL(id).then(url=>{thumbs.set(id,url);return url});
  pending.set(id,job);job.finally(()=>pending.delete(id)).catch(()=>{});
 }
 job.then(url=>{if(img.dataset.asset===id)img.src=url}).catch(()=>{img.dataset.error='';img.alt='轻点查看大图'});
}
function previewInto(img,k,large=false,immediate=false){
 img.dataset.asset=rows[k][large?7:6];img.removeAttribute('src');
 if(immediate)fetchPreview(img,img.dataset.asset);
 else watch.observe(img);
}
function disconnect(el){for(const i of el.querySelectorAll('img'))watch.unobserve(i)}
const ident=id=>(rows[id][13]||rows[id][7])+'-'+keys.indexOf(id);
const idsToKeys=new Map(keys.map(k=>[ident(k),k]));
const opaque=k=>rows[k]?ident(k):'';
const cryptoRead=(k,d)=>{const a=read(k,d);return Array.isArray(a)?a.map(x=>idsToKeys.get(x)).filter(Boolean):idsToKeys.get(a)||''};
const cryptoWrite=(k,a)=>save(k,Array.isArray(a)?a.map(opaque):opaque(a));
let engine;
function runtime(){
 if(!engine)engine=new Promise((resolve,reject)=>{
  const tag=document.createElement('script');tag.src='runtime.js';
  tag.onload=resolve;tag.onerror=()=>{engine=null;reject(Error('runtime'))};document.head.append(tag);
 });
 return engine;
}
const screen=$('screen'),bar=$('statusBar'),controls=$('tools'),modes=$('actions'),toggle=$('toggle');
let context,renderer,model,frame=0,tickTime=0,nowAt=0,running=true,loading=null,stillJob;
let motionLoad=null;
function clearMovie(){
 motionLoad?.abort();motionLoad=null;
 cancelAnimationFrame(frame);frame=0;tickTime=0;nowAt=0;
 if(model){model.atlas.dispose();model=null}
 controls.hidden=true;stage.dataset.mode='still';
}
function release(){
 $('downloadButton').disabled=true;
 loading?.abort();loading=null;clearMovie();stillJob=null;
 if(originalURL)URL.revokeObjectURL(originalURL);originalURL='';
 $('save').removeAttribute('href');$('save').hidden=true;
 bar.hidden=true;photo.removeAttribute('src');delete photo.dataset.asset;
}
function status(text){bar.textContent=text;bar.hidden=!text}
function play(v){running=v;toggle.textContent=v?'暂停':'继续';toggle.setAttribute('aria-label',v?'暂停播放':'继续播放');tickTime=0}
function updatePose(m,t){
 m.body.setToSetupPose();m.action.apply(m.body,0,t,false,null,1,spine.MixBlend.setup,spine.MixDirection.mixIn);
 m.body.updateWorldTransform();
}
function framing(box,w,h,head,close,scene){
 let [cx,cy,bw,bh]=box;
 let scale=Math.min(w/bw,h/bh)*.955;
 if(close){
  // Many closeUp tracks reuse idle poses; use a separate camera.
  scale*=head?2.22:1.8;
  const [fx,fy]=head||[cx,cy+bh*.21];
  cx=fx;cy=fy-Math.min(.14*h/scale,.17*bh);
 }else if(scene)scale*=.9;
 return {cx,cy,scale};
}
function chooseAction(n){
 const m=model;
 m.action=m.acts[n]||m.acts[0];nowAt=0;play(true);
 let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
 for(let i=0;i<8;i++){
  updatePose(m,m.action.duration*i/8);const r=m.body.getBoundsRect();
  if(!Number.isFinite(r.x+r.y+r.width+r.height))continue;
  left=Math.min(left,r.x);bottom=Math.min(bottom,r.y);right=Math.max(right,r.x+r.width);top=Math.max(top,r.y+r.height);
 }
 if(!(top>bottom&&right>left))throw Error('bounds');
 m.box=[(left+right)/2,(top+bottom)/2,right-left,top-bottom];
 m.close=m.action.name==='closeUp'||m.action.name==='coseUp';
 if(m.fit&&(m.close||m.action.name==='idle'))m.box=m.fit;
 if(m.onChange)m.onChange();
}
function paint(t){
 if(!model)return;
 try{
  const w=screen.clientWidth,h=screen.clientHeight;
  if(w&&h&&!document.hidden){
   if(tickTime&&running)nowAt=(nowAt+Math.min((t-tickTime)/1000,.1)*Number($('rate').value))%model.action.duration;
   const dpr=Math.min(4,(window.devicePixelRatio||1)*Math.min(z,2.5),3200/Math.max(w,h));
   const W=Math.round(w*dpr),H=Math.round(h*dpr),changed=screen.width!==W||screen.height!==H;
   if(changed){screen.width=W;screen.height=H}
   if(running||changed||!tickTime){
    const {cx,cy,scale}=framing(model.box,w,h,model.head,model.close,model.scene);
    const cam=renderer.camera;cam.position.set(cx,cy,0);cam.setViewport(w/scale,h/scale);
    const gl=context.gl;gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    updatePose(model,nowAt);
    renderer.begin();try{renderer.drawSkeleton(model.body,model.pma)}finally{renderer.end()}
   }
   tickTime=t;
  }else tickTime=0;
  frame=requestAnimationFrame(paint);
 }catch{fallback()}
}
function fallback(){
 clearMovie();layoutStage();status('动态暂时无法播放，已切换为高清静图');$('quality').textContent='重试动态';
}

function initGL(){
 if(context)return;
 const ctx=new spine.ManagedWebGLRenderingContext(screen,{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
 if(!ctx.gl)throw Error('webgl');
 spine.GLTexture.DISABLE_UNPACK_PREMULTIPLIED_ALPHA_WEBGL=true;
 renderer=new spine.SceneRenderer(screen,ctx,true);context=ctx;
}
function patchUV(data){
 for(const skin of data.skins)for(const item of skin.getAttachments()){
  const a=item.attachment;
  if(!(a instanceof spine.RegionAttachment)||!a.region)continue;
  const r=a.region;const u=r.x/r.page.width,v=r.y/r.page.height;
  const U=u+(r.degrees%180?r.height:r.width)/r.page.width;
  const V=v+(r.degrees%180?r.width:r.height)/r.page.height;
  if(r.degrees===180)a.uvs.set([U,v,U,V,u,V,u,v]);
  if(r.degrees===270)a.uvs.set([u,v,U,v,U,V,u,V]);
 }
}
const namesOf={idle:'待机',click:'互动',closeUp:'特写',coseUp:'特写',playItem:'动作一',playltem:'动作一',playItem2:'动作二',playItem3:'动作三',idle_shield:'防护',idle_shield2:'防护二',playItem_beiyong:'备用动作',calm:'静候',clam:'静候'};
async function motion(k,stamp,signal){
 const [id,cut,pageKey]=rows[k][10],same=rows[k][7]===rows[pageKey][7];let atlas,url;
 try{
  const [packed,src]=await Promise.all([pull(id,signal),same?stillJob:imageURL(rows[pageKey][7],signal),runtime()]);
  url=src;if(stamp!==token||signal.aborted)return;
  const decoded=fflate.gunzipSync(packed),img=new Image();img.src=url;await img.decode();
  if(stamp!==token||signal.aborted)return;
  initGL();
  if(Math.max(img.width,img.height)>context.gl.getParameter(context.gl.MAX_TEXTURE_SIZE))throw Error('size');
  atlas=new spine.TextureAtlas(new TextDecoder().decode(decoded.subarray(0,cut)));
  const page=atlas.pages[0];
  const tex=new spine.GLTexture(context,img);
  // The source atlas may use authoring coordinates at twice the packaged resolution.
  tex.getImage=()=>({width:page.width,height:page.height});
  page.setTexture(tex);
  const reader=new spine.SkeletonBinary(new spine.AtlasAttachmentLoader(atlas));
  const skeleton=reader.readSkeletonData(decoded.slice(cut));
  patchUV(skeleton);
  const acts=skeleton.animations.filter(a=>a.duration>0);
  const preferred=stillClose?'特写':tab==='pose'&&actionFilter==='click'?'互动':null;
  const requested=preferred?acts.findIndex(a=>namesOf[a.name]===preferred):-1;
  const active=requested>=0?requested:Math.max(0,acts.findIndex(a=>a.name==='idle'));
  model={atlas,body:new spine.Skeleton(skeleton),acts,pma:page.pma,head:rows[k][12]?.head,fit:rows[k][12]?.fit,
   onChange:()=>{stillClose=model.close;layoutStage()}};atlas=null;
  modes.replaceChildren();acts.forEach((a,i)=>modes.add(new Option(namesOf[a.name]||a.name,String(i))));
  modes.value=String(active);modes.disabled=acts.length<=1;
  chooseAction(active);stage.dataset.mode='movie';controls.hidden=false;
  $('quality').textContent='看静图';$('subtitle').textContent=position()+'动态 · '+acts.length+' 个动作';
  status('');paint(performance.now());
 }catch(e){if(stamp===token&&!signal.aborted)fallback()}
 finally{if(!same&&url)URL.revokeObjectURL(url);atlas?.dispose()}
}
function position(){return (pos+1)+' / '+sequence.length+'　·　'}
function caption(k){const r=rows[k];return position()+(r[8]?'无损':'高清')+' '+r[5].join(' × ')}
function present(k,stamp){
 const r=rows[k],playable=!!r[10]?.[3];
 const abort=new AbortController();loading=abort;selectArt(k);
 previewInto(photo,k,false,true);photo.alt=details[k].caption;
 $('subtitle').textContent=position()+'加载中';
 $('quality').textContent=playable?'播放动态':'仅静图';
 $('quality').disabled=!playable;
 status('正在打开大图…');
 stillJob=imageURL(r[7],abort.signal).then(url=>{
  if(stamp!==token||abort.signal.aborted){URL.revokeObjectURL(url);return}
  originalURL=url;if(r[0]!=='bg'||!r[12]){delete photo.dataset.asset;photo.src=url}
  $('save').href=url;$('save').download=r[1]+'.'+r[9];$('save').hidden=false;
  $('downloadButton').disabled=false;
  if(!model)$('subtitle').textContent=caption(k);
  if(!motionLoad)status('');return url;
 }).catch(()=>{if(stamp===token&&!abort.signal.aborted&&!model){status('大图读取失败，轻点这里重试');$('subtitle').textContent=position()+'预览'}});
 $('quality').onclick=()=>{
  if(!playable||stamp!==token)return;
  reset();
  if(motionLoad){
   clearMovie();layoutStage();$('quality').textContent='播放动态';
   $('subtitle').textContent=originalURL?caption(k):position()+'预览';
   status(originalURL?'':'正在打开大图…');return;
  }
  motionLoad=new AbortController();
  $('quality').textContent='看静图';status('正在加载动态…');
  motion(k,stamp,motionLoad.signal);
 };
}
bar.onclick=()=>{if(bar.textContent.includes('重试'))show()};
toggle.onclick=()=>play(!running);
modes.onchange=()=>{if(model)try{reset();chooseAction(+modes.value)}catch{fallback()}};
screen.addEventListener('webglcontextlost',e=>{e.preventDefault();if(model)fallback()});
$('lock').onclick=()=>location.replace(location.pathname);

const likes=new Set(cryptoRead('likes',[])),viewer=$('viewer'),grid=$('grid'),query=$('q');
const info={pose:['图鉴','book','角色图鉴'],scene:['剧情','scene','剧情与其他'],bg:['背景','mountain','背景贴图'],art:['图集','tiles','角色图集'],fav:['收藏','heart','我的收藏']};
const colors=[['#f7eaec','#dfbeca'],['#e4eff4','#b7cddd'],['#f5efde','#eacbaf'],['#ede9fa','#cdc1e1'],['#e5f4ef','#bbd7cf'],['#fbebef','#e7c0bd']];
const characters=new Map(),names={},details={},coverKeys=data.covers;
const idOf=k=>rows[k][2].toLowerCase().replace(/[_\d]+$/,'');
for(const k of coverKeys.concat(keys)){
 const r=rows[k];if(!r||r[0]!=='pose')continue;const id=idOf(k);
 if(!characters.has(id))characters.set(id,[]);
 const set=characters.get(id);if(!set.includes(k))set.push(k);
 names[id]=r[3].replace(/\s*\d+$/,'')||id;
}
function sceneTitle(n){return (/^icon/.test(n)?'图鉴图标':/^activity/.test(n)?'活动插画':/^login/.test(n)?'登录画面':/^story/.test(n)?'故事场景':/^plot/.test(n)?'剧情插画':/^heroskin/.test(n)?'衣装图鉴':'角色手册')}
const norm=t=>t.toLowerCase().replace(/[\s\-_.·]/g,'');
for(const k of keys){
 const [type,name,group,alias,ver]=rows[k],id=idOf(k);
 const char=names[id]||id, no=(group.match(/\d+$/)||[''])[0];
 const caption=type==='scene'?sceneTitle(name)+' '+String(Number(k.split('_')[1])+1).padStart(2,'0'):char+(no?' '+no:'');
 const version=type==='pose'?(ver==='无后缀'?'标准':ver):type==='scene'?'':(name.match(/(?:zhcn|hx|ios|jp|tw)(?:_.*)?$/i)||['标准'])[0].replaceAll('_',' ').toUpperCase();
 details[k]={caption,char,version,search:norm([caption,char,alias,group,name,info[type][2],version].join(' '))};
}
let recent=cryptoRead('recent',''),tab='pose',grouped=true,faces=[],flat=[],count=0,sequence=[],pos=0,current='',hero=0,timer,dirty=false;
function toast(s){clearTimeout(timer);const node=$('toast');(viewer.open?viewer:document.body).append(node);node.textContent=s;node.hidden=false;timer=setTimeout(()=>node.hidden=true,2800)}
function heart(btn,k){btn.setAttribute('aria-pressed',likes.has(k));btn.setAttribute('aria-label',likes.has(k)?'取消收藏':'收藏这张图')}
function changeLike(k){
 if(likes.has(k))likes.delete(k);else likes.add(k);
 if(!cryptoWrite('likes',[...likes]))toast('此浏览器仅能在本次打开时保存收藏');
 document.querySelectorAll('.fave').forEach(b=>{if(b.dataset.key===k)heart(b,k)});
 if(viewer.open)heart($('love'),k);
 if(tab==='fav'){if(viewer.open)dirty=true;else render()}
}
function cover(n){
 hero=n;const k=coverKeys[n];
 previewInto($('heroImg'),k,true,true);$('heroTitle').textContent=details[k].char;
 $('heroCount').textContent=characters.get(idOf(k)).length+' 幅立绘　›';
 [...$('dots').children].forEach((b,i)=>b.setAttribute('aria-current',i===n));
}
for(let i=0;i<49;i++){const star=document.createElement('i');star.style.cssText='width:'+(i%7===0?10:2+i%4)+'px;left:'+(i*37.03%99)+'%;top:'+(i*i*7.13%97)+'%;opacity:'+(i%6+3)/10;$('sky').append(star)}
coverKeys.slice(0,4).forEach((k,n)=>{const b=document.createElement('button');b.setAttribute('aria-label',details[k].char);b.onclick=()=>cover(n);$('dots').append(b)});
cover(0);
$('feature').onclick=()=>open(coverKeys[hero],characters.get(idOf(coverKeys[hero])));
function go(t){tab=t;query.value='';render();window.scrollTo(0,0)}
for(const [t,[name,ic]] of Object.entries(info)){
 const b=document.createElement('button');b.innerHTML=icon(ic)+'<span>'+name+'</span>';b.dataset.tab=t;b.onclick=()=>go(t);$('tabs').append(b)
}
const forms={all:'全部',base:'初始',eight:'8 星',ten:'丽人·10星',skin:'皮肤',other:'其他'};
const actions={all:'全部',live:'可动',click:'互动',zoom:'特写',both:'两者都有',still:'仅静图'};
let formFilter='all',actionFilter='all';
const facet=k=>rows[k]?.[11];
const formLabel=k=>{
 const f=facet(k);
 return f?forms[f.form]+(f.guess?'*':''):'';
};
const shortLabel=k=>formLabel(k).replace('丽人·10星','丽人').replace('8 星','8星');
function supports(k,action){
 const f=facet(k),live=!!rows[k][10]?.[3];
 return action==='all'||(action==='live'?live:action==='still'?!live:
  action==='both'?f?.click&&f?.zoom:f?.[action]);
}
function poseCaption(k){
 const d=details[k];
 return facet(k)?d.caption+' · '+formLabel(k):d.caption;
}
for(const arr of characters.values()){
 const rank=k=>Object.keys(forms).indexOf(facet(k)?.form);
 arr.sort((a,b)=>rank(a)-rank(b)||rows[a][2].localeCompare(rows[b][2])||
   (details[b].version==='标准')-(details[a].version==='标准')||a.localeCompare(b));
 for(const k of arr){
  const f=facet(k);if(!f)continue;
  details[k].search+=' '+norm([formLabel(k),f.form==='ten'?'丽人形态 十星 10星':f.form==='eight'?'八星':'',
   f.form==='skin'?'时装 换装':'',f.click?'互动':'',f.zoom?'特写':'',supports(k,'live')?'动态 可动':'仅静图'].join(' '));
 }
}
const panel=$('filters');
function filterRow(title,type,options){
 const line=document.createElement('div'),label=document.createElement('span');
 line.setAttribute('role','group');line.setAttribute('aria-label',title);
 label.textContent=title;line.append(label);
 for(const [value,name] of Object.entries(options)){
  const b=document.createElement('button');
  b.textContent=name;b.dataset[type]=value;
  b.onclick=()=>{
   if(type==='form')formFilter=formFilter===value?'all':value;
   else actionFilter=actionFilter===value?'all':value;
   render();
  };
  line.append(b);
 }
 panel.append(line);
}
filterRow('造型','form',forms);filterRow('动作','action',actions);
function resetFilters(){formFilter=actionFilter='all';query.value='';render()}
function render(){
 const pose=tab==='pose',group=pose&&grouped,filtered=pose&&(formFilter!=='all'||actionFilter!=='all');
 const terms=query.value.trim().split(/\s+/).map(norm).filter(Boolean);
 const active=filtered||terms.length>0;
 $('splash').hidden=!pose||active;
 panel.hidden=!pose;
 for(const b of panel.querySelectorAll('button')){
  b.setAttribute('aria-pressed',b.dataset.form===formFilter||b.dataset.action===actionFilter);
 }
 for(const b of $('tabs').children)b.setAttribute('aria-current',b.dataset.tab===tab);
 $('heading').textContent=pose&&!group?'全部立绘':info[tab][2];
 $('mode').hidden=!pose;$('mode').textContent=group?'全部立绘 ›':'按角色看 ›';
 query.placeholder=tab==='scene'?'搜索剧情、活动或文件名':tab==='fav'?'搜索已收藏的图片':pose?'搜索角色、拼音或造型':'搜索角色名或拼音';
 const matches=k=>terms.every(t=>details[k].search.includes(t))&&
  (!pose||((formFilter==='all'||facet(k)?.form===formFilter)&&supports(k,actionFilter)));
 if(group)faces=[...characters.values()].map(arr=>arr.filter(matches)).filter(a=>a.length);
 else faces=(tab==='fav'?[...likes].reverse():pose?[...characters.values()].flat():keys.filter(k=>rows[k][0]===tab)).filter(matches).map(k=>[k]);
 flat=faces.flat();count=0;disconnect(grid);disconnect(grid);grid.replaceChildren();
 $('total').textContent=(group?faces.length+' 位 · ':'')+flat.length+' 幅';
 $('resume').hidden=!rows[recent]||(active&&!flat.includes(recent));
 $('explain').hidden=!pose||!flat.some(k=>facet(k)?.guess);
 $('resetFilters').hidden=!active||!pose;
 $('empty').hidden=!!flat.length;$('roll').disabled=!flat.length;
 $('empty').querySelector('h3').textContent=active?'没有匹配的图片':'还没有收藏';
 $('empty').querySelector('p').textContent=active?'试试更换造型、动作或关键词。':'点一下画面右上角的爱心，就能收进这里。';
 $('clear').textContent=active?'清空条件':'去看图鉴';
 addCards();
}
function describeCard(button,arr,group){
 const k=arr[0],f=facet(k);if(!f)return;
 const note=document.createElement('span');note.className='pose-note';
 if(group){
  note.textContent=[...new Set(arr.map(shortLabel))].join(' · ');
 }else{
  note.textContent=[formLabel(k),f.click?'互动':'',f.zoom?'特写':'',!f.click&&!f.zoom?(supports(k,'live')?'可动':'仅静图'):''].filter(Boolean).join('  /  ');
 }
 button.append(note);
}
$('resetFilters').onclick=resetFilters;

function addCards(){
 const stop=Math.min(faces.length,count+24),group=tab==='pose'&&grouped;
 for(;count<stop;count++){
  const arr=faces[count],k=arr[0],d=details[k],a=document.createElement('article');
  a.className=rows[k][0];const c=colors[count%colors.length];
  a.style.cssText='--light:'+c[0]+';--dark:'+c[1];
  a.innerHTML='<button class="card"><span class="tile"><img loading="lazy" alt=""></span><span class="caption"><b></b><small></small></span></button><button class="fave">'+icon('heart')+'</button>';
  previewInto(a.querySelector('img'),k);frameCard(a.querySelector('img'),k);a.querySelector('b').textContent=group?d.char:d.caption;
  a.querySelector('small').textContent=group?arr.length+' 幅':d.version;
  describeCard(a.firstChild,arr,group);a.firstChild.onclick=()=>open(k,group?arr:flat);
  const f=a.lastChild;f.dataset.key=k;heart(f,k);f.onclick=()=>changeLike(k);grid.append(a)
 }
 $('more').hidden=count>=faces.length;$('more').textContent='查看更多　'+count+' / '+faces.length;
}
$('more').onclick=addCards;$('clear').onclick=()=>tab==='fav'&&!query.value?go('pose'):resetFilters();
$('mode').onclick=()=>{grouped=!grouped;render()};
query.oninput=render;query.onkeydown=e=>{if(e.key==='Enter')query.blur()};
$('resume').onclick=()=>open(recent,flat.includes(recent)?(tab==='pose'&&grouped?faces.find(a=>a.includes(recent)):flat):rows[recent][0]==='pose'&&grouped?characters.get(idOf(recent)):keys.filter(k=>rows[k][0]===rows[recent][0]));
$('roll').onclick=()=>{if(flat.length)open(flat[Math.floor(Math.random()*flat.length)],flat)};
let token=0,originalURL='';
function open(k,list){
 sequence=list;pos=Math.max(0,list.indexOf(k));viewer.showModal();show()
}
function step(n){pos=(pos+n+sequence.length)%sequence.length;show()}
function show(){
 current=recent=sequence[pos];cryptoWrite('recent',recent);$('resume').hidden=false;
 const k=current,d=details[k];reset();release();
 $('title').textContent=poseCaption(k)+(d.version?' · '+d.version:'');
 present(k,++token);
 $('prev').disabled=$('next').disabled=sequence.length<2;heart($('love'),k);
 const strip=$('strip');disconnect(strip);strip.replaceChildren();
 const start=Math.max(0,Math.min(pos-7,sequence.length-15));
 for(let i=start;i<Math.min(sequence.length,start+15);i++){
  const id=sequence[i],b=document.createElement('button'),img=new Image();
  previewInto(img,id);img.alt=details[id].caption+' '+details[id].version;b.setAttribute('aria-current',i===pos);
  b.append(img);
  if(facet(id)){
   const label=document.createElement('span');label.textContent=shortLabel(id);b.append(label);
   b.setAttribute('aria-label',poseCaption(id)+' · '+details[id].version);
  }
  b.onclick=()=>{pos=i;show()};strip.append(b)
 }
 const selected=strip.querySelector('[aria-current=true]');
 strip.scrollLeft=selected.offsetLeft-strip.offsetLeft-strip.clientWidth/2+selected.clientWidth/2;
}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('love').onclick=()=>changeLike(current);
$('exit').onclick=()=>viewer.close();
viewer.onclose=()=>{token++;release();$('photo').removeAttribute('src');disconnect($('strip'));$('strip').replaceChildren();viewer.classList.remove('clean');if(dirty){dirty=false;render()}};
$('focus').onclick=$('restore').onclick=()=>{viewer.classList.toggle('clean');reset()};
window.addEventListener('keydown',e=>{if(viewer.open&&!sheet.open){if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}});
let z=1,x=0,y=0,press=null,lastTap=0,pinch=null;
const stage=$('stage'),photo=$('photo'),pointers=new Map();
function apply(){
 const limit=(n,max)=>Math.max(-max,Math.min(max,n));
 x=limit(x,stage.clientWidth*(z-1)/2);y=limit(y,stage.clientHeight*(z-1)/2);
 board.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+z+')';stage.style.cursor=z===1?'zoom-in':'grab'
}
function reset(){z=1;x=y=0;lastTap=0;press=pinch=null;pointers.clear();apply()}
function pair(){const [a,b]=[...pointers.values()];return [Math.hypot(a.x-b.x,a.y-b.y)||1,(a.x+b.x)/2,(a.y+b.y)/2]}
function zoom(scale,cx,cy,dx=0,dy=0){
 const r=stage.getBoundingClientRect(),next=Math.min(6,Math.max(1,scale));
 x+=(cx-r.left-r.width/2-x)*(1-next/z)+dx;
 y+=(cy-r.top-r.height/2-y)*(1-next/z)+dy;z=next;apply()
}
stage.onpointerdown=e=>{
 if(e.button!==0||e.target===bar)return;stage.setPointerCapture(e.pointerId);
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===1)press={x:e.clientX,y:e.clientY,sx:x,sy:y,time:Date.now()};
 else {press=null;pinch=pair();lastTap=0}
};
stage.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size>=2&&pinch){const a=pair();zoom(z*a[0]/pinch[0],pinch[1],pinch[2],a[1]-pinch[1],a[2]-pinch[2]);pinch=a}
 else if(press&&z>1){x=press.sx+e.clientX-press.x;y=press.sy+e.clientY-press.y;apply()}
};
stage.onpointerup=e=>{
 pointers.delete(e.pointerId);if(!press)return;
 const dx=e.clientX-press.x,dy=e.clientY-press.y,ms=Date.now()-press.time;press=null;
 if(z===1&&Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.25){step(dx>0?-1:1);return}
 if(Math.abs(dx)+Math.abs(dy)<12&&ms<390){
  if(Date.now()-lastTap<330){zoom(z>1?1:2.6,e.clientX,e.clientY);lastTap=0}else lastTap=Date.now()
 }
};
stage.onpointercancel=()=>{pointers.clear();press=pinch=null};
stage.onwheel=e=>{e.preventDefault();zoom(z*Math.exp(-e.deltaY/575),e.clientX,e.clientY)};


// One world-space view for the still, the player and all scenery layers.
const board=document.createElement('div'),backdrop=document.createElement('div');
board.id='board';backdrop.id='backdrop';backdrop.setAttribute('aria-hidden','true');
stage.prepend(board);board.append(backdrop,screen,photo);
const scenes=$('scenes'),crop=$('crop'),sceneGroups=new Map();
let stillClose=false,sceneMode='auto';
for(const key of keys){
 const r=rows[key];
 if(r[0]==='pose'&&r[12]?.bg&&!sceneGroups.has(r[2]))sceneGroups.set(r[2],key);
}
function setScene(){
 const manual=sceneMode!=='auto'&&sceneMode!=='off';
 const layers=(manual?rows[sceneMode]?.[12]:sceneMode==='auto'?rows[current]?.[12]:null)?.bg||[];
 backdrop.replaceChildren();
 for(const id of layers){
  const img=new Image();img.alt='';img.dataset.layer=id;
  previewInto(img,id,false,true);backdrop.append(img);
 }
 if(model)tickTime=0;
 layoutStage();
}
function selectArt(k){
 const r=rows[k],pose=r[0]==='pose';
 stillClose=pose&&tab==='pose'&&actionFilter==='zoom'&&!!facet(k)?.zoom;
 $('viewOptions').hidden=!pose;
 photo.style.cssText='';
 if(!pose){backdrop.replaceChildren();return}
 const has=!!r[12]?.bg;
 scenes.replaceChildren(new Option(has?'原配背景':'默认 · 纯色','auto'),new Option('纯色背景','off'));
 const other=document.createElement('optgroup');other.label='其他场景';
 for(const id of [...sceneGroups.values()].sort((a,b)=>details[a].caption.localeCompare(details[b].caption,'zh-CN'))){
  const option=new Option(details[id].caption,id);
  if(idOf(id)===idOf(k))scenes.add(option);else other.append(option);
 }
 scenes.append(other);scenes.value=sceneMode;setScene();
}
function layoutStage(){
 const item=rows[current],meta=item?.[12];
 if(!meta||item[0]!=='pose')return;
 crop.hidden=!!model||!facet(current)?.zoom;
 crop.textContent=stillClose?'看全身':'看特写';
 crop.setAttribute('aria-pressed',String(stillClose));
 const w=stage.clientWidth,h=stage.clientHeight;
 if(!w||!h)return;
 const layers=[...backdrop.children],has=layers.length>0,manual=sceneMode!=='auto';
 if(model)model.scene=has;
 const view=framing(model?.box||meta.fit||meta.box,w,h,meta.head,model?model.close:stillClose,has);
 const place=(img,[cx,cy,bw,bh],scale,ox=0,oy=0)=>{
  const x=w/2+(cx*scale+ox-view.cx)*view.scale;
  const y=h/2-(cy*scale+oy-view.cy)*view.scale;
  img.style.width=bw*scale*view.scale+'px';img.style.height=bh*scale*view.scale+'px';
  img.style.left=x-bw*scale*view.scale/2+'px';img.style.top=y-bh*scale*view.scale/2+'px';
 };
 place(photo,meta.box,1);
 let factor=1,ox=0,oy=0;
 if(manual&&has){
  const [x,y,bw,bh]=rows[layers[0].dataset.layer][12].box;
  factor=Math.min(2.5,Math.max(meta.box[2]/bw,meta.box[3]/bh)*1.08);
  ox=meta.box[0]-x*factor;oy=meta.box[1]-y*factor;
 }
 for(const img of layers)place(img,rows[img.dataset.layer][12].box,factor,ox,oy);
}
new ResizeObserver(layoutStage).observe(stage);
scenes.onchange=()=>{sceneMode=scenes.value;setScene()};
crop.onclick=()=>{reset();stillClose=!stillClose;layoutStage()};
function frameCard(img,k){
 const meta=rows[k][12];
 if(!meta||rows[k][0]!=='pose')return;
 const [x,y,w,h]=meta.box;
 const v=framing(meta.fit||meta.box,100,125,meta.head,tab==='pose'&&actionFilter==='zoom',false);
 img.style.cssText='width:'+w*v.scale+'%;height:'+h*v.scale*.8+'%;left:'+
  (50+(x-v.cx-w/2)*v.scale)+'%;top:'+(50+(v.cy-y-h/2)*v.scale*.8)+'%';
}

const sheet=$('downloads'),getCG=$('getCG'),share=$('shareImage'),downloadButton=$('downloadButton');
let ticket=0,offlineURL,exportController,shareFile;
function discardExports(){
 ticket++;exportController?.abort();shareFile=null;
 if(offlineURL){const stale=offlineURL;setTimeout(()=>URL.revokeObjectURL(stale),60000)}
 offlineURL=null;getCG.removeAttribute('href');getCG.hidden=true;share.hidden=true;
}
async function as64(bytes){
 const reader=new FileReader();
 return new Promise((resolve,reject)=>{
  reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;
  reader.readAsDataURL(new Blob([bytes]));
 });
}
let codeBundle;
async function playerText(){
 if(!codeBundle)codeBundle=fetch('single.txt?v=framing2',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'}).then(r=>{
  if(!r.ok)throw Error('offline');return r.text()
 }).catch(e=>{codeBundle=null;throw e});
 return codeBundle;
}
async function prepareCG(k,r,id){
 const [file,offset,pageKey]=r[10];
 const signal=exportController.signal;
 const [base,packed,texture]=await Promise.all([playerText(),pull(file,signal),pull(rows[pageKey][7],signal)]);
 if(ticket!==id)return;
 const data={a:await as64(packed),b:await as64(texture),cut:offset,head:r[12]?.head,index:model&&modes.selectedIndex>=0?modes.selectedIndex:null,speed:$('rate').value};
 if(ticket!==id)return;
 const standalone=base.replace('SINGLE_DATA_HERE',()=>JSON.stringify(data));
 offlineURL=URL.createObjectURL(new Blob([standalone],{type:'text/html;charset=utf-8'}));
 getCG.href=offlineURL;getCG.download=details[k].caption+'_'+r[1]+'_动态CG.html';
 getCG.hidden=false;$('getting').hidden=true;
}
function exportSheet(){
 discardExports();const k=current,r=rows[k],movie=!!r[10]?.[3],id=ticket;
 exportController=new AbortController();
 $('save').download=details[k].caption+'_'+r[1]+'.'+r[9];
 $('saveInfo').textContent=r[9].toUpperCase()+' · '+r[5].join(' × ')+(r[8]?' · 无损':' · 高清');
 $('saveTitle').textContent=r[0]==='scene'?'下载剧情 CG':r[0]==='art'||r[0]==='bg'?'下载贴图':'下载图片';
 $('getting').hidden=!movie;$('getting').textContent='正在准备离线动态文件…';
 $('downloadNote').textContent=(movie?'动态 CG 是独立网页，下载后用浏览器打开即可播放。':'')+'下载的文件不再加密，仅含当前内容，请妥善保管。';
 sheet.showModal();
 if(movie)prepareCG(k,r,id).catch(()=>{if(id===ticket)$('getting').textContent='动态文件准备失败，请关闭后重试。'});
 if(navigator.share&&navigator.canShare&&originalURL){
  fetch(originalURL).then(r=>r.blob()).then(blob=>{
   if(id!==ticket)return;
   const file=new File([blob],$('save').download,{type:blob.type});
   if(navigator.canShare({files:[file]})){shareFile=file;share.hidden=false}
  }).catch(()=>{});
 }
}
downloadButton.onclick=exportSheet;
share.onclick=async()=>{if(shareFile)try{await navigator.share({files:[shareFile]})}catch(e){if(e.name!=='AbortError')$('downloadNote').textContent='请直接点上方按钮下载图片。'}};
$('closeDownloads').onclick=()=>sheet.close();sheet.onclose=discardExports;

render();
}
'use strict';
(async()=>{
 const gate=document.getElementById('gate'),msg=document.getElementById('status');
 const raw=location.hash.slice(1),td=new TextDecoder(),te=new TextEncoder();
 window.addEventListener('hashchange',()=>{if(location.hash.slice(1)!==raw)location.reload()});
 if(!/^[\w-]{43}$/.test(raw))return;
 const material=Uint8Array.from(atob(raw.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0));
 if(!crypto.subtle){msg.textContent='请在支持 HTTPS 的系统浏览器中打开。';return}
 let key;
 async function pull(id,signal){
  if(!/^(catalog|[a-f0-9]{28})$/.test(id))throw Error('Bad id');
  const path=id==='catalog'?'catalog.bin?v=framing2':'v/'+id[0]+'/'+id+'.bin';
  for(let n=0;n<2;n++){
   try{
    const res=await fetch(path,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal,cache:n?'reload':'default'});
    if(!res.ok)throw Error('Unavailable');
    const b=new Uint8Array(await res.arrayBuffer());
    return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12),additionalData:te.encode(id)},key,b.subarray(12)));
   }catch(e){if(signal?.aborted||e.name==='OperationError'||n)throw e}
  }
 }
 try{
  msg.textContent='正在打开图鉴…';
  key=await crypto.subtle.importKey('raw',material,'AES-GCM',false,['decrypt']);material.fill(0);
  const data=JSON.parse(td.decode(fflate.gunzipSync(await pull('catalog'))));
  document.title=data.title+' · 随身图鉴';
  document.querySelector('h1').append(document.createTextNode(data.title));
  document.querySelector('.edition').prepend(document.createTextNode(data.subtitle));
  startLibrary(data,pull);
  gate.remove();document.getElementById('library').hidden=false;
 }catch(e){
  msg.textContent=e.name==='OperationError'?'密钥不匹配，请使用完整的私人链接。':'暂时无法读取图鉴，请检查网络后重试。';
  document.getElementById('retry').hidden=false;
  document.getElementById('retry').onclick=()=>location.reload();
 }
})();
