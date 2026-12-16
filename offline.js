'use strict';
// Only the gallery shell; other galleries under this origin keep their own fetches.
const root=new URL('./',self.location.href),shell='moon.bf851f053e.shell.10';
const entries=new Set(['','index.html','library.js','inflate.js','page.css','catalog.bin','runtime.js','single.txt','licenses.txt']);
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return;
 const name=url.pathname.slice(root.pathname.length);
 if(!entries.has(name))return;
 event.respondWith((async()=>{
  try{
   const response=await fetch(request);
   if(response.ok||response.status===304)return response;
   throw Error('network');
  }catch{
   const cache=await caches.open(shell);
   const saved=await cache.match(new URL(name||'index.html',root),{ignoreSearch:true});
   return saved||Response.error();
  }
 })());
});
