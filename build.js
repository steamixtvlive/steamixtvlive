const fs = require('node:fs')
const path = require('node:path')
const { version } = require('./package.json')
const out = path.join(__dirname, 'dist')
const required = [
  'index.html','robots.txt','sitemap.xml',
  'assets/fonts/dm-sans.ttf', 'assets/img/logo.png', 'assets/img/favicon.png',
  ...['lumina.css','lumina.js','lumina.mp4','poster.webp','tr.vtt','dashboard.webp',
      'verify.webp','style.webp','region.webp','lake.webp','harbor.webp'].map(name=>'assets/guide/'+name)
]
const html = fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
if (!html.includes('v'+version) || !html.includes('/indir/windows') ||
    !html.includes('51676164') || !html.includes('/assets/guide/lumina.mp4')) throw Error('Site metadata does not match release')
for (const file of required) {
  if (!fs.statSync(path.join(__dirname,file)).size) throw Error('Missing asset '+file)
}
fs.rmSync(out,{recursive:true,force:true})
for (const file of required) {
  const dest = path.join(out,file)
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.copyFileSync(path.join(__dirname,file),dest)
}
console.log('LUMİNA v'+version+' · '+required.length+' dosya hazır')
