import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
const root='dist/client'
const files=fs.readdirSync(root,{recursive:true}).map(String).filter(x=>fs.statSync(path.join(root,x)).isFile()&&x!=='sw.js')
const hash=createHash('sha256');for(const f of files.sort())hash.update(fs.readFileSync(path.join(root,f)))
const ver=hash.digest('hex').slice(0,12)
const entries=['./',...files.map(f=>'./'+f)]
fs.writeFileSync(path.join(root,'sw.js'),`const CACHE='linguagrow-${ver}';const ROOT=new URL("./",self.registration.scope).pathname;const ASSETS=${JSON.stringify(entries)}.map(p=>new URL(p,self.registration.scope).pathname);self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('linguagrow-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(ROOT))return;if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match(ROOT)));return}if(ASSETS.includes(u.pathname))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))})`)
console.log('PWA cache',ver,entries.length,'assets')
