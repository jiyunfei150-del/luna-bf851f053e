'use strict';
// No private fragment or list of gallery URLs is sent to this worker.
const root=new URL('./',self.location.href),shell='echo.bf851f053e.shell.2',store='echo.bf851f053e.media.2';
const entries=['index.html','echo.css','echo.js','downloads.js','shelf.bin','../inflate.js'].map(p=>new URL(p,root).pathname);
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(url.origin!==root.origin||req.method!=='GET')return;
 const part=url.pathname.slice(root.pathname.length);
 if(url.pathname.startsWith(root.pathname)&&/^_(media|check)\/[0-9a-f]{64}$/.test(part)){
  if(!['image','audio',''].includes(req.destination))return;
  event.respondWith((async()=>{
   const response=await caches.match(url.href,{cacheName:store,ignoreVary:true});
   return response||Response.error();
  })());
  return;
 }
 if(url.pathname===root.pathname)url.pathname+='index.html';
 if(!entries.includes(url.pathname))return;
 event.respondWith((async()=>{
  try{
   const r=await fetch(req);
   if(r.ok||r.status===304)return r;
  }catch{}
  const saved=await caches.match(url.href,{cacheName:shell,ignoreSearch:url.pathname===entries[0]});
  return saved||Response.error();
 })());
});
