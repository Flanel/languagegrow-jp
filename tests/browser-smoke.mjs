import {createRequire} from "node:module"; const {chromium}=createRequire(import.meta.url)("playwright")
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFileSync,existsSync,statSync} from 'node:fs'
import {join,resolve,extname} from 'node:path'
const staticRoot=resolve('dist/client')
const prefix='/languagegrow-jp/'
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'}
const server=createServer((req,res)=>{let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(!pathname.startsWith(prefix)){res.writeHead(404);res.end();return}let p=join(staticRoot,pathname.slice(prefix.length));if(!p.startsWith(staticRoot)||!existsSync(p)){res.writeHead(404);res.end();return}if(statSync(p).isDirectory())p=join(p,'index.html');res.writeHead(200,{'Content-Type':types[extname(p)]||'application/octet-stream'});res.end(readFileSync(p))})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const url='http://127.0.0.1:'+server.address().port+prefix
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
const context=await browser.newContext({viewport:{width:1440,height:960}})
const page=await context.newPage()
let errors=[];page.on('pageerror',e=>errors.push(e.message))
const pack=JSON.parse(readFileSync('public/packs/starter-v1.json','utf8'))
const items=pack.units.flatMap(x=>x.items)
const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('linguagrow.local.v1')))
await page.goto(url);await page.getByRole('button',{name:'Mulai belajar'}).waitFor();await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);await context.setOffline(true);await page.reload();await page.getByRole('button',{name:'Mulai belajar'}).waitFor();await context.setOffline(false);await page.getByRole('button',{name:'Mulai belajar'}).click()
await page.getByRole('button',{name:'Lanjut latihan'}).waitFor()
let snapshot=await saved();assert.equal(snapshot.session.index,0)
await page.getByRole('button',{name:'Lanjut latihan'}).click()
await page.getByRole('button',{name:'Butuh bantuan?'}).click()
await page.waitForFunction(()=>{const s=JSON.parse(localStorage.getItem('linguagrow.local.v1'));return s.session.hints.includes(s.session.steps[s.session.index].id)})
await page.reload();await page.getByRole('button',{name:'Lanjutkan sesi'}).click()
await page.getByRole('button',{name:'Periksa jawaban'}).waitFor()
snapshot=await saved();let step=snapshot.session.steps[snapshot.session.index],item=items.find(i=>i.id===step.itemId)
await page.locator('.choice').filter({hasText:item.recognition.answer}).first().click()
await page.getByRole('button',{name:'Periksa jawaban'}).click()
await page.getByText('Berbantuan · tidak dihitung sebagai review mandiri').waitFor()
assert.equal((await saved()).attempts.at(-1).classification,'assisted')
await page.getByRole('button',{name:'Lanjut',exact:true}).click()
await page.getByRole('button',{name:'Keyboard kana'}).click()
await page.locator('.kana-keys').waitFor()
snapshot=await saved();step=snapshot.session.steps[snapshot.session.index];item=items.find(i=>i.id===step.itemId)
await page.locator('.answer-input input').fill(item.recall.answer)
await page.getByRole('button',{name:'Periksa jawaban'}).click();await page.getByRole('button',{name:'Lanjut',exact:true}).click()
for(let i=0;i<50;i++){
 snapshot=await saved()
 if(snapshot.session.status==='complete')break
 step=snapshot.session.steps[snapshot.session.index];item=items.find(x=>x.id===step.itemId)
 if(step.phase==='learn'){await page.getByRole('button',{name:'Lanjut latihan'}).click();continue}
 if(step.skill==='recognition'){await page.locator('.choice').filter({hasText:item.recognition.answer}).first().click()}else await page.locator('.answer-input input').fill(item.recall.answer)
 await page.getByRole('button',{name:'Periksa jawaban'}).click();await page.getByRole('button',{name:'Lanjut',exact:true}).click()
}
await page.getByRole('button',{name:'Kembali ke hari ini'}).waitFor()
snapshot=await saved();assert.equal(snapshot.session.status,'complete');assert.equal(snapshot.completedSessions,1);assert.equal(Object.keys(snapshot.cards).length,10)
await page.getByRole('button',{name:'Kembali ke hari ini'}).click()
await page.screenshot({path:'/tmp/linguagrow-desktop.png',fullPage:true})
await page.locator('.sidebar').getByRole('button',{name:'Materi',exact:true}).click();assert.equal(await page.locator('.unit-card').count(),pack.units.length)
await page.locator('.sidebar').getByRole('button',{name:'Progres',exact:true}).click();const download=page.waitForEvent('download');await page.getByRole('button',{name:'Ekspor',exact:true}).click();assert.match((await download).suggestedFilename(),/LinguaGrow-progress/)
await page.setViewportSize({width:390,height:844});await page.locator('.bottom-nav').getByRole('button',{name:'Hari ini'}).click()
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:'/tmp/linguagrow-mobile.png',fullPage:true})
await page.locator('.top-actions').getByRole('button',{name:'Pengaturan'}).click();await page.getByLabel('Tema',{exact:true}).selectOption('light');await page.getByRole('button',{name:'Simpan preferensi'}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light')
assert.deepEqual(errors,[])
console.log('PASS browser: full daily session, refresh and assisted preservation, kana keyboard, 12 units, export, mobile overflow, theme; 0 JS page errors')
await browser.close();server.close()
