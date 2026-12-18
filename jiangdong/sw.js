'use strict';
const name='jiangdong-121809-v1';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(/^jiangdong-\d+-v\d+$/.test(k)&&k!==name)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);url.hash='';
 if(e.request.method!=='GET'||!url.href.startsWith(self.registration.scope))return;
 e.respondWith((async()=>{
   const hit=await caches.match(e.request,{cacheName:name,ignoreSearch:e.request.mode==='navigate'});
   if(hit&&url.pathname.endsWith('.bin')&&!/\/(shelf|folio)\.bin$/.test(url.pathname))return hit;
   try{const r=await fetch(e.request);if(r.ok||!hit)return r}catch{}
   return hit||Response.error();
 })());
});
