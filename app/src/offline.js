// Only a released, explicit list of static files can be served offline. Never
// cache requests for AI, shares, project data, settings or arbitrary paths.
'use strict';
const scope=self.registration.scope;
const prefix='bk-workshop:'+scope+':',cacheName=prefix+version;
const urls=new Set(assets.map(path=>new URL(path,scope).href));
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    // A failed build never replaces the active worker.
    await cache.addAll([...urls].map(url=>new Request(url,{cache:'reload',credentials:'omit'})));
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.headers.has('range'))return;
  const url=new URL(request.url);
  // Fragment routes all use the same shell, including a cold reopen directly
  // into the inbox. Never use a private invitation as a cache key.
  url.hash='';
  if(url.href===scope+'index.html')url.pathname=url.pathname.slice(0,-10);
  if(!urls.has(url.href))return;
  event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(url.href))||fetch(request)));
});
