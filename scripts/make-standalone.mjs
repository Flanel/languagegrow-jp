import fs from 'node:fs'
import path from 'node:path'
const dir='dist/client'
const output=process.argv[2]||'dist/LinguaGrow-JP_v0.1_Study.html'
let html=fs.readFileSync(path.join(dir,'index.html'),'utf8')
const js=html.match(/<script[^>]+src="([^"]+)"[^>]*><\/script>/)
const css=html.match(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/)||html.match(/<link[^>]+href="([^"]+)"[^>]+rel="stylesheet"[^>]*>/)
if(!js||!css)throw Error('Build entry asset missing')
const source=fs.readFileSync(path.join(dir,js[1].replace(/^\//,'')),'utf8').replace(/<\/script/gi,'<\\/script')
const styles=fs.readFileSync(path.join(dir,css[1].replace(/^\//,'')),'utf8')
html=html.replace(js[0],()=>'<script type="module">'+source+'</script>').replace(css[0],()=>'<style>'+styles+'</style>')
html=html.replace(/<link rel="manifest"[^>]*\/>/,'').replace(/<link rel="icon"[^>]*\/>/,'<link rel="icon" href="data:image/svg+xml;base64,'+Buffer.from(fs.readFileSync(path.join(dir,'icon.svg'))).toString('base64')+'"/>')
fs.mkdirSync(path.dirname(output),{recursive:true})
fs.writeFileSync(output,html)
console.log('Standalone HTML:',output,fs.statSync(output).size)
