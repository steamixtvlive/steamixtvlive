const one = s => document.querySelector(s)
const all = s => [...document.querySelectorAll(s)]
const examples = [
 {image:'harbor',alt:'Gün batımında liman ve deniz feneri',en:'Find the key before the sun sets.',tr:'Güneş batmadan anahtarı bul.',fr:'Trouve la clé avant le coucher du soleil.',es:'Encuentra la llave antes del atardecer.',it:'Trova la chiave prima del tramonto.',de:'Finde den Schlüssel vor Sonnenuntergang.'},
 {image:'lake',alt:'Dağların arasındaki göl',en:'The lake freezes every winter.',tr:'Göl her kış donar.',fr:'Le lac gèle chaque hiver.',es:'El lago se congela cada invierno.',it:'Il lago si ghiaccia ogni inverno.',de:'Der See friert jeden Winter zu.'}
]
let index = 0
function update(){
 const item = examples[index], lang = one('#lang').value
 one('#original').textContent=item.en
 one('#translated').textContent=item[lang]
 one('#translated').lang=lang
 one('#scene').src='/assets/guide/'+item.image+'.webp'
 one('#scene').alt=item.alt
}
function group(selector,action) {
 const buttons=all(selector)
 for (const button of buttons) button.onclick=()=>{
   buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
   action(button)
 }
}
group('[data-demo]',b=>{index=Number(b.dataset.demo);update()})
one('#lang').onchange=update
group('[data-shot]',b=>{
 const url='/assets/guide/'+b.dataset.shot+'.webp'
 one('#shot').src=url
 one('#shot').alt=b.firstChild.textContent
 one('#zoom').href=url
})
const video=one('video')
const chapters=all('[data-seek]')
for (const button of chapters) button.onclick=()=>{
 video.currentTime=Number(button.dataset.seek)
 video.play().catch(()=>video.focus())
 if(innerWidth<820)video.scrollIntoView({block:'center'})
}
function showChapter(){
 const chapter=chapters.filter(b=>Number(b.dataset.seek)<=video.currentTime).at(-1)
 chapters.forEach(b=>b.classList.toggle('active',b===chapter))
}
showChapter()
video.ontimeupdate=showChapter
fetch('/api/health',{cache:'no-store'}).then(r=>r.json()).then(h=>{
 one('#notice').hidden=h.shopierOrders===true
}).catch(()=>{one('#notice').hidden=false})
