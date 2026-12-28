// Retire only this application's legacy GitHub Pages caches, not its localStorage.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('linguagrow-'))await caches.delete(key);
 await self.clients.claim();
 await self.registration.unregister();
})()));
