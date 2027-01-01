// Run after color.matrix.js to share the sample comparisons without a server.
import { readFile,writeFile } from 'node:fs/promises'
import { seasons } from '../public/color.js'
const dir='test-results/seasons'
const rows=JSON.parse(await readFile(dir+'/report.json','utf8'))
const photos={}
const names=Object.keys(seasons)
for(const label of ['Amalfi','Portrait','Cat','Coffee','Dusk']) {
  const cases=rows.filter(r=>r.label===label)
  if(!cases.length)continue
  if(cases.length!==100 || cases.some(r=>r.maxError>1)) throw Error('Incomplete comparison for '+label)
  photos[label]={}
  for(const name of ['Original',...names]){
    photos[label][name]='data:image/jpeg;base64,'+await readFile(dir+'/'+label+'-'+name+'.jpg','base64')
  }
}
if(!photos.Amalfi)throw Error('Run the photo matrix first')
const html=`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>LumaRoll · Four seasons</title>
<style>
*{box-sizing:border-box}
body{margin:auto;background:#131211;color:#fff6e9;font:16px/1.45 system-ui;max-width:1160px;padding:0 clamp(14px,4vw,48px);color-scheme:dark;accent-color:#ffda79}
header{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #44413c;padding:18px 0;margin-bottom:24px}
header b{font:italic bold 26px Georgia;letter-spacing:-1px}
small,footer,p{color:#c8bfb2}
main{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(304px,1fr);gap:5%;align-items:center}
figure{margin:0;position:relative;display:grid;place-items:center;min-width:0}
#frame{position:relative;width:100%;min-width:0;overflow:hidden;--split:43%;border-radius:9px;background:#0d0c0b}
#frame img{display:block;width:100%;height:min(68vh,700px);object-fit:contain}
#after{position:absolute;inset:0;clip-path:inset(0 0 0 var(--split))}
#frame:after{content:"";position:absolute;width:2px;background:white;left:var(--split);top:0;bottom:0;box-shadow:0 0 3px #222}
#divider{width:100%;height:36px;margin:0;cursor:ew-resize}
figcaption{display:flex;width:100%;justify-content:space-between;font-size:14px}
h1{font:normal clamp(32px,4.1vw,58px)/1.08 Georgia;letter-spacing:-.045em;margin:0}
p{margin:10px 0 20px}
button{font:inherit;background:none;color:inherit;border:0;min-height:44px;cursor:pointer;padding:0}
button img{width:100%;display:block;object-fit:cover;aspect-ratio:1.5;border-radius:6px;margin:0 0 4px}
button[aria-pressed=true]{color:#ffda79}
button[aria-pressed=true] img{outline:2px solid currentColor;outline-offset:3px}
button:focus-visible,input:focus-visible{outline:2px dashed white;outline-offset:4px}
#looks,#photos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}
#photos{grid-template-columns:repeat(5,minmax(0,1fr));font-size:13px;gap:10px;margin:14px 0}
#photos img{aspect-ratio:1}
h2{font-size:15px;margin:22px 0 0}
footer{border-top:1px solid #44413c;margin:22px 0;font-size:13px;padding-top:14px}
@media(max-width:740px){
header{margin-bottom:12px;padding:10px 0}
main{display:block}
#frame img{height:39svh}
h1{font-size:30px;margin-top:14px}
#looks{grid-template-columns:repeat(4,minmax(0,1fr));font-size:14px}
p{font-size:14px;margin:6px 0 13px}
h2{margin-top:10px}
}
</style>
<header><b>LumaRoll</b><small>Web · Stage 04</small></header>
<main>
<figure>
<div id="frame"><img id="before" alt=""><img id="after" alt=""></div>
<input type="range" id="divider" aria-label="Original image share" value="43">
<figcaption><span>Original</span><strong id="choice" aria-live="polite"></strong></figcaption>
</figure>
<section>
<h1>Four seasons</h1>
<p>Choose a season and slide the divider to compare it with the original photo.</p>
<div id="looks" role="group" aria-label="Season"></div>
<h2>Try another photo</h2>
<div id="photos" role="group" aria-label="Photo"></div>
</section>
</main>
<footer>These are JPEG previews with HSL at 100% and no other edits. LumaRoll saves full-size PNGs. The test covered ${rows.length} PNG exports and ${rows.length*3} preview renders.
<br>Amalfi by LumaRoll. Sample photos from scikit-image by NASA, Stefan van der Walt, Rachel Michetti and SpaceX.</footer>
<script>
const data=${JSON.stringify(photos)}
const byId=id=>document.getElementById(id)
let current='Amalfi',preset='Summer'
function group(id,items,onChoose){
  for(const name of items){
    const b=document.createElement('button')
    const img=new Image()
    img.alt=''
    b.append(img,name)
    b.onclick=()=>{onChoose(name);show()}
    byId(id).append(b)
  }
}
group('looks',${JSON.stringify(names)},name=>preset=name)
group('photos',Object.keys(data),name=>current=name)
function show(){
  byId('before').src=data[current].Original
  byId('after').src=data[current][preset]
  byId('before').alt=current+' before editing'
  byId('after').alt=current+' with '+preset
  byId('choice').textContent=current+' · '+preset
  for(const b of document.querySelectorAll('button')){
    const photo=b.parentElement.id==='photos'
    const label=b.textContent
    b.firstChild.src=photo?data[label].Original:data[current][label]
    b.setAttribute('aria-pressed',String(label===(photo?current:preset)))
  }
}
const divider=byId('divider')
divider.oninput=()=>{
  byId('frame').style.setProperty('--split',divider.value+'%')
  divider.setAttribute('aria-valuetext',divider.value+'% original, '+(100-divider.value)+'% edited')
}
divider.oninput()
show()
</script></html>`
await writeFile('test-results/seasons.html',html)
console.log('Ready in test-results/seasons.html')
