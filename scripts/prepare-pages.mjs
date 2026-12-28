import fs from 'node:fs'
fs.rmSync('docs',{recursive:true,force:true})
fs.cpSync('dist/client','docs',{recursive:true})
fs.writeFileSync('docs/.nojekyll','')
console.log('GitHub Pages ready: docs/')
