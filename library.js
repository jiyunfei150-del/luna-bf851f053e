'use strict';
function startLibrary(data,pull,deviceKey){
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
 stopSound();clearParts(model);motionLoad?.abort();motionLoad=null;
 cancelAnimationFrame(frame);frame=0;tickTime=0;nowAt=0;
 if(model){model.atlas.dispose();model=null}
 controls.hidden=true;stage.dataset.mode='still';highlightAction();
 $('light').setAttribute('aria-pressed','false');
 $('wardrobe').setAttribute('aria-pressed','false');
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
 m.body.setToSetupPose();m.action?.apply(m.body,0,t,false,null,1,spine.MixBlend.setup,spine.MixDirection.mixIn);
 m.body.updateWorldTransform();
}
function framing(box,w,h){
 const [cx,cy,bw,bh]=box;
 return {cx,cy,scale:Math.min(w/bw,h/bh)*.965};
}
// Track 2 already contains camera keys. Fitting a union of every pose
// also includes the full-screen transition cards, sometimes 8x the viewport.
function cameraBone(clip){
 if(clip?.name!=='playItem2')return null;
 let index=Infinity;
 for(const t of clip.timelines){
  if(!(t instanceof spine.ScaleTimeline)||t.boneIndex>=Math.min(index,9))continue;
  for(let i=1;i<t.frames.length;i+=3)if(t.frames[i]>1.22){index=t.boneIndex;break}
 }
 return Number.isFinite(index)?index:null;
}
const identity=[1,0,0,1,0,0];
const matrix=b=>[b.a,b.b,b.c,b.d,b.worldX,b.worldY];
function inverse([a,b,c,d,x,y]){
 const det=a*d-b*c;
 if(!Number.isFinite(det)||Math.abs(det)<1e-7)return identity;
 return [d/det,-b/det,-c/det,a/det,(b*y-d*x)/det,(c*x-a*y)/det];
}
function compose([a,b,c,d,x,y],[e,f,g,h,u,v]){
 return [a*e+b*g,a*f+b*h,c*e+d*g,c*f+d*h,a*u+b*v+x,c*u+d*v+y];
}
function moveWorld(body,tr){
 if(tr.every((n,i)=>Math.abs(n-identity[i])<.00001))return;
 for(const b of body.bones)[b.a,b.b,b.c,b.d,b.worldX,b.worldY]=compose(tr,matrix(b));
}
function getBase(part,bone){
 const previous=part.action;
 part.action=part.acts.find(a=>a.name==='idle');
 updatePose(part,0);part.action=previous;
 return inverse(matrix(bone));
}
function cameraStep(m){
 if(!m.camBone)return;
 const delta=compose(matrix(m.camBone),m.baseInverse);
 if(m.steady)moveWorld(m.body,inverse(delta));
 m.viewDelta=m.steady?identity:delta;
}
function scenePose(p,m,time){
 const match=p.acts.find(a=>a.name===m.action.name);
 const idle=p.acts.find(a=>a.name==='idle');
 p.action=match||idle||p.acts[0];
 if(m.camBone&&p.cameraFor!==m.camBone){
  const index=cameraBone(match);
  p.shared=index!==null?p.body.bones[index]:p.body.findBone(m.camBone.data.name);
  p.baseInverse=p.shared?getBase(p,p.shared):identity;p.cameraFor=m.camBone;
 }
 // The last key can precede the end of the character track. Hold it;
 // stretching the scene to fit moves every preceding key out of sync.
 const t=match?Math.min(time,match.duration):idle?time%idle.duration:0;
 updatePose(p,t);
 if(m.camBone){
  const actual=p.shared?compose(matrix(p.shared),p.baseInverse):identity;
  moveWorld(p.body,compose(m.viewDelta,inverse(actual)));
 }
}
function drawPart(p){
 scenePose(p,model,nowAt);
 renderer.drawSkeleton(p.body,p.pma);
}
function viewBox(m){
 if(m.camBone&&!m.steady)return [0,0,900,1400];
 return m.sceneBox||m.box;
}
function stableView(){
 if(!model?.camBone)return;
 model.steady=!model.steady;tickTime=0;
 $('steady').textContent=model.steady?'随镜':'稳镜';
 $('steady').setAttribute('aria-pressed',String(model.steady));
}
function chooseAction(n){
 const m=model;
 m.action=m.acts[n]||m.acts[0];nowAt=0;play(true);
 const index=cameraBone(m.action);
 m.camBone=index===null?null:m.body.bones[index];
 const stable=$('steady');
 if(stable){
  stable.hidden=!m.camBone;
  stable.onclick=stableView;
  stable.textContent=m.steady?'随镜':'稳镜';
  stable.setAttribute('aria-pressed',String(!!m.steady));
 }
 if(m.camBone){
  m.baseInverse=getBase(m,m.camBone);
  const bounds=m.body.getBoundsRect();
  m.box=m.fit||m.reference||[bounds.x+bounds.width/2,bounds.y+bounds.height/2,bounds.width,bounds.height];
  if(m.onChange)m.onChange();return;
 }
 let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
 for(let i=0;i<8;i++){
  updatePose(m,m.action.duration*i/8);const r=m.body.getBoundsRect();
  if(!Number.isFinite(r.x+r.y+r.width+r.height))continue;
  left=Math.min(left,r.x);bottom=Math.min(bottom,r.y);right=Math.max(right,r.x+r.width);top=Math.max(top,r.y+r.height);
 }
 if(!(top>bottom&&right>left))throw Error('bounds');
 m.box=[(left+right)/2,(top+bottom)/2,right-left,top-bottom];
 if(m.fit&&m.action.name==='idle')m.box=m.fit;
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
    const {cx,cy,scale}=framing(viewBox(model),w,h);
    const cam=renderer.camera;cam.position.set(cx,cy,0);cam.setViewport(w/scale,h/scale);
    const gl=context.gl;gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    updatePose(model,nowAt);cameraStep(model);
    // Setup pose restores the original opacity before every frame.
    if(model.trim)for(const slot of model.trim)slot.color.a=0;
    renderer.begin();
    try{
     for(const p of model.parts||[])if(!p.front)drawPart(p);
     renderer.drawSkeleton(model.body,model.pma);
     for(const p of model.parts||[])if(p.front)drawPart(p);
    }finally{renderer.end()}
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
function pageTexture(img,page){
 const tex=new spine.GLTexture(context,img);
 try{
  // Codec colour bleed into transparent texels is additive when blending
  // premultiplied pages. Keep the original alpha and already-valid RGB.
  if(page.pma){
   const gl=context.gl,c=document.createElement('canvas');
   c.width=img.width;c.height=Math.min(192,img.height);
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.globalCompositeOperation='copy';
   tex.bind();gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   for(let y=0;y<img.height;y+=c.height){
    const h=Math.min(c.height,img.height-y);
    ctx.drawImage(img,0,y,img.width,h,0,0,img.width,h);
    const p=ctx.getImageData(0,0,img.width,h).data;
    for(let i=0;i<p.length;i+=4){
     const a=p[i+3];if(a===255)continue;
     p[i]=Math.min(p[i],a);p[i+1]=Math.min(p[i+1],a);p[i+2]=Math.min(p[i+2],a);
    }
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,img.width,h,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(p.buffer));
   }
   c.width=c.height=1;
  }
  tex.getImage=()=>({width:page.width,height:page.height});page.setTexture(tex);
 }catch(e){tex.dispose();throw e}
}
const namesOf={idle:'待机',click:'互动',closeUp:'姿态',coseUp:'姿态',playItem:'道具动作',playltem:'道具动作',playItem2:'动作二',playItem3:'动作三',idle_shield:'防护',idle_shield2:'防护二',playItem_beiyong:'备用动作',calm:'静候',clam:'静候'};
function actionLabel(a,track,guess){
 return track&&a.name===track?'特写'+(guess?'*':''):namesOf[a.name]||a.name;
}
async function motion(k,stamp,signal,requested){
 const hero=await loadLayer(k,signal).catch(()=>null);
 if(signal.aborted||stamp!==token){hero?.atlas.dispose();return}
 if(!hero){fallback();return}
 try{
  const f=facet(k);
  model={...hero,reference:rows[k][12]?.box,fit:rows[k][12]?.fit,parts:[],onChange:()=>{
   layoutStage();syncSound(voiceKind(),true);highlightAction();
  }};
  applyTrim(k);modes.replaceChildren();
  hero.acts.forEach((a,i)=>{
   const option=new Option(actionLabel(a,f?.track,f?.inferred),String(i));
   option.dataset.track=a.name;modes.add(option);
  });
  modes.disabled=hero.acts.length<=1;
  pickTrack(requested||'idle');
  stage.dataset.mode='movie';controls.hidden=false;
  $('quality').textContent='看静图';
  status('');layoutStage();paint(performance.now());loadSceneParts();
 }catch{fallback()}
}
async function loadLayer(k,signal){
 const [id,cut,pageKey]=rows[k][10];
 let atlas,url;
 try{
  const [packed,tex]=await Promise.all([pull(id,signal),pull(rows[pageKey][7],signal),runtime()]);
  if(signal.aborted)return;
  const decoded=fflate.gunzipSync(packed),img=new Image();
  url=URL.createObjectURL(new Blob([tex],{type:imageType(tex)}));img.src=url;await img.decode();
  if(signal.aborted)return;
  initGL();
  if(Math.max(img.width,img.height)>context.gl.getParameter(context.gl.MAX_TEXTURE_SIZE))throw Error('size');
  atlas=new spine.TextureAtlas(new TextDecoder().decode(decoded.subarray(0,cut)));
  const page=atlas.pages[0];pageTexture(img,page);
  const reader=new spine.SkeletonBinary(new spine.AtlasAttachmentLoader(atlas));
  const skeleton=reader.readSkeletonData(decoded.slice(cut));patchUV(skeleton);
  const acts=skeleton.animations.filter(a=>a.duration>0);
  const part={id:k,atlas,body:new spine.Skeleton(skeleton),acts,pma:page.pma};
  atlas=null;return part;
 }finally{if(url)URL.revokeObjectURL(url);atlas?.dispose()}
}
function pickTrack(name){
 if(!model)return;
 let i=model.acts.findIndex(a=>a.name===name);
 if(i<0)i=Math.max(0,model.acts.findIndex(a=>a.name==='idle'));
 modes.value=String(i);chooseAction(i);
}
function clearParts(m){
 m?.sceneRequest?.abort();
 for(const p of m?.parts||[])p.atlas.dispose();
 if(m)m.parts=[];
 backdrop.querySelectorAll('img').forEach(im=>im.hidden=false);
}
async function loadSceneParts(){
 const m=model;clearParts(m);
 if(!m||!isOriginal()||!rows[current]?.[12]?.bg)return;
 const request=m.sceneRequest=new AbortController(),signal=request.signal;
 const layers=rows[current][12].bg;
 const parts=await Promise.all(layers.map(id=>loadLayer(id,signal).catch(()=>null)));
 if(signal.aborted||m!==model||parts.some(p=>!p)){for(const p of parts)p?.atlas.dispose();return}
 for(const p of parts)p.front=p.id===rows[current][12].front;
 m.parts=parts;tickTime=0;
 backdrop.querySelectorAll('img').forEach(im=>im.hidden=true);
 layoutStage();
}
function applyTrim(k){
 if(!model)return;
 const f=facet(k),selected=id=>$(id).getAttribute('aria-pressed')==='true';
 const inner=!!f?.inner?.length&&selected('wardrobe'),extra=!!f?.light?.length&&selected('light');
 const names=new Set([...(inner?f.inner:[]),...(extra?f.light:[])]);
 const slots=model.body.slots.filter(slot=>names.has(slot.data.name));
 model.trim=names.size&&slots.length===names.size?slots:null;
 const detail=[inner?'轻装 · 贴身衣物':'',extra?'配饰 · '+(f.lightInfo||'饰品'):''].filter(Boolean).join(' / ');
 $('subtitle').textContent=position()+(model.trim?detail:'动态 · '+model.acts.length+' 个动作');
 tickTime=0;
}
function highlightAction(){
 const track=model?.action?.name;
 $('interact').setAttribute('aria-pressed',String(track==='click'));
 $('crop').setAttribute('aria-pressed',String(!!track&&track===facet(current)?.track));
}
function position(){return (pos+1)+' / '+sequence.length+'　·　'}
function caption(k){const r=rows[k];return position()+(r[8]?'无损':'高清')+' '+r[5].join(' × ')}
function present(k,stamp){
 const r=rows[k],playable=!!r[10]?.[3];
 const abort=new AbortController();loading=abort;selectArt(k);
 if(r[0]==='pose')syncSound('idle');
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
 const startTrack=name=>{
  if(!playable||stamp!==token)return;
  primeSound();reset();
  if(name!=='idle')stopSound();
  if(model){pickTrack(name);return}
  if(motionLoad)clearMovie();
  motionLoad=new AbortController();
  $('quality').textContent='看静图';status('正在加载动态…');
  motion(k,stamp,motionLoad.signal,name);
 };
 $('light').title='切换配饰：'+(facet(k)?.lightInfo||'配饰');
 for(const [id,field] of [['light','light'],['wardrobe','inner']]){
  const btn=$(id);
  btn.onclick=()=>{
   if(!playable||stamp!==token||!facet(k)?.[field]?.length)return;
   const on=btn.getAttribute('aria-pressed')!=='true';
   btn.setAttribute('aria-pressed',String(on));
   if(model)applyTrim(k);else if(!motionLoad&&on)startTrack('idle');
  };
 }
 $('interact').onclick=()=>startTrack('click');
 $('crop').onclick=()=>startTrack(facet(k)?.track);
 $('quality').onclick=()=>{
  if(!playable||stamp!==token)return;
  reset();
  if(motionLoad){
   clearMovie();layoutStage();$('quality').textContent='播放动态';
   $('subtitle').textContent=originalURL?caption(k):position()+'预览';
   status(originalURL?'':'正在打开大图…');return;
  }
  const choice=tab==='pose'?actionFilter:'';
  startTrack(choice==='zoom'?facet(k)?.track:choice==='click'?'click':'idle');
 };
}
bar.onclick=()=>{if(bar.textContent.includes('重试'))show()};
toggle.onclick=()=>{play(!running);pauseSound(!running)};
modes.onchange=()=>{if(model)try{primeSound();reset();chooseAction(+modes.value)}catch{fallback()}};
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
const actions={all:'全部',live:'可动',click:'互动',zoom:'特写',both:'两者都有',light:'轻装',ornament:'配饰',still:'仅静图'};
let formFilter='all',actionFilter='all';
const facet=k=>rows[k]?.[11];
const formLabel=k=>{
 const f=facet(k);
 return f?forms[f.form]+(f.guess?'*':''):'';
};
const shortLabel=k=>formLabel(k).replace('丽人·10星','丽人').replace('8 星','8星');
function supports(k,action){
 const f=facet(k),live=!!rows[k][10]?.[3];
 if(action==='light')return !!f?.inner?.length;
 if(action==='ornament')return !!f?.light?.length;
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
   f.form==='skin'?'时装 换装':'',f.inner?'轻装 贴身':'',f.light?'配饰':'',f.click?'互动':'',f.zoom?'特写':'',supports(k,'live')?'动态 可动':'仅静图'].join(' '));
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
 if(group)faces=[...characters.values()].map(arr=>preferenceOrder(arr.filter(matches))).filter(a=>a.length);
 else faces=(tab==='fav'?[...likes].reverse():pose?[...characters.values()].flat():keys.filter(k=>rows[k][0]===tab)).filter(matches).map(k=>[k]);
 flat=faces.flat();count=0;disconnect(grid);disconnect(grid);grid.replaceChildren();
 $('total').textContent=(group?faces.length+' 位 · ':'')+flat.length+' 幅';
 $('resume').hidden=!rows[recent]||(active&&!flat.includes(recent));
 $('explain').hidden=!pose||!flat.some(k=>facet(k)?.guess||facet(k)?.inferred);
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
  note.textContent=[formLabel(k),f.click?'互动':'',f.zoom?(f.inferred?'特写*':'特写'):'',!f.click&&!f.zoom?(supports(k,'live')?'可动':'仅静图'):''].filter(Boolean).join('  /  ');
 }
 if(arr.some(id=>facet(id)?.inner?.length)){
  const label=document.createElement('span');label.className='layer-badge';label.textContent='轻装';
  if(group){
   label.textContent='轻装 ›';label.title='查看支持轻装的版本';
   label.classList.add('jump-layer');
   label.onclick=e=>{e.stopPropagation();const list=arr.filter(id=>facet(id)?.inner?.length);open(list[0],list)};
  }
  button.querySelector('.tile')?.append(label);
 }
 button.append(note);
}
$('resetFilters').onclick=resetFilters;

// Only whole original versions of the exact same outfit; never splice different rigs.
const editions=new Map(),chosen=new Map(),selection=$('editionList'),pin=$('pinEdition');
for(const k of keys)if(facet(k)){
 const group=rows[k][2];if(!editions.has(group))editions.set(group,[]);
 editions.get(group).push(k);
}
for(const k of cryptoRead('editions',[]))if(facet(k))chosen.set(rows[k][2],k);
function preferenceOrder(list){
 const out=list.slice(),done=new Set();
 for(let i=0;i<out.length;i++){
  const group=rows[out[i]][2],pick=chosen.get(group);
  if(!pick||done.has(group))continue;
  done.add(group);const j=out.indexOf(pick,i);
  if(j>i)[out[i],out[j]]=[out[j],out[i]];
 }
 return out;
}
function showEditions(k){
 const group=rows[k][2],peers=facet(k)?editions.get(group):null;
 const same=peers?.filter(x=>sequence.includes(x))||[];
 $('editionBar').hidden=same.length<2;selection.replaceChildren();
 if(same.length<2)return;
 const preferred=chosen.get(group);
 for(const id of same){
  const b=document.createElement('button');b.type='button';
  const variant=details[id].version,dup=same.filter(v=>details[v].version===variant);
  b.textContent=variant+(dup.length>1?' '+(dup.indexOf(id)+1):'')+(preferred===id?' ★':'');
  b.setAttribute('aria-pressed',String(id===k));
  b.onclick=()=>{
   if(id===current)return;
   const zoomState=[z,x,y];pos=sequence.indexOf(id);show();
   [z,x,y]=zoomState;apply();
  };
  selection.append(b);
 }
 const active=selection.querySelector('[aria-pressed=true]');
 selection.scrollLeft=active.offsetLeft-selection.offsetLeft-(selection.clientWidth-active.offsetWidth)/2;
 pin.setAttribute('aria-pressed',String(preferred===k));
 pin.textContent=preferred===k?'取消首选':'设为首选';
 pin.onclick=()=>{
  if(chosen.get(group)===k)chosen.delete(group);else chosen.set(group,k);
  const stored=cryptoWrite('editions',[...chosen.values()]);
  dirty=true;showEditions(k);toast(!stored?'仅本次浏览有效':chosen.has(group)?'同款优先显示此版本':'已取消首选');
 };
}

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
 present(k,++token);showEditions(k);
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
window.addEventListener('keydown',e=>{if(viewer.open&&!sheet.open&&!soundPanel.open){if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}});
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


// User-selected media stays in the browser. Persist only the matching clips,
// encrypted with a domain-separated key, never the full source file.
let database;
function openVoiceDB(){
 if(!database)database=new Promise((resolve,reject)=>{
  const request=indexedDB.open('vault.bf851f053e.clips',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('audio');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('storage'));
 }).catch(e=>{database=null;throw e});
 return database;
}
async function voiceTx(mode,callback){
 const db=await openVoiceDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('audio',mode);
  tx.onabort=()=>reject(tx.error||Error('storage'));
  const request=callback(tx.objectStore('audio'));
  tx.oncomplete=()=>resolve(request?.result);
 });
}
const voiceKey=id=>pack.index[id][2];
const voiceVersion=()=>pack.cacheTag||[pack.size,Object.keys(pack.index).length,voiceKey(Object.keys(pack.index)[0])].join(':');
const cacheAuth=id=>new TextEncoder().encode(voiceVersion()+'-'+voiceKey(id));
async function rememberSource(file,signal,progress){
 const ids=Object.keys(pack.index),batch=16;
 for(let i=0;i<ids.length;i+=batch){
  if(signal.aborted)return;
  const records=await Promise.all(ids.slice(i,i+batch).map(async id=>{
   const bytes=await fileBytes(file,id);
   const iv=crypto.getRandomValues(new Uint8Array(12)),additionalData=cacheAuth(id);
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},deviceKey,bytes);
   return [voiceKey(id),{iv,cipher}];
  }));
  if(signal.aborted)return;
  await voiceTx('readwrite',s=>{
   for(const [key,entry] of records)s.put(entry,key);
   if(i+batch>=ids.length)s.put(voiceVersion(),'ready');
  });
  progress(Math.min(100,Math.floor(100*(i+batch)/ids.length)));
 }
}
async function deviceBytes(id){
 const record=await voiceTx('readonly',s=>s.get(voiceKey(id)));
 if(!record)throw Error('storage');
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv,additionalData:cacheAuth(id)},deviceKey,record.cipher);
 return new Uint8Array(bytes);
}

// On-demand playback from local files, opt-in encrypted storage or the keyed media catalog.
const soundPanel=$('soundPanel'),sourcePick=$('sourcePick'),soundButton=$('sound');
let soundFile=null,audio=null,voiceNode=null,soundGeneration=0;
const pack=data.voicePack;
function inflateBlock(src,out){
 let i=0,j=0;
 const length=base=>{
  if(base===15){let extra;do{if(i>=src.length)throw Error('length');extra=src[i++];base+=extra}while(extra===255)}
  return base;
 };
 while(i<src.length){
  const head=src[i++],n=length(head>>>4);
  if(i+n>src.length||j+n>out.length)throw Error('literal');
  out.set(src.subarray(i,i+n),j);i+=n;j+=n;
  if(i===src.length)break;
  const d=src[i++]|src[i++]<<8,m=length(head&15)+4;
  if(!d||d>j||j+m>out.length)throw Error('distance');
  for(let k=0;k<m;k++){out[j]=out[j-d];j++}
 }
 if(j!==out.length)throw Error('block');
}
async function fileBytes(file,id){
 const [start,length]=pack.index[id];
 return new Uint8Array(await file.slice(start,start+length).arrayBuffer());
}
async function clipBank(file,id){return unpackVoice(await fileBytes(file,id),id)}
async function unpackVoice(bytes,id){
 const [start,length,digest,offset,...blocks]=pack.index[id];
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 if([...hash.slice(0,12)].map(n=>n.toString(16).padStart(2,'0')).join('')!==digest)throw Error('version');
 const total=blocks.reduce((s,n,i)=>s+(i%2?0:n),0);
 if(total>16*1024*1024)throw Error('size');
 const body=new Uint8Array(total);
 for(let i=0,src=0,dest=0;i<blocks.length;i+=2){
  const n=blocks[i],p=blocks[i+1]||n,chunk=bytes.subarray(src,src+p);
  if(blocks[i+1])inflateBlock(chunk,body.subarray(dest,dest+n));else body.set(chunk,dest);
  src+=p;dest+=n;
 }
 return body.subarray(offset);
}
const steps=[7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767];
function readIma(payload,channels,samples,rate){
 const out=audio.createBuffer(channels,samples,rate),v=new DataView(payload.buffer,payload.byteOffset,payload.length);
 const delta=[-1,-1,-1,-1,2,4,6,8];
 for(let ch=0;ch<channels;ch++){
  const channel=out.getChannelData(ch);
  for(let i=0,base=0;i<samples;i+=64,base+=36*channels){
   const offset=base+4*ch;
   let sample=v.getInt16(offset,true),idx=Math.min(v.getUint8(offset+2),88);
   channel[i]=sample/32768;
   for(let j=0;j<63&&i+j+1<samples;j++){
    const n=(payload[offset+4*channels*(1+(j>>3))+((j>>1)&3)]>>((j&1)*4))&15;
    const s=steps[idx],diff=(s>>3)+((n&4)?s:0)+((n&2)?s>>1:0)+((n&1)?s>>2:0);
    sample=Math.max(-32768,Math.min(32767,sample+(n&8?-diff:diff)));
    idx=Math.max(0,Math.min(88,idx+delta[n&7]));channel[i+j+1]=sample/32768;
   }
  }
 }
 return out;
}
const oggCrc=Uint32Array.from({length:256},(_,i)=>{
 let n=i<<24;for(let j=0;j<8;j++)n=(n<<1)^((n>>>31)*0x04c11db7);return n;
});
function vorbisStream(payload,channels,samples,rate,setup){
 const pages=[],code=pack.codec[setup.toString(16)];
 if(!code)throw Error('codec');
 const magic=[118,111,114,98,105,115];
 const add=(parts,granule,flags)=>{
  const laces=[];
  let size=0;
  for(const p of parts){size+=p.length;let n=p.length;while(n>=255){laces.push(255);n-=255}laces.push(n)}
  if(laces.length>255)throw Error('page');
  const b=new Uint8Array(27+laces.length+size),v=new DataView(b.buffer);
  b.set([79,103,103,83,0,flags]);v.setUint32(6,granule,true);v.setUint32(14,1,true);
  v.setUint32(18,pages.length,true);b[26]=laces.length;b.set(laces,27);
  let pos=27+laces.length;
  for(const p of parts){b.set(p,pos);pos+=p.length}
  let crc=0;for(const n of b)crc=(crc<<8)^oggCrc[(crc>>>24)^n];
  v.setUint32(22,crc,true);pages.push(b);
 };
 const ident=new Uint8Array(30);ident.set([1,...magic]);ident[11]=channels;
 new DataView(ident.buffer).setUint32(12,rate,true);ident[28]=0xb8;ident[29]=1;
 add([ident],0,2);
 add([new Uint8Array([3,...magic,0,0,0,0,0,0,0,0,1]),Uint8Array.from(atob(code),s=>s.charCodeAt(0))],0,0);
 let parts=[],granule=0,last=0,laces=0;
 for(let i=0;i+2<=payload.length;){
  const n=payload[i]+256*payload[i+1];i+=2;
  if(!n||n===65535)break;
  if(n>payload.length-i)throw Error('packet');
  const part=payload.subarray(i,i+n);i+=n;
  const count=1+Math.floor(n/255);
  if(laces+count>240){add(parts,Math.min(granule,samples),0);parts=[];laces=0}
  const block=part[0]&2?2048:256;
  if(last)granule+=(last+block)/4;
  last=block;parts.push(part);laces+=count;
 }
 if(!parts.length)throw Error('empty');
 add(parts,samples,4);
 const bytes=new Uint8Array(pages.reduce((s,b)=>s+b.length,0));
 let pos=0;for(const b of pages){bytes.set(b,pos);pos+=b.length}
 return bytes.buffer;
}
async function decodeBank(b){
 const v=new DataView(b.buffer,b.byteOffset,b.length),u=i=>v.getUint32(i,true);
 if(u(0)!==0x35425346||u(4)!==1||u(8)!==1)throw Error('format');
 const dataStart=60+u(12)+u(16),samples=u(64)>>>2,format=u(24);
 let channels=1+((b[60]>>5)&3),rate=[4000,8000,11000,11025,16000,22050,24000,32000,44100,48000,96000][b[60]>>1&15],setup;
 if(b[60]&1)for(let i=68;i<dataStart;){
  const x=u(i),type=x>>>25;i+=4;
  if(type===1)channels=b[i];if(type===2)rate=u(i);if(type===11)setup=u(i);
  if(!(x&1))break;i+=(x>>>1)&0xffffff;
 }
 if(channels>2||!rate||!samples||samples>rate*180)throw Error('duration');
 const payload=b.subarray(dataStart,dataStart+u(20));
 if(format===7)return readIma(payload,channels,samples,rate);
 if(format===15)return audio.decodeAudioData(vorbisStream(payload,channels,samples,rate,setup));
 throw Error('unsupported');
}
let muted=read('voiceMuted',false)===true,cacheReady=false,sourceVersion=0,saveJob=null;
let lastKind='',voiceRequest=null,cacheNote='',readyCheck=null;
const counters=new Map();
function hasAudio(){return !!(soundFile||cacheReady||pack.remote)}
function primeSound(){
 if(muted)return;
 try{
  audio??=new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state==='suspended'||audio.state==='interrupted')audio.resume().catch(()=>{});
 }catch{soundButton.textContent='不支持音频'}
}
function stopSound(){
 soundGeneration++;lastKind='';
 voiceRequest?.abort();voiceRequest=null;
 if(voiceNode){voiceNode.onended=null;voiceNode.stop();voiceNode.disconnect();voiceNode=null}
 soundButton.dataset.playing='false';
}
function pauseSound(paused){
 if(!audio||(!voiceNode&&!voiceRequest))return;
 (paused?audio.suspend():audio.resume()).catch(()=>{});
}
function voiceList(kind){
 const own=facet(current)?.voice?.[kind];
 if(own?.length)return own;
 if(kind!=='idle'||!facet(current))return [];
 // A costume with no greeting may borrow a greeting from the same character.
 const alt=characters.get(idOf(current))?.find(k=>facet(k)?.voice?.idle?.length);
 return facet(alt)?.voice?.idle||[];
}
function voiceKind(){
 const n=model?.action?.name;
 if(n==='click')return 'click';
 if(n&&n===facet(current)?.track)return 'zoom';
 if(/^play/i.test(n))return 'item';
 return 'idle';
}
function refreshSound(){
 const any=voiceList('idle').length||Object.keys(facet(current)?.voice||{}).length;
 soundButton.textContent=muted?'已静音':!hasAudio()?'配音':!any?'无配音':'配音开';
 const source=soundFile?'已连接本机安装包。':cacheReady?'已连接本机配音。':pack.remote?'原声按需加载，无需选择安装包。':'请选择 10014 版安装包，无需安装。仅在本机读取，不上传。';
 $('soundInfo').textContent=source+(!any?'这个造型没有匹配的语音。':hasAudio()?'点开角色、切换造型或选择动作时，自动播放对应语音。':'');
 $('sourceLabel').textContent=soundFile||cacheReady?'更换安装包':pack.remote?'改用本机安装包':'选择本机安装包';
 $('sourceLabel').hidden=false;
 $('rememberVoice').hidden=!soundFile||cacheReady||!!saveJob;
 $('cacheNote').textContent=cacheNote||(!cacheReady&&soundFile?'可只保存匹配的配音，约 '+Math.ceil(Object.values(pack.index).reduce((s,v)=>s+v[1]+28,0)/1e6)+' MB。保存后在同一浏览器重开不用再选文件。':'');
 $('forgetVoice').hidden=!soundFile&&!cacheReady;
 $('forgetVoice').textContent=cacheReady||saveJob?'移除本机配音':'断开';
 $('muteVoice').textContent=muted?'打开配音':'静音';
 $('voiceSamples').replaceChildren();
 if(hasAudio())for(const [kind,title] of Object.entries({idle:'待机',click:'互动',item:'道具',zoom:'特写'})){
  if(!voiceList(kind).length)continue;
  const b=document.createElement('button');b.textContent=title;b.onclick=()=>{setMute(false);syncSound(kind)};
  $('voiceSamples').append(b);
 }
}
function setMute(value){
 muted=value;save('voiceMuted',muted);stopSound();refreshSound();
}
async function syncSound(kind=voiceKind(),startAction=false){
 if(startAction&&kind==='idle'&&lastKind===kind)return;
 stopSound();const list=voiceList(kind);
 if(hasAudio()&&!muted)soundButton.textContent=list.length?'配音开':'无配音';
 if(muted||!list.length||document.hidden)return;
 const ticket=soundGeneration;
 if(!hasAudio()&&!readyCheck)return;
 primeSound();if(!audio)return;
 if(!hasAudio())await readyCheck;
 if(ticket!==soundGeneration||!hasAudio())return;
 const sequenceKey=list[0],n=counters.get(sequenceKey)||0,id=list[n%list.length];
 counters.set(sequenceKey,n+1);lastKind=kind;
 const request=voiceRequest=new AbortController();
 try{
  let bytes;
  if(soundFile)bytes=await fileBytes(soundFile,id);
  else if(cacheReady)bytes=await deviceBytes(id).catch(err=>{if(!pack.remote?.[id])throw err});
  if(!bytes)bytes=await pull(pack.remote[id],request.signal,pack.revision);
  if(ticket!==soundGeneration)return;
  const bank=await unpackVoice(bytes,id);
  if(ticket!==soundGeneration)return;
  const buffer=await decodeBank(bank);
  if(ticket!==soundGeneration||document.hidden)return;
  const node=audio.createBufferSource();node.buffer=buffer;node.connect(audio.destination);
  node.onended=()=>{node.disconnect();if(node===voiceNode){voiceNode=null;soundButton.dataset.playing='false'}};
  voiceNode=node;node.start();soundButton.dataset.playing='true';
  if(audio.state!=='running')soundButton.textContent='点此发声';
 }catch(e){
  if(ticket!==soundGeneration)return;
  lastKind='';soundButton.textContent='配音未播';
  $('soundInfo').textContent=e.message==='version'?'安装包版本不匹配，请选择原来的 10014 版。':'这条语音暂时无法播放，请重试。';
 }finally{if(voiceRequest===request)voiceRequest=null}
}
soundButton.onclick=()=>{
 if(soundButton.textContent==='点此发声'){primeSound();soundButton.textContent='配音开';return}
 refreshSound();soundPanel.showModal();
};
$('sourceLabel').onclick=()=>{if(!muted)primeSound();sourcePick.click()};
sourcePick.onchange=async()=>{
 const file=sourcePick.files?.[0];sourcePick.value='';if(!file)return;
 const ticket=++sourceVersion;
 try{
  if(file.size!==pack.size)throw Error('version');
  await clipBank(file,Object.keys(pack.index)[0]);
  if(ticket!==sourceVersion)return;
  stopSound();soundFile=file;cacheNote='';refreshSound();syncSound();
 }catch{$('soundInfo').textContent='不是原来的 10014 版安装包，请重新选择。'}
};
$('muteVoice').onclick=()=>{setMute(!muted);if(!muted)syncSound()};
$('rememberVoice').onclick=async()=>{
 if(!soundFile||saveJob||cacheReady)return;
 const job=saveJob=new AbortController();
 cacheNote='正在加密保存，请暂时不要关闭页面。';refreshSound();
 try{
  await rememberSource(soundFile,job.signal,p=>{
   if(job.signal.aborted)return;
   cacheNote='正在加密保存 '+p+'%';$('cacheNote').textContent=cacheNote;
  });
  if(job.signal.aborted)return;
  cacheReady=true;soundFile=null;cacheNote='已保存在这台设备。清除网站数据后需要重新选择。';
 }catch{
  if(!job.signal.aborted){
   cacheNote='浏览器存储不可用或空间不足。当前页面仍可播放。';
   await voiceTx('readwrite',s=>s.clear()).catch(()=>{});
  }
 }finally{if(saveJob===job){saveJob=null;refreshSound()}}
};
$('forgetVoice').onclick=async()=>{
 ++sourceVersion;stopSound();saveJob?.abort();saveJob=null;soundFile=null;cacheReady=false;
 cacheNote='';refreshSound();
 try{await voiceTx('readwrite',s=>s.clear())}
 catch{cacheNote='已断开。如需移除缓存，请清除网站数据。';refreshSound()}
};
$('closeSound').onclick=()=>soundPanel.close();
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSound()});
window.addEventListener('pagehide',stopSound);
readyCheck=voiceTx('readonly',s=>s.get('ready')).then(v=>{
 if(!sourceVersion&&v===voiceVersion()){cacheReady=true;if(viewer.open)refreshSound()}
}).catch(()=>{}).finally(()=>{readyCheck=null});

// One world-space view for the still, the player and all scenery layers.
const board=document.createElement('div'),backdrop=document.createElement('div');
board.id='board';backdrop.id='backdrop';backdrop.setAttribute('aria-hidden','true');
stage.prepend(board);board.append(backdrop,screen,photo);
const scenes=$('scenes'),crop=$('crop'),sceneGroups=new Map();
let sceneMode='auto';
function isOriginal(){
 return sceneMode==='auto'||(sceneMode!=='off'&&rows[sceneMode]?.[12]?.bg?.join()===rows[current]?.[12]?.bg?.join());
}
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
  if(isOriginal()&&id===rows[current][12].front)img.className='foreground';
  previewInto(img,id,false,true);backdrop.append(img);
 }
 if(model){tickTime=0;loadSceneParts()}
 layoutStage();
}
function selectArt(k){
 const r=rows[k],pose=r[0]==='pose';
 if(sceneMode!=='off')sceneMode='auto';
 $('interact').hidden=!facet(k)?.click;
 crop.hidden=!facet(k)?.zoom;
 crop.textContent=facet(k)?.inferred?'特写*':'特写';
 crop.title=facet(k)?.inferred?'按现有动作推定，尚未核实':'播放特写动作';
 refreshSound();
 $('viewOptions').hidden=!pose;
 $('light').hidden=!facet(k)?.light?.length;
 $('wardrobe').hidden=!facet(k)?.inner?.length;
 $('wardrobe').setAttribute('aria-pressed','false');
 $('light').setAttribute('aria-pressed','false');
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
 highlightAction();
 const w=stage.clientWidth,h=stage.clientHeight;
 if(!w||!h)return;
 const layers=[...backdrop.children],has=layers.length>0,manual=!isOriginal();
 const sceneBox=has&&!manual?meta.scene:null;
 if(model)model.sceneBox=sceneBox;
 const view=framing(sceneBox||model?.box||meta.fit||meta.box,w,h);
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
function frameCard(img,k){
 const meta=rows[k][12];
 if(!meta||rows[k][0]!=='pose')return;
 const [x,y,w,h]=meta.box;
 const v=framing(meta.fit||meta.box,100,125);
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
 if(!codeBundle)codeBundle=fetch('single.txt?v=voice7',{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'}).then(r=>{
  if(!r.ok)throw Error('offline');return r.text()
 }).catch(e=>{codeBundle=null;throw e});
 return codeBundle;
}
async function prepareCG(k,r,id){
 const [file,offset,pageKey]=r[10];
 const signal=exportController.signal;
 const [base,packed,texture]=await Promise.all([playerText(),pull(file,signal),pull(rows[pageKey][7],signal)]);
 if(ticket!==id)return;
 const data={a:await as64(packed),b:await as64(texture),cut:offset,reference:r[12]?.fit||r[12]?.box,track:facet(k)?.track,guess:facet(k)?.inferred,index:model&&modes.selectedIndex>=0?modes.selectedIndex:null,speed:$('rate').value};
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

// Bulk operations only run on an explicit click. The storage cache contains
// authenticated ciphertext only; no URL fragment, key, or clear media.
(()=>{
 const panel=$('bulk'),button=$('cacheAll'),state=$('bulkState'),meter=$('bulkProgress'),clear=$('clearOffline');
 const cacheName='moon.bf851f053e.media.1',shellName='moon.bf851f053e.shell.10';
 const shellFiles=['index.html','page.css?v=local10','library.js?v=local10','catalog.bin?v=local10','inflate.js','runtime.js','single.txt?v=voice7','licenses.txt'];
 const remote=new Set(Object.values(pack.remote||{}));
 const all=new Set();
 for(const row of Object.values(rows)){
  all.add(row[6]);all.add(row[7]);if(row[10])all.add(row[10][0]);
 }
 const groups={all:'全部图片',pose:'角色立绘',scene:'剧情与其他',bg:'背景贴图',art:'角色图集'};
 const choices=Object.fromEntries(Object.keys(groups).map(t=>[t,t==='all'?keys:keys.filter(k=>rows[k][0]===t)]));
 const zipGroup=$('zipGroup'),zipStart=$('zipBuild'),zipSave=$('zipSave'),zipState=$('zipState'),zipProgress=$('zipProgress');
 for(const [k,label] of Object.entries(groups))zipGroup.add(new Option(label+' · '+choices[k].length+' 张',k));
 const list=[...new Set([...all,...remote])],expected=new Set(list);
 const supported='serviceWorker' in navigator&&'caches' in window&&window.isSecureContext;
 const size=n=>n>=1e9?(n/1e9).toFixed(2)+' GB':(n/1e6).toFixed(1)+' MB';
 $('offlineSize').textContent='约 '+size(897000000+Object.values(pack.index).reduce((n,x)=>n+x[1]+28,0));
 $('offlineInfo').textContent=keys.length+' 张图片 · '+choices.pose.filter(k=>rows[k][10]?.[3]).length+' 套动态立绘 · '+remote.size+' 段配音';
 const forExport=()=>navigator.storage.getDirectory().then(root=>root.getDirectoryHandle('moon-bf851f053e-export',{create:true}));
 // Clean only old private scratch files if the previous tab was killed.
 async function cleanDrafts(){
  if(!navigator.storage?.getDirectory)return;
  const dir=await forExport();
  for await(const [name,handle] of dir.entries()){
   if(handle.kind!=='file'||!/^photos-[a-f0-9-]{36}\.zip$/.test(name)||name===draft?.name)continue;
   if(Date.now()-(await handle.getFile()).lastModified>6*3600000)await dir.removeEntry(name);
  }
 }
 meter.max=list.length;
 let job=null,zipJob=null,readSeq=0;
 function count(n){
  meter.value=n;clear.hidden=!n;
  return n+' / '+list.length+'　'+Math.floor(100*n/list.length)+'%';
 }
 const known=async cache=>new Set((await cache.keys()).map(r=>new URL(r.url).pathname.split('/').pop().slice(0,-4)).filter(id=>expected.has(id)));
 async function inspect(){
  if(job)return;
  const seq=++readSeq;
  if(!supported){button.disabled=true;state.textContent='当前浏览器不支持离线保存。请用系统浏览器，或在下方导出 ZIP。';return}
  try{
   const done=await known(await caches.open(cacheName));
   const shell=await caches.open(shellName);
   const ready=done.size===list.length&&!!(await navigator.serviceWorker.getRegistration('./'))&&(await Promise.all(shellFiles.map(p=>shell.match(p)))).every(Boolean);
   if(job||seq!==readSeq)return;
   const progress=count(done.size);
   state.textContent=ready?'下载完成 · '+progress:done.size?'已保存 '+progress+'，可继续下载。':'建议使用 Wi-Fi，下载时请保持页面打开。';
   button.textContent=ready?'检查离线内容':done.size?'继续下载':'下载整本图鉴';
  }catch{state.textContent='浏览器未允许离线存储，可改用下方 ZIP。'}
 }
 $('downloadAll').onclick=()=>{panel.showModal();inspect();cleanDrafts().catch(()=>{})};
 $('bulkClose').onclick=()=>panel.close();
 function controls(){
  button.disabled=!!zipJob||!supported;clear.disabled=!!job||!!zipJob;
  zipStart.disabled=!!job;zipGroup.disabled=!!zipJob||!!job;
  $('downloadAll').classList.toggle('working',!!job||!!zipJob);
 }
 async function prepareShell(signal){
  const registration=await navigator.serviceWorker.register('./offline.js',{scope:'./',updateViaCache:'none'});
  if(!registration.active)await navigator.serviceWorker.ready;
  const cache=await caches.open(shellName);
  await cache.addAll(shellFiles.map(p=>new Request(p,{signal,cache:'no-cache',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})));
 }
 async function limited(signal,fn){
  const ctrl=new AbortController(),cancel=()=>ctrl.abort();
  const timeout=setTimeout(cancel,45000);
  signal.addEventListener('abort',cancel,{once:true});
  try{signal.throwIfAborted();return await fn(ctrl.signal)}
  finally{signal.removeEventListener('abort',cancel);clearTimeout(timeout)}
 }
 async function download(){
  if(job){job.abort();return}
  if(zipJob||!supported)return;
  ++readSeq;const owner=job=new AbortController(),signal=owner.signal;
  button.textContent='暂停下载';state.textContent='正在检查手机上的离线内容…';controls();
  let saved=0,reason,wake;
  try{
   wake=await navigator.wakeLock?.request('screen').catch(()=>null);
   const cache=await caches.open(cacheName),done=await known(cache);saved=done.size;count(saved);
   await limited(signal,prepareShell);
   const queue=list.filter(id=>!done.has(id));
   let cursor=0,failures=0;
   async function worker(){
    while(!signal.aborted&&cursor<queue.length){
     const id=queue[cursor++];
     try{
      await limited(signal,s=>pull(id,s,remote.has(id)?pack.revision:'',cache));
      state.textContent=(remote.has(id)?'正在保存配音　':'正在保存图片与动态　')+count(++saved);
      failures=0;
     }catch(e){
      if(signal.aborted)return;
      if(e.name==='QuotaExceededError'||e.name==='OperationError'||++failures>=4){reason=e;owner.abort();return}
     }
    }
   }
   await Promise.all(Array.from({length:4},worker));
   if(reason)throw reason;
   const actual=await known(cache);saved=actual.size;
   if(saved!==list.length&&!signal.aborted)throw Error('incomplete');
   state.textContent=(saved===list.length?'下载完成，断网也能打开。':'已暂停，进度已保留。')+' '+count(saved);
  }catch(e){
   state.textContent=(e.name==='QuotaExceededError'?'可用空间不足。':reason||!signal.aborted?'部分文件未下载，请检查网络后继续。':'已暂停。')+' 已保存 '+count(saved);
  }finally{
   wake?.release().catch(()=>{});job=null;controls();
   button.textContent=saved===list.length?'检查离线内容':saved?'继续下载':'重新下载';
  }
 }
 button.onclick=download;
 clear.onclick=async()=>{
  if(job||zipJob||!confirm('仅移除本浏览器内下载的离线图鉴？不会删除收藏和已保存的 ZIP。'))return;
  await Promise.all([caches.delete(cacheName),caches.delete(shellName)]);inspect();
 };
 // Write one entry at a time. If the browser lacks a disk-backed stream, cap
 // each independent ZIP and let the user save it before making the next one.
 let draft=null,offset=0,part=1,small=false;
 async function discard(d,delay=0){
  if(!d)return;
  const release=async()=>{
   if(d.url)URL.revokeObjectURL(d.url);
   if(d.dir)await d.dir.removeEntry(d.name).catch(()=>{});
  };
  if(delay)setTimeout(release,delay);else await release();
 }
 const safeName=s=>s.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,105);
 function resetZip(){
  if(zipJob)return;
  discard(draft,draft?.clicked?90000:0);draft=null;
  zipSave.hidden=true;zipSave.removeAttribute('href');zipStart.hidden=false;zipStart.textContent='准备图片 ZIP';
  zipProgress.hidden=true;zipState.textContent='';offset=0;part=1;small=false;
 }
 zipGroup.onchange=resetZip;
 zipSave.onclick=()=>{if(draft){draft.clicked=true;zipState.textContent=offset?'保存此包后，点「继续打包」处理剩余图片。':'请在浏览器的下载列表中查看保存进度。'}};
 async function storage(d){
  if(small||!navigator.storage?.getDirectory)return null;
  try{
   d.dir=await forExport();
   d.name='photos-'+crypto.randomUUID()+'.zip';
   d.file=await d.dir.getFileHandle(d.name,{create:true});
   if(!d.file.createWritable)throw Error('no stream');
   return await d.file.createWritable();
  }catch{await discard(d);d.dir=null;return null}
 }
 zipStart.onclick=async()=>{
  if(zipJob){zipJob.abort();return}
  if(job)return;
  if(draft&&offset&&!draft.clicked){zipState.textContent='请先保存已生成的分包。';return}
  const ctrl=zipJob=new AbortController(),signal=ctrl.signal;
  controls();zipStart.textContent='取消打包';zipSave.hidden=true;zipSave.removeAttribute('href');
  await discard(draft,draft?.clicked?90000:0);draft=null;
  const d={},kind=zipGroup.value,items=choices[kind],first=offset;
  let writer,total=0,next=first,finished=false,err;
  zipProgress.max=items.length;zipProgress.value=first;zipProgress.hidden=false;
  try{
   writer=await storage(d);small=!writer;
   const chunks=[],pending=[];
   const zip=new fflate.Zip((error,b,final)=>{
    if(error){err=error;return}
    pending.push(b);total+=b.length;if(final)finished=true;
   });
   async function flush(){
    if(err)throw err;
    if(!pending.length)return;
    const chunk=new Blob(pending.splice(0));
    if(writer)await writer.write(chunk);else chunks.push(chunk);
   }
   while(next<items.length){
    signal.throwIfAborted();
    const slice=items.slice(next,next+3);
    const batch=await Promise.all(slice.map(k=>limited(signal,s=>pull(rows[k][7],s))));
    for(const [i,k] of slice.entries()){
     signal.throwIfAborted();
     const r=rows[k],ext=imageType(batch[i])==='image/png'?'png':'webp';
     const title=String(next+1).padStart(4,'0')+'_'+safeName(details[k].caption+'_'+r[1])+'.'+ext;
     const entry=new fflate.ZipPassThrough(groups[r[0]]+'/'+title);
     zip.add(entry);entry.push(batch[i],true);await flush();
     zipProgress.value=++next;
     zipState.textContent=(small?'分包 '+part+' · ':'')+next+' / '+items.length+' 张　'+size(total);
    }
    if(small&&total>=48*1024*1024)break;
   }
   zip.end();await flush();if(!finished)throw Error('incomplete archive');
   if(writer){await writer.close();writer=null}
   signal.throwIfAborted();
   const file=d.dir?await d.file.getFile():new Blob(chunks,{type:'application/zip'});
   if(file.size!==total||!total)throw Error('bad archive size');
   d.url=URL.createObjectURL(file);draft=d;
   zipSave.href=d.url;zipSave.download=safeName(data.title+'_'+groups[kind])+(first||next<items.length?'_'+part:'')+'.zip';
   zipSave.textContent='保存 ZIP · '+size(total);zipSave.hidden=false;
   offset=next<items.length?next:0;
   zipState.textContent=offset?'本包 '+(next-first)+' 张，剩余 '+(items.length-next)+' 张。':'已打包 '+items.length+' 张。请点下方按钮保存。';
   if(offset)part++;
   zipStart.hidden=!offset;
  }catch(e){
   ctrl.abort();if(writer)await writer.abort().catch(()=>{});await discard(d);
   if(e.name==='QuotaExceededError')small=true;
   zipState.textContent=e.name==='QuotaExceededError'?'空间不足，请重试分包下载。':e.name==='AbortError'?'打包已取消。':'打包中断，请检查网络和剩余空间后重试。';
  }finally{zipJob=null;controls();zipStart.textContent=offset?'继续打包':'准备图片 ZIP'}
 };
 panel.addEventListener('close',()=>{if(draft?.clicked&&!offset)resetZip()});
 window.addEventListener('pagehide',()=>{job?.abort();zipJob?.abort();if(!draft?.clicked)resetZip()});
})();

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
 const mediaCache='moon.bf851f053e.media.1';
 const assetPath=id=>'v/'+id[0]+'/'+id+'.bin';
 async function pull(id,signal,revision='',store=null){
  if(!/^(catalog|[a-f0-9]{28})$/.test(id))throw Error('Bad id');
  if(revision&&(!/^[a-f0-9]{40}$/.test(revision)||id==='catalog'))throw Error('Bad media revision');
  const base=revision?'https://raw.githubusercontent.com/jiyunfei150-del/luna-bf851f053e/'+revision+'/':'';
  const path=id==='catalog'?'catalog.bin?v=local10':base+assetPath(id);
  const decode=b=>crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12),additionalData:te.encode(id)},key,b.subarray(12));
  if(id!=='catalog'&&!store&&'caches' in window){
   try{
    const hit=await caches.match(assetPath(id),{cacheName:mediaCache});
    if(hit)return new Uint8Array(await decode(new Uint8Array(await hit.arrayBuffer())));
   }catch(e){
    if(e.name==='OperationError')await (await caches.open(mediaCache)).delete(assetPath(id));
   }
  }
  for(let n=0;n<2;n++){
   try{
    const res=await fetch(path,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal,cache:n?'reload':'default'});
    if(!res.ok)throw Error('Unavailable');
    const b=new Uint8Array(await res.arrayBuffer());
    const bytes=new Uint8Array(await decode(b));
    if(store)await store.put(assetPath(id),new Response(b));
    return bytes;
   }catch(e){if(signal?.aborted||['OperationError','QuotaExceededError'].includes(e.name)||n)throw e}
  }
 }
 try{
  msg.textContent='正在打开图鉴…';
  const ikm=await crypto.subtle.importKey('raw',material,'HKDF',false,['deriveKey']);
  const deviceKey=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:te.encode('local-only'),info:te.encode('voice-cache-v1')},ikm,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  key=await crypto.subtle.importKey('raw',material,'AES-GCM',false,['decrypt']);material.fill(0);
  const data=JSON.parse(td.decode(fflate.gunzipSync(await pull('catalog'))));
  document.title=data.title+' · 随身图鉴';
  document.querySelector('h1').append(document.createTextNode(data.title));
  document.querySelector('.edition').prepend(document.createTextNode(data.subtitle));
  startLibrary(data,pull,deviceKey);
  gate.remove();document.getElementById('library').hidden=false;
 }catch(e){
  msg.textContent=e.name==='OperationError'?'密钥不匹配，请使用完整的私人链接。':'暂时无法读取图鉴，请检查网络后重试。';
  document.getElementById('retry').hidden=false;
  document.getElementById('retry').onclick=()=>location.reload();
 }
})();
