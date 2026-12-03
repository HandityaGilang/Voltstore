// Only the generic offline page is cached. Never cache authenticated data or writes.
const CACHE='voltstore-offline-v2-mje';
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.add('/offline.html'))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('voltstore-offline-')&&key!==CACHE).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||event.request.method!=='GET'||event.request.mode!=='navigate'||url.pathname!=='/')return;
 event.respondWith(fetch(event.request).then(response=>response.status>=500?caches.match('/offline.html'):response).catch(()=>caches.match('/offline.html')));
});
