'use strict';
async function makeDownloads(data,all,owner){
 const $=id=>document.getElementById(id),button=$('cacheAll'),state=$('bulkState'),progress=$('meter');
 const shell='echo.bf851f053e.shell.2',store='echo.bf851f053e.media.2';
 const files=['index.html','echo.css?v=pair3','echo.js?v=pair3','downloads.js?v=pair3','shelf.bin?v=pair3','../inflate.js'];
 const list=Object.keys(data.media),audio=new Set(data.ships.map(s=>s.audio).filter(Boolean));
 const official=all.filter(o=>o.save),support=window.isSecureContext&&'caches' in window&&'serviceWorker' in navigator;
 const size=n=>(n/1e6).toFixed(1)+' MB',total=urls=>size(urls.reduce((s,k)=>s+data.media[k].size,0));
 const href=p=>new URL(p,location.href).href;
 const controlled=()=>navigator.serviceWorker?.controller?.scriptURL===href('offline.js');
 const local=url=>'_media/'+data.media[url].id;
 let saved=new Set(),run=null,packing=null,draft=null,token=0;
 const path=url=>saved.has(url)&&controlled()?local(url):url;
 const info=$('offlineInfo');
 info.textContent=all.length+' 张图 · '+audio.size+' 段试听 · 下载流量约 '+total(list);
 $('zipInfo').textContent='官网图片 '+official.length+' 张 · 约 '+total(official.map(o=>o.pic))+' · 原图不压缩';
 progress.max=list.length;
 function paint(){
  progress.value=saved.size;$('forget').hidden=!saved.size;
  return saved.size+' / '+list.length+'　'+Math.floor(saved.size/list.length*100)+'%';
 }
 function busy(){
  $('forget').disabled=!!run||!!packing;button.disabled=!support||!!packing;
  $('zipBuild').disabled=!!run;$('downloadAll').classList.toggle('busy',!!(run||packing));
 }
 async function readCache(){
  const keys=new Set((await (await caches.open(store)).keys()).map(req=>req.url));
  return new Set(list.filter(url=>keys.has(href(local(url)))));
 }
 async function inspect(){
  if(run)return;
  const n=++token;
  busy();
  if(!support){state.textContent='请在支持离线缓存的系统浏览器中打开，或使用下方 ZIP。';return}
  try{
   const have=await readCache(),cache=await caches.open(shell);
   const ready=have.size===list.length&&controlled()&&(await Promise.all(files.map(p=>cache.match(p)))).every(Boolean);
   if(n!==token||run)return;
   saved=have;const count=paint();
   state.textContent=ready?'已离线保存 · '+count:have.size?'已保存 '+count+'，可以续传。':'建议连接 Wi-Fi，下载时请保持本页打开。';
   button.textContent=ready?'检查离线内容':have.size?'继续下载':'下载整本图鉴';
  }catch{state.textContent='浏览器没有允许离线存储，请尝试普通浏览窗口。'}
 }
 $('downloadAll').onclick=()=>{$('bulk').showModal();inspect()};
 $('bulkClose').onclick=()=>$('bulk').close();
 async function setup(signal){
  await navigator.serviceWorker.register('./offline.js',{scope:'./',updateViaCache:'none'});
  for(let i=0;i<120&&!controlled();i++){
   signal.throwIfAborted();await new Promise(r=>setTimeout(r,100));
  }
  if(!controlled())throw Error('worker');
  const cache=await caches.open(shell);
  await cache.addAll(files.map(f=>new Request(f,{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache',redirect:'error'})));
 }
 const request=(url,signal,opaque=false)=>fetch(url,{credentials:'omit',signal,mode:opaque?'no-cors':'cors',redirect:opaque?'follow':'error',referrerPolicy:'no-referrer'});
 async function limited(signal,fn){
  const ctrl=new AbortController(),abort=()=>ctrl.abort(),timer=setTimeout(abort,35000);
  signal.addEventListener('abort',abort,{once:true});
  try{signal.throwIfAborted();return await fn(ctrl.signal)}
  finally{signal.removeEventListener('abort',abort);clearTimeout(timer)}
 }
 async function saveOne(cache,url,signal){
  const opaque=new URL(url).hostname==='www.gacha.gg',r=await request(url,signal,opaque);
  if(opaque?r.type!=='opaque':!r.ok)throw Error('source');
  if(!opaque&&!audio.has(url)&&!r.headers.get('content-type')?.startsWith('image/'))throw Error('mime');
  // A no-cors response has no readable status. Decode it as an image before marking it complete.
  const tmp='_check/'+data.media[url].id;
  await cache.put(tmp,r);
  try{
   if(!audio.has(url)){
    const img=new Image();img.src=tmp;await img.decode();if(!img.naturalWidth)throw Error('empty');
   }else{
    const sample=await cache.match(tmp,{ignoreVary:true});
    if(!(await sample.blob()).size)throw Error('empty audio');
   }
   signal.throwIfAborted();
   const valid=await cache.match(tmp,{ignoreVary:true});
   if(!valid)throw Error('not cached');
   await cache.put(local(url),valid);saved.add(url);
  }finally{await cache.delete(tmp,{ignoreVary:true}).catch(()=>{})}
 }
 button.onclick=async()=>{
  if(run){run.abort();return}
  if(packing)return;
  ++token;run=new AbortController();const {signal}=run;
  let quota=false;
  button.textContent='暂停下载';state.textContent='正在准备离线入口…';busy();
  try{
   await limited(signal,setup);
   saved=await readCache();
   const cache=await caches.open(store),work=list.filter(u=>!saved.has(u));
   async function worker(){
    while(work.length&&!signal.aborted){
     const url=work.shift();
     try{await limited(signal,s=>saveOne(cache,url,s))}
     catch(e){if(e.name==='QuotaExceededError'){quota=true;run.abort()}}
     state.textContent='正在下载 · '+paint();
    }
   }
   await Promise.all([worker(),worker(),worker()]);
   saved=await readCache();
   state.textContent=(quota?'浏览器空间不足 · ':signal.aborted?'已暂停 · ':saved.size===list.length?'离线保存完成 · ':'部分未下载，点继续可重试 · ')+paint();
  }catch(e){state.textContent=signal.aborted?'已暂停 · '+paint():e.name==='QuotaExceededError'?'浏览器空间不足，请清理空间后再试。':'离线入口暂不可用，请联网后用系统浏览器重试。'}
  finally{run=null;busy();button.textContent=saved.size===list.length?'检查离线内容':saved.size?'继续下载':'重新下载'}
 };
 $('forget').onclick=async()=>{
  if(run||packing||!confirm('只清除这本图鉴的离线图片、音频和页面？收藏及浏览记录会保留。'))return;
  try{await Promise.all([caches.delete(store),caches.delete(shell)]);saved.clear();await inspect()}
  catch{state.textContent='未能清除，请检查浏览器设置。'}
 };
 const zip=$('zipBuild'),result=$('zipState'),save=$('zipSave');
 async function library(){
  if(window.fflate?.Zip)return;
  await new Promise((ok,fail)=>{
   const script=document.createElement('script');script.src='../inflate.js';
   script.onload=ok;script.onerror=fail;document.head.append(script);
  });
 }
 zip.onclick=async()=>{
  if(run)return;
  if(packing){packing.abort();return}
  if(draft)URL.revokeObjectURL(draft);
  save.hidden=true;save.removeAttribute('href');packing=new AbortController();
  const {signal}=packing;
  zip.textContent='取消打包';result.textContent='准备原图…';busy();
  let count=0;
  try{
   await library();const chunks=[];let error;
   const archive=new fflate.Zip((err,chunk)=>{if(err)error=err;else chunks.push(chunk)});
   for(const o of official){
    const bytes=await limited(signal,async s=>{
     const r=await request(path(o.pic),s);
     if(!r.ok||!r.headers.get('content-type')?.startsWith('image/'))throw Error('source');
     const b=new Uint8Array(await r.arrayBuffer());if(!b.length)throw Error('empty');
     return b;
    });
    const name=owner(o).name.replace(/[\\/:*?"<>|]/g,'_');
    const ext=new URL(o.pic).pathname.split('.').pop().toLowerCase();
    const part=new fflate.ZipPassThrough(name+'/'+name+'-'+o.kind+'-'+o.id+'.'+ext);
    archive.add(part);part.push(bytes,true);if(error)throw error;
    result.textContent='正在整理原图 · '+(++count)+' / '+official.length;
   }
   archive.end();if(error)throw error;
   const blob=new Blob(chunks,{type:'application/zip'});
   draft=URL.createObjectURL(blob);save.href=draft;save.download=data.game+'-官网原图.zip';
   save.textContent='保存 ZIP · '+size(blob.size);save.hidden=false;
   result.textContent=count+' 张已就绪，点上方保存。';
  }catch{result.textContent=signal.aborted?'已取消。':'第 '+(count+1)+' 张未能打包，可先完成离线保存再试。'}
  finally{packing=null;zip.textContent=save.hidden?'准备官网图片 ZIP':'重新打包';busy()}
 };
 if(support&&controlled())try{
  saved=await readCache();
  if(saved.size&&navigator.onLine&&!(await caches.match(files[2],{cacheName:shell}))){
   // Update only the offline page and encrypted metadata. Media IDs remain stable.
   limited(new AbortController().signal,setup).catch(()=>{});
  }
 }catch{}
 return {path};
}
