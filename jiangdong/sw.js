'use strict';
const name='jiangdong-171c-v1';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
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
