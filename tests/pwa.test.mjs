// Exercise the actual generated service worker with a browser-like Cache API.
// This is a deterministic worker unit test, not a device install/offline E2E test.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const finalize=fileURLToPath(new URL('../scripts/finalize-build.mjs',import.meta.url))
for(const scope of ['https://example.com/','https://example.com/languagegrow-jp/']){
 test('PWA scope, offline navigation and network boundaries: '+new URL(scope).pathname, async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'linguagrow-pwa-'))
  try{
   const dir=path.join(tmp,'dist/client')
   fs.mkdirSync(path.join(dir,'assets'),{recursive:true})
   fs.writeFileSync(path.join(dir,'index.html'),'<main>study</main>')
   fs.writeFileSync(path.join(dir,'assets/app.js'),'const ready=true')
   fs.writeFileSync(path.join(dir,'manifest.webmanifest'),'{}')
   execFileSync(process.execPath,[finalize],{cwd:tmp})
   const worker=fs.readFileSync(path.join(dir,'sw.js'),'utf8')
   const root=new URL(scope).pathname
   const handlers={},cached=new Map(),cleaned=[]
   let cacheName,claimed=false,skipped=false
   const keyFor=x=>new URL(typeof x==='string'?x:x.url,scope).pathname
   const caches={
    async open(name){cacheName=name;return {async addAll(paths){for(const p of paths)cached.set(keyFor(p),{body:p})}}},
    async match(x){return cached.get(keyFor(x))},
    async keys(){return [cacheName,'linguagrow-old','another-app']},
    async delete(k){cleaned.push(k);return true}
   }
   const self={registration:{scope},location:{origin:new URL(scope).origin},addEventListener:(n,f)=>handlers[n]=f,skipWaiting:async()=>{skipped=true},clients:{claim:async()=>{claimed=true}}}
   vm.runInNewContext(worker,{URL,self,caches,fetch:async()=>{throw Error('offline')}})
   let work
   handlers.install({waitUntil:p=>work=p});await work
   assert(skipped);assert(cached.has(root));assert(cached.has(root+'assets/app.js'))
   handlers.activate({waitUntil:p=>work=p});await work
   assert(claimed);assert.deepEqual(cleaned,['linguagrow-old'])
   const offlineRequest=async(url,method='GET',mode='navigate')=>{
    let response
    handlers.fetch({request:{url,method,mode},respondWith:p=>response=p})
    return response===undefined?undefined:await response
   }
   assert.equal((await offlineRequest(scope)).body,root)
   assert.equal((await offlineRequest(scope+'assets/app.js','GET','cors')).body,root+'assets/app.js')
   assert.equal(await offlineRequest('https://project.supabase.co/rest/v1/rpc/get_learning_state'),undefined)
   assert.equal(await offlineRequest(scope,'POST'),undefined)
  }finally{fs.rmSync(tmp,{recursive:true,force:true})}
 })
}
