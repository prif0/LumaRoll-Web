import {maskKeys,maskDefaults} from './local-adjust.js'
import {wireMovie,loadClip} from './movie.js'
import {wireDesign,finishPrint} from './design.js'
import {developPhoto,filmSettings} from './develop.js'
import {support} from './film.js'
import { setupPhone } from './phone.js'
import {maskGroups, changeMaskStack} from './mask-layers.js'
import { wireBatch } from './batch.js'
import { wirePanels } from './panels.js'
import { wireMixer } from './mixer.js'
import { wireFramed } from './framed.js'
import { bounds, drawSource, full, detectBars, sourceToView, viewToSource } from './crop.js'
import { colorize, season } from './color.js'
import { meter, manual, auto, resolved, applyTone } from './tone.js'
import { grade } from './grade.js'
import { EditHistory } from './history.js'
import { wireSamples,selectSample } from './samples.js'
import { wireViewer } from './viewer.js'
import { applyEffects, effectNames, effectPresets, advancedControls } from './effects.js'
import { anchorMaskLayers, applyMasks } from './masks.js'
import { openProjectsDB,saveProject,listProjects,deleteProject,projectSettings,parseProjectSettings } from './projects.js'

const byId = id => document.getElementById(id)
const preview = byId('preview')
const slider = byId('intensity')
const message = byId('message')
const family = byId('family')
const favorite = byId('favorite')
const storageKey = 'lumaroll.favorites.v1'
const favorites = new Set()
const sameCrop=(a,b)=>['turns','top','right','bottom','left','angle','zoom','x','y','aspect','mirrored'].every(key=>(a?.[key]??0)===(b?.[key]??0))

function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]')
    if (!Array.isArray(saved)) throw Error()
    for (const name of saved) {
      if (recipes.some(recipe => recipe.name === name)) favorites.add(name)
    }
  } catch {
    byId('storage').textContent = 'Couldn’t load favorites. You can still use this tab.'
  }
}

let picks=[]
function recommend({data},reading){
  let aqua=0,green=0,warm=0,chroma=0,total=0
  for(let i=0;i<data.length;i+=16){
    const r=data[i],g=data[i+1],b=data[i+2]
    if(data[i+3]<32)continue
    total++
    chroma+=(Math.max(r,g,b)-Math.min(r,g,b))/255
    if(b>r+25 && g>r+12)aqua++
    if(g>r+14 && g>b+10)green++
    if(r>g+25 && r>b+30)warm++
  }
  reading.chroma=chroma/(total||1)
  if(reading.mid<.30)return ['Fresco','Apricot','Notte','Chrome','Capri','Silver']
  if(aqua>total*.12)return ['Lido','Riviera','Capri','Salt','Marine','Procida']
  if(green>total*.12)return ['Oliva','Riviera','Grove','Capri','Honey','Ink']
  if(warm>total*.24)return ['Roma','Apricot','Caffè','Muse','Fresco','Corallo']
  if(reading.high>.94)return ['Roma','Procida','Lido','Velvet','Marine','Silver']
  return ['Riviera','Roma','Apricot','Capri','Oliva','Chrome']
}

function filterLooks() {
  let count = 0
  for (const button of byId('looks').children) {
    const saved = favorites.has(button.textContent)
    const rank=family.value==='Picks'?picks.indexOf(button.textContent):-1
    button.style.order=rank+1
    const visible = (!document.documentElement.hasAttribute('data-phone') || !button.hasAttribute('data-extra')) && (rank>=0 || family.value === 'All' || family.value === button.dataset.family ||
      (family.value === 'Favorites' && saved))
    button.hidden = !visible
    button.classList.toggle('saved', saved)
    if (visible) count++
  }
  byId('empty').hidden = count > 0
  byId('looks').hidden = count === 0
}

family.onchange = () => {
  filterLooks()
  document.querySelector('.prints')?.scrollTo(0,0)
  byId('looks').scrollTo(0, 0)
}

favorite.onclick = () => {
  const name = timeline.current.look
  if (!name) return
  if (favorites.has(name)) favorites.delete(name)
  else favorites.add(name)
  try {
    localStorage.setItem(storageKey, JSON.stringify([...favorites]))
    byId('storage').textContent = ''
  } catch {
    byId('storage').textContent = 'Favorites will only last in this tab.'
  }
  filterLooks()
  favorite.setAttribute('aria-pressed', String(favorites.has(name)))
}
let bitmap, original, filename, frame, timeline
let draft = null
let activePhoto
let copiedEdits = null
byId('copyEdits').onclick=()=>{ if(!timeline)return; finishSlider(); const settings=projectSettings(timeline.current); delete settings.crop; delete settings.masks; copiedEdits=JSON.stringify(settings); byId('pasteEdits').disabled=false; byId('transferStatus').textContent='Edits copied'; }
byId('pasteEdits').onclick=()=>{ if(!timeline||!copiedEdits)return; try { const {version,crop,masks,...settings}=parseProjectSettings(copiedEdits); finishSlider(); const current=timeline.current; timeline.record({...settings,crop:current.crop,masks:current.masks}); draft=null; refresh(); byId('transferStatus').textContent='Edits pasted'; } catch { byId('transferStatus').textContent='Could not paste edits.'; } }
const editPresetKey='lumaroll.editPresets.v1'
let editPresets=[]
try { const saved=JSON.parse(localStorage.getItem(editPresetKey)||'[]'); if(Array.isArray(saved)) editPresets=saved.filter(item=>typeof item?.name==='string'&&item.settings) } catch { byId('presetStatus').textContent='Could not load presets.' }
function showEditPresets(selected='') { const select=byId('editPresets'); select.replaceChildren(new Option('Choose a preset','')); editPresets.forEach((item,index)=>select.add(new Option(item.name,String(index)))); select.value=selected }
function persistEditPresets() { try { localStorage.setItem(editPresetKey,JSON.stringify(editPresets)); return true } catch { byId('presetStatus').textContent='Presets will only last in this tab.'; return false } }
showEditPresets()
byId('saveEditPreset').onclick=()=>{ if(!timeline){byId('presetStatus').textContent='Open a photo first.';return} const name=byId('presetName').value.trim(); if(!name){byId('presetStatus').textContent='Enter a preset name.';return} if(editPresets.some(item=>item.name.toLowerCase()===name.toLowerCase())){byId('presetStatus').textContent='Choose a different name.';return} finishSlider(); const settings=projectSettings(timeline.current); delete settings.crop; delete settings.masks; editPresets.push({name,settings}); const ok=persistEditPresets(); showEditPresets(String(editPresets.length-1)); if(ok)byId('presetStatus').textContent='Preset saved.' }
byId('applyEditPreset').onclick=()=>{ const selected=byId('editPresets').value; if(!timeline||selected===''){byId('presetStatus').textContent='Choose a preset and open a photo.';return} try { const {version,crop,masks,...settings}=parseProjectSettings(JSON.stringify(editPresets[Number(selected)].settings)); finishSlider(); const current=timeline.current; timeline.record({...settings,crop:current.crop,masks:current.masks}); draft=null; refresh(); byId('presetStatus').textContent='Preset applied.' } catch { byId('presetStatus').textContent='Could not apply this preset.' } }
byId('deleteEditPreset').onclick=()=>{ const selected=byId('editPresets').value; if(selected==='')return; editPresets.splice(Number(selected),1); const ok=persistEditPresets(); showEditPresets(); if(ok)byId('presetStatus').textContent='Preset deleted.' }


let scene
let thumbnail, previewBase, previewKey, sampleKey, maskSource
let bars, rasterKey, raster, lookGeometry
const framed=wireFramed({
  image:()=>bitmap,current:()=>draft??timeline?.current,
  update(next,live){
    const previous=draft??timeline?.current
    if(bitmap&&previous&&!sameCrop(previous.crop,next.crop)){
      next={...next,masks:anchorMaskLayers(previous.masks||[],bitmap,previous.crop??full)}
    }
    draft=next
    if(live)refresh(framed.editing())
    else finishSlider()
  },
  commit:finishSlider,refresh,
  findBars(){
    if(bars===undefined)bars=detectBars(sample(bitmap))
    return bars
  }
})
const mixer = wireMixer({
  current: () => draft ?? timeline.current,
  change(next,live) {
    draft=next
    if(live) refresh()
    else finishSlider()
  },
  commit:finishSlider, refresh, readFrame:baseFrame
})
const syncDesign=wireDesign({
  change(design,live){
    draft={...(draft??timeline.current),design}
    if(live)refresh()
    else finishSlider()
  },
  commit:finishSlider
})
const showPanels = wirePanels({
  tweak(key,value) {
    draft = manual(draft ?? timeline.current,key,value)
    const reset=byId(key).nextElementSibling
    reset.firstElementChild.textContent=(value>0?'+':'')+value
    reset.disabled=value===0
    dragPreview()
  },
  smart(settings,previewOnly=false) {
    const state = draft ?? timeline.current
    if (!previewOnly && state.smart?.strength===0) settings.strength=100
    draft = auto(state,scene,settings)
    if (previewOnly) { byId('mix').textContent=settings.strength+'%';dragPreview() }
    else finishSlider()
  },
  commit: finishSlider
})
const advancedDiv=document.createElement('details'); advancedDiv.id='advancedDials'; byId('effects').append(advancedDiv)
const advancedSummary=document.createElement('summary'); advancedSummary.textContent='Advanced controls'; advancedDiv.append(advancedSummary)
for (const [name,title,min,initial] of advancedControls) {
  if (name==='texture' || name==='sharpAmount') { const heading=document.createElement('h2'); heading.textContent=name==='texture' ? 'Advanced effects' : 'Detail'; advancedDiv.append(heading) }
  const row=document.createElement('div'); row.className='dial'
  const label=document.createElement('label'); label.textContent=title; label.htmlFor='advanced-'+name
  const input=document.createElement('input'); input.id='advanced-'+name; input.type='range'; input.min=min; input.max=100; input.value=initial
  const output=document.createElement('output'); output.textContent=String(initial)
  input.oninput=() => { const edit=draft ?? timeline.current; draft={...edit,effects:{...(edit.effects || {}),[name]:input.valueAsNumber}}; output.textContent=input.value; dragPreview() }
  for (const type of ['change','blur','pointercancel']) input.addEventListener(type,finishSlider)
  row.append(label,input,output); advancedDiv.append(row)
}
const effectsDiv=byId('effectDials')
for(const [name,values] of Object.entries(effectPresets)) byId('effectPreset').add(new Option(name,name))
for(const name of effectNames){
  const row=document.createElement('div'); row.className='dial'
  const label=document.createElement('label'); label.textContent=name[0].toUpperCase()+name.slice(1); label.htmlFor='effect-'+name
  const input=document.createElement('input'); input.id='effect-'+name; input.type='range'; input.min=0; input.max=100; input.value=0
  const output=document.createElement('output'); output.textContent='0'
  input.oninput=()=>{
    const edit=draft??timeline.current
    draft={...edit,effects:{...(edit.effects||{}),seed:Number(byId('effectSeed').value||0),[name]:input.valueAsNumber}}
    byId('effectPreset').value=''
    output.textContent=input.value
    dragPreview()
  }
  for(const type of ['change','blur','pointercancel']) input.addEventListener(type,finishSlider)
  row.append(label,input,output); effectsDiv.append(row)
}
byId('effectPreset').onchange=()=>{
  const preset=effectPresets[byId('effectPreset').value]
  if(!preset)return
  finishSlider()
  const edit={...timeline.current,effects:{...(timeline.current.effects||{}),seed:Number(byId('effectSeed').value||0),...Object.fromEntries(effectNames.map(name=>[name,preset[name]||0]))}}
  timeline.record(edit); refresh()
  byId('choose-effect-'+Object.keys(preset)[0])?.click()
}
byId('effectSeed').onchange=()=>{
  const edit=draft??timeline.current
  draft={...edit,effects:{...(edit.effects||{}),seed:Number(byId('effectSeed').value||0)}}
  finishSlider()
}

const maskId=key=>'mask'+key[0].toUpperCase()+key.slice(1)
for(const key of maskKeys){
  if(byId(maskId(key)))continue
  const row=document.createElement('div')
  row.className='dial'
  const label=document.createElement('label')
  label.htmlFor=maskId(key)
  label.textContent=key==='warmth'?'Temperature':key[0].toUpperCase()+key.slice(1)
  const input=document.createElement('input')
  input.type='range'
  input.id=label.htmlFor
  input.min=key==='diameter'?1:key==='feather'?0:-100
  input.max=100
  const output=document.createElement('output')
  output.id=input.id+'Value'
  row.append(label,input,output)
  if(key==='diameter'||key==='feather')byId('maskLayersLabel').before(row)
  else byId('maskOpacity').parentNode.before(row)
}
function showMaskValues(kind,layer){
  const defaults=maskDefaults(kind)
  for(const key of maskKeys){
    const id=maskId(key)
    const value=layer?.[key]??defaults[key]??0
    byId(id).value=value
    byId(id+'Value').textContent=value+(key==='opacity'?'%':'')
  }
}
let maskKind='brush'
showMaskValues(maskKind)
let maskStroke=null
const maskCanvas=byId('maskCanvas')
const maskContext=maskCanvas.getContext('2d')
const maskStage=byId('stage'), maskPanel=byId('masks')
maskCanvas.hidden=true
maskStage.append(maskCanvas)
function syncMaskCanvas(){
  const box=maskStage.getBoundingClientRect()
  if(!bitmap||maskPanel.hidden||maskPanel.disabled||!box.width||!box.height||!preview.width||!preview.height){maskCanvas.hidden=true;return}
  const view=bounds(bitmap,shownCrop(draft??timeline.current))
  const scale=Math.min(box.width/view.width,box.height/view.height), w=view.width*scale, h=view.height*scale
  Object.assign(maskCanvas.style,{left:`${(box.width-w)/2}px`,top:`${(box.height-h)/2}px`,width:`${w}px`,height:`${h}px`})
  const r=Math.min(1,480/Math.max(w,h)), rw=Math.max(1,Math.round(w*r)), rh=Math.max(1,Math.round(h*r))
  const changed=maskCanvas.hidden||maskCanvas.width!==rw||maskCanvas.height!==rh
  maskCanvas.hidden=false
  if(maskCanvas.width!==rw) maskCanvas.width=rw
  if(maskCanvas.height!==rh) maskCanvas.height=rh
  if(changed&&timeline) drawMaskOverlay(draft??timeline.current)
    }
  new ResizeObserver(syncMaskCanvas).observe(maskStage)
  new MutationObserver(syncMaskCanvas).observe(maskPanel,{attributes:true,attributeFilter:['hidden','disabled']})
  function drawMaskOverlay(edit){
    if(maskCanvas.hidden)return
    const w=maskCanvas.width,h=maskCanvas.height
    maskContext.clearRect(0,0,w,h)
    if(!bitmap||!edit)return
    const layers=(edit.masks||[]).map(layer=>layer.kind==='erase'?layer:{...layer,localTone:false,exposure:100})
    const weights=applyMasks(new Uint8ClampedArray(w*h*4),w,h,layers,0,h,{image:bitmap,crop:shownCrop(edit)})
    const overlay=maskContext.createImageData(w,h)
    for(let i=0;i<weights.length;i+=4){overlay.data[i]=255;overlay.data[i+1]=30;overlay.data[i+2]=50;overlay.data[i+3]=Math.min(120,weights[i]*1.5)}
    maskContext.putImageData(overlay,0,0)
    const layer=layers.findLast(item=>item.kind===maskKind&&item.visible)
    if(!document.body.classList.contains('pro')||layer?.gradientMode!=='endpoints')return
    const points=layer.strokes[0]?.points
    if(!points||points.length<2)return
    const [a,b]=points.map(point=>{
      const p=layer.coordinateSpace==='source'?sourceToView(point,bitmap,shownCrop(edit)):point
      return [p.x*w,p.y*h]
    })
    const ctx=maskContext
    ctx.save()
    ctx.shadowColor='#000'
    ctx.shadowBlur=2
    ctx.strokeStyle='#fff'
    ctx.lineWidth=1.3
    const circle=(center,r)=>{
      ctx.beginPath()
      ctx.arc(...center,r,0,2*Math.PI)
      ctx.stroke()
    }
    if(maskKind==='radial')circle(a,Math.hypot(a[0]-b[0],a[1]-b[1]))
    circle(a,7)
    circle(b,4)
    ctx.setLineDash([4,4])
    ctx.beginPath()
    ctx.moveTo(...a)
    ctx.lineTo(...b)
    ctx.stroke()
    ctx.restore()
  }
for(const button of document.querySelectorAll('[data-mask-kind]')) button.onclick=()=>{
  maskKind=button.dataset.maskKind
  showMaskValues(maskKind)
  refresh()
  for(const item of document.querySelectorAll('[data-mask-kind]')) item.setAttribute('aria-pressed',String(item===button))
}
function maskPoint(event){
  const rect=maskCanvas.getBoundingClientRect()
  const point={x:Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width)),y:Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height))}
  return viewToSource(point,bitmap,shownCrop(draft??timeline.current))
}
maskCanvas.addEventListener('pointerdown',event=>{
  if(!bitmap)return
  maskCanvas.setPointerCapture(event.pointerId)
  maskStroke={points:[maskPoint(event)],rasterMode:'segments'}
})
maskCanvas.addEventListener('pointermove',event=>{
  if(!maskStroke)return
  maskStroke.points.push(maskPoint(event))
  if(maskKind==='radial'||maskKind==='linear'){const edit=draft??timeline.current;const preview={kind:maskKind,feather:byId('maskFeather').valueAsNumber,inverted:maskKind==='linear',gradientMode:'endpoints',visible:true,coordinateSpace:'source',strokes:[{points:[maskStroke.points[0],maskStroke.points.at(-1)]}]};drawMaskOverlay({...edit,masks:[...(edit.masks||[]),preview]});return}
  if(maskKind==='erase'){
    const edit=draft??timeline.current
    const eraser={kind:'erase',visible:true,opacity:Number(byId('maskOpacity').value),coordinateSpace:'source',strokes:[maskStroke]}
    drawMaskOverlay({...edit,masks:[...(edit.masks||[]),eraser]})
    return
  }
  maskContext.strokeStyle='#ff203488'
  maskContext.lineWidth=12; maskContext.lineCap='round'
  if(maskStroke.points.length>1){
    const crop=shownCrop(draft??timeline.current)
    const a=sourceToView(maskStroke.points.at(-2),bitmap,crop),b=sourceToView(maskStroke.points.at(-1),bitmap,crop)
    maskContext.beginPath(); maskContext.moveTo(a.x*maskCanvas.width,a.y*maskCanvas.height); maskContext.lineTo(b.x*maskCanvas.width,b.y*maskCanvas.height); maskContext.stroke()
  }
})
function commitMask(event){
  if(!maskStroke)return
  if(event?.type==='pointerup'&&bitmap)maskStroke.points.push(maskPoint(event))
  const edit=draft??timeline.current
  let masks=(edit.masks||[]).map(item=>({...item}))
  let layer=masks.at(-1)
  if(layer&&layer.kind===maskKind&&layer.visible&&!layer.inverted&&maskKind==='brush'&&(layer.opacity??100)===Number(byId('maskOpacity').value)&&(layer.exposure??0)===Number(byId('maskExposure').value)){
    masks=anchorMaskLayers(masks,bitmap,shownCrop(edit))
    layer=masks.at(-1)
  }else{
    layer={kind:maskKind,visible:true,inverted:false,opacity:Number(byId('maskOpacity').value),exposure:Number(byId('maskExposure').value),coordinateSpace:'source',strokes:[]}
    for(const key of maskKeys)layer[key]=byId(maskId(key)).valueAsNumber
    layer.localTone=true
    if(maskKind==='radial'||maskKind==='linear')layer.gradientMode='endpoints'
    if(maskKind==='linear')layer.inverted=true
    masks.push(layer)
  }
  layer.strokes=[...(layer.strokes||[]),{points:maskKind==='radial'||maskKind==='linear'?[maskStroke.points[0],maskStroke.points.at(-1)]:maskStroke.points,rasterMode:maskKind==='brush'||maskKind==='erase'?'segments':undefined}]
  timeline.record({...edit,masks})
  refresh()
  maskStroke=null
}
maskCanvas.addEventListener('pointerup',commitMask)
maskCanvas.addEventListener('pointercancel',()=>{
  maskStroke=null
  drawMaskOverlay(draft??timeline.current)
})
byId('maskClear').onclick=()=>{
  const edit=timeline.current
  if(!edit.masks?.length)return
  timeline.record({...edit,masks:[]})
  refresh()
}
byId('maskUndo').onclick=()=>moveHistory(false)
byId('maskInvert').onclick=()=>{
  const edit=timeline.current,masks=(edit.masks||[]).map(item=>({...item}))
  let index=masks.length-1
  while(index>=0&&masks[index].kind==='erase')index--
  if(index<0)return
  masks[index]={...masks[index],inverted:!masks[index].inverted}
  timeline.record({...edit,masks}); refresh()
}
for(const key of maskKeys) {
  const id=maskId(key)
  byId(id).oninput=()=>{
  byId(id+'Value').textContent=byId(id).value+(id==='maskOpacity'?'%':'')
  const edit=draft??timeline.current
  const index=edit.masks?.findLastIndex(layer=>layer.kind===maskKind)
  if(!(index>=0))return
  const masks=edit.masks.slice()
  masks[index]={...masks[index],[key]:Number(byId(id).value),localTone:true}
  draft={...edit,masks}
  dragPreview(['opacity','diameter','feather'].includes(key))
}
  for(const event of ['change','blur','pointercancel'])byId(id).addEventListener(event,finishSlider)
}
let busy = false
let holdingBefore = false
let beforePointer = null
let beforeKeyboard = false

function sample(image, limit = Infinity,crop=full) {
  const {width,height}=bounds(image,crop)
  const scale = Math.min(1, limit / Math.max(width,height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  drawSource(ctx,image,crop)
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
  canvas.width=0
  return pixels
}

function paint(canvas, base, recipe, amount, tones, color) {
  const {width, height, data} = base
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const pixels = new ImageData(colorize(applyTone(grade(data, recipe, amount),tones),color), width, height)
  canvas.getContext('2d').putImageData(pixels, 0, 0)
}

function shownCrop(edit){
  return framed.editing()?{...full,turns:edit.crop?.turns??0}:edit.crop??full
}
// Keep just one pre-HSL preview. The eyedropper reads these pixels even
// when an isolated color has turned the rest of the image monochrome.
function baseFrame() {
  const edit=draft??timeline.current
  const tones=resolved(edit)
  const crop=shownCrop(edit)
  const geometry=JSON.stringify(crop)
  const limit=draft?416:1280
  const rasterGeometry=geometry+':'+limit
  if(rasterGeometry!==rasterKey){
    raster=!draft&&geometry===JSON.stringify(full)?original:sample(bitmap,limit,crop)
    rasterKey=rasterGeometry
  }
  let film=filmSettings(edit)
  if(movie.active&&film?.grain)film={...film,time:bitmap.currentTime}
  const colorBeforeEffects=(film||edit.masks?.length)&&!mixer.isPicking()?edit.color:null
  const key=JSON.stringify([edit.look,edit.amount,tones,rasterGeometry,edit.effects||{},edit.masks||[],colorBeforeEffects])
  if(!byId('library').hidden && lookGeometry!==geometry){
    const input=edit.crop?sample(bitmap,200,crop):thumbnail
    paint(byId("neutral"),input,null,100)
    for(const recipe of recipes)paint(byId(recipe.name),input,recipe,100)
    lookGeometry=geometry
  }
  if(previewKey!==key) {
    // A local adjustment changes only the mask pass. Reuse the underlying grade.
    const baseKey=JSON.stringify([edit.look,edit.amount,tones,film,colorBeforeEffects])
    let withEffects=maskSource?.pixels
    if(!maskSource||maskSource.raster!==raster||maskSource.key!==baseKey){
      const data=developPhoto(raster,currentLook(),edit.amount,tones,colorBeforeEffects)
      withEffects=applyEffects(data,raster.width,raster.height,film||{},edit.effects?.seed||0)
      maskSource=draft&&edit.masks?.length?{raster,key:baseKey,pixels:withEffects}:null
    }
    const withMasks=applyMasks(withEffects,raster.width,raster.height,edit.masks||[],0,raster.height,{image:bitmap,crop})
    previewBase=new ImageData(withMasks,raster.width,raster.height)
    previewKey=key
  }
  if(!byId('mixer').hidden && sampleKey!==key) {
    const thumb=edit.crop?sample(bitmap,200,crop):thumbnail
    const input=developPhoto(thumb,currentLook(),edit.amount,tones)
    for(const [name,chip] of Object.entries(mixer.chips)) {
      paint(chip.firstElementChild,{width:thumb.width,height:thumb.height,data:input},
        null,100,null,season({},name).color)
    }
    sampleKey=key
  }
  return previewBase
}

function dragPreview(overlay=false){
  if(holdingBefore)return
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{
    if(overlay&&draft)drawMaskOverlay(draft)
    renderPreview()
  })
}
function renderPreview() {
  const base=baseFrame()
  const edit=draft??timeline.current
  const film=filmSettings(edit)
  const color=film||edit.masks?.length?null:edit.color
  if(preview.width!==base.width) preview.width=base.width
  if(preview.height!==base.height) preview.height=base.height
  syncMaskCanvas()
  const image=!color || !color.mix || mixer.isPicking() ? base :
    new ImageData(colorize(base.data.slice(),color),base.width,base.height)
  const ctx=preview.getContext('2d')
  ctx.putImageData(image,0,0)
  if(!mixer.isPicking())finishPrint(ctx,edit)
}
byId('tools').addEventListener('click',()=>{if(bitmap) refresh()})

function currentLook() {
  return lookup.get(timeline.current.look)
}

let maskStackSignature = ''
function renderMaskLayers(edit) {
  const masks = edit.masks || []
  const groups = maskGroups(masks)
  const signature = JSON.stringify(groups.map(({ start, end }) => [masks[start].kind, !!masks[start].visible, !!masks[start].inverted, end - start, masks[start].exposure, masks[start].opacity, (masks[start].strokes || []).length]))
  if (signature === maskStackSignature) return
  maskStackSignature = signature
  const list = byId('maskLayers')
  list.replaceChildren()
  groups.forEach(({ start, end }, i) => {
    const layer = masks[start]
    const name = `Layer ${i + 1}: ${layer.kind}`
    const row = document.createElement('li')
    const label = document.createElement('span')
    label.textContent = name + ' · exposure ' + (layer.exposure ?? 0) + ' · opacity ' + (layer.opacity ?? 100) + '% · strokes ' + (layer.strokes || []).length + ' · erasers ' + (end - start - 1) + ' '
    row.append(label)
    for (const [action, caption] of [['visibility', 'Visible'], ['invert', 'Invert'], ['raise', 'Raise'], ['lower', 'Lower'], ['delete', 'Delete']]) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = caption
      button.dataset.layerIndex = String(i)
      button.dataset.action = action
      button.setAttribute('aria-label', caption + ' ' + name)
      if (action === 'visibility' || action === 'invert') button.setAttribute('aria-pressed', String(action === 'visibility' ? !!layer.visible : !!layer.inverted))
      button.disabled = (action === 'raise' && i === groups.length - 1) || (action === 'lower' && i === 0)
      button.onclick = () => {
        finishSlider()
        const next = changeMaskStack(timeline.current.masks || [], i, action)
        if (!next) return
        timeline.record({ ...timeline.current, masks: next })
        refresh()
        const count = maskGroups(next).length
        const target = Math.min(count - 1, action === 'raise' ? i + 1 : action === 'lower' ? i - 1 : i)
        const focus = list.querySelector(`[data-layer-index="${target}"][data-action="visibility"]`)
        if (focus) focus.focus(); else byId('maskClear').focus()
      }
      row.append(button)
    }
    list.append(row)
  })
}
function refresh(movingEdge=false) {
  byId('copyEdits').disabled=busy||!timeline; byId('pasteEdits').disabled=busy||!timeline||!copiedEdits
  const edit = draft ?? timeline.current
  syncDesign(edit)
  renderMaskLayers(edit)
  syncMaskCanvas()
  drawMaskOverlay(edit)
  const effects=edit.effects||{}
  for (const [name,,,initial] of advancedControls) { const input=byId('advanced-'+name), value=effects[name] ?? initial; if (input.valueAsNumber!==value) input.value=value; input.nextElementSibling.textContent=String(value) }
  for(const name of effectNames){
    const input=byId('effect-'+name)
    const value=effects[name]||0
    if(input.valueAsNumber!==value)input.value=value
    input.nextElementSibling.textContent=String(value)
  }
  let presetName=''
  for(const [name,values] of Object.entries(effectPresets)){
    if(effectNames.every(effectName=>(effects[effectName]||0)===(values[effectName]||0))){
      presetName=name
      break
    }
  }
  if(byId('effectPreset').value!==presetName)byId('effectPreset').value=presetName
  if(byId('effectSeed').valueAsNumber!==Number(effects.seed||0))byId('effectSeed').value=effects.seed||0
  const currentMask=edit.masks?.findLast(layer=>layer.kind===maskKind)
  if(currentMask)showMaskValues(maskKind,currentMask)
  // Dragging a crop handle only changes the overlay. The full photo behind
  // the grid is unchanged until the user selects Preview crop.
  if(movingEdge===true && !holdingBefore){
    framed.sync(busy,false)
    const out=bounds(bitmap,draft.crop)
    byId('size').textContent=out.width+' × '+out.height
    return
  }
  const amount = edit.amount
  slider.style.setProperty('--progress',amount+'%')
  byId('value').dataset.number=amount
  byId('historyButton').disabled=busy
  if(byId('applyPro'))byId('applyPro').disabled=!timeline.canUndo
  const tones = showPanels(edit,busy)
  mixer.sync(edit,busy)
  framed.sync(busy,holdingBefore)
  const output=holdingBefore?bitmap:bounds(bitmap,edit.crop)
  byId('size').textContent=output.width+' × '+output.height
  const look = currentLook()
  if (slider.valueAsNumber !== amount) slider.value = amount
  byId('value').textContent = amount + '%'
  byId('active').textContent = look?.name ?? 'Original'
  byId('original').disabled = busy
  byId('original').setAttribute('aria-pressed', String(!look))
  favorite.disabled = busy || !look
  favorite.setAttribute('aria-pressed', String(favorites.has(look?.name)))
  for (const button of byId('looks').children) {
    button.setAttribute('aria-pressed', String(button.textContent === look?.name))
  }
  byId('reset').disabled = busy || (!look && !edit.smart && !edit.offsets && !edit.color && !edit.crop && !edit.effects && !edit.design && !edit.masks?.length)
  slider.disabled = busy || !look
  byId('before').disabled = busy || !bitmap
  byId('undo').disabled = busy || !timeline.canUndo
  byId('redo').disabled = busy || !timeline.canRedo
  const adjusted = Object.values(tones).some(value => value !== 0) || !!edit.color?.mix
  const description = look ? look.name + ' ' + amount + '%' : 'Original'
  preview.setAttribute('aria-label', 'Photo preview · ' +
    (holdingBefore ? 'Original' : description + (adjusted ? ' with adjustments' : '')))
  cancelAnimationFrame(frame)
  if (holdingBefore) {
    frame = requestAnimationFrame(() => paint(preview, original, null, 100))
    return
  }
  frame = requestAnimationFrame(renderPreview)
}

function setBusy(value) {
  if (value) {
    mixer.stopPicker()
    finishSlider()
    endBefore()
  }
  if(value)movie.pause()
  busy = value
  byId('copyEdits').disabled=busy||!timeline; byId('pasteEdits').disabled=busy||!timeline||!copiedEdits
  for (const el of document.querySelectorAll('fieldset, #tools button')) el.disabled = busy || !bitmap
  byId('open').disabled = busy
  byId('openBatch').disabled = busy
  byId('export').disabled = busy || !bitmap
  byId('projectButton').disabled=busy||!bitmap
  byId('before').disabled = busy || !bitmap
  for (const button of byId('looks').children) button.disabled = busy
  if (bitmap) refresh()
}

const beforeButton = byId('before')

function beginBefore() {
  if (busy || !bitmap || holdingBefore) return
  holdingBefore = true
  framed.sync(busy,true)
  byId('size').textContent=bitmap.width+' × '+bitmap.height
  beforeButton.setAttribute('aria-pressed','true')
  cancelAnimationFrame(frame)
  paint(preview, original, null, 100)
  preview.setAttribute('aria-label','Photo preview · Original')
}

function endBefore(releasePointer = true) {
  if (!holdingBefore) return
  touchCompare = false
  holdingBefore = false
  beforeKeyboard = false
  beforeButton.setAttribute('aria-pressed','false')
  if (releasePointer && beforePointer !== null) {
    const pointer = beforePointer
    beforePointer = null
    if (beforeButton.hasPointerCapture(pointer)) beforeButton.releasePointerCapture(pointer)
  } else {
    beforePointer = null
  }
  refresh()
}

let touchCompare=false
document.addEventListener('pointerdown',event=>{
  if(touchCompare&&!beforeButton.contains(event.target))endBefore()
},true)
beforeButton.addEventListener('pointerdown', event => {
  if(event.pointerType==='touch' && byId('workspace')?.offsetWidth && !document.body.classList.contains('pro')){
    event.preventDefault()
    touchCompare=true
    if(holdingBefore)endBefore()
    else beginBefore()
    return
  }
  if (holdingBefore || event.button !== 0) return
  event.preventDefault()
  beforePointer = event.pointerId
  beforeButton.setPointerCapture(event.pointerId)
  beginBefore()
})
beforeButton.addEventListener('pointerup', event => {
  if (beforePointer === event.pointerId) endBefore()
})
beforeButton.addEventListener('pointercancel', () => {
  if (holdingBefore) endBefore(false)
})
beforeButton.addEventListener('lostpointercapture', () => {
  if(touchCompare)return
  if (holdingBefore) endBefore(false)
})
beforeButton.addEventListener('keydown', event => {
  if (event.code !== 'Space' && event.key !== ' ') return
  event.preventDefault()
  if (event.repeat || beforeKeyboard) return
  beforeKeyboard = true
  beginBefore()
})
beforeButton.addEventListener('keyup', event => {
  if (event.code !== 'Space' && event.key !== ' ') return
  event.preventDefault()
  if (beforeKeyboard) endBefore(false)
})
window.addEventListener('blur', () => endBefore())
beforeButton.addEventListener('blur', () => {
  if (beforeKeyboard) endBefore()
})

async function decode(file) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) {
    throw new Error('Couldn’t read this photo. Try a PNG, JPEG or WebP.')
  }
  let image
  try {
    image = await createImageBitmap(file, {imageOrientation:'from-image'})
  } catch {
    throw new Error('Couldn’t read this photo. Try a PNG, JPEG or WebP.')
  }
  if (image.width * image.height > 16000000 || Math.max(image.width, image.height) > 8192) {
    image.close()
    throw new Error('Try a photo under 16 MP and 8192 pixels per side.')
  }
  return image
}

function makePhoto(file, name, image, initial) {
  const thumb = document.createElement('canvas')
  paint(thumb, sample(image, 72), null, 100)
  return {
    file, name, thumb, selected: true,
    history: new EditHistory({look: initial?.name ?? null, amount: initial ? 80 : 100})
  }
}

const movie=wireMovie({
  frame(video){
    if(busy||video!==bitmap)return
    original=sample(video,1280)
    rasterKey=previewKey=null
    if(holdingBefore)paint(preview,original,null,100)
    else renderPreview()
  },
  source(video,width,height,crop){
    const frame=document.createElement('canvas')
    frame.width=width;frame.height=height
    const context=frame.getContext('2d')
    drawSource(context,video,crop)
    const pixels=context.getImageData(0,0,width,height)
    frame.width=frame.height=0
    return pixels
  },
  current:()=>({edit:timeline.current,recipe:currentLook(),name:filename,file:activePhoto.file}),
  deliver,status:text=>{message.textContent=text}
})
function activate(photo, image) {
  selectSample(photo.file)
  const pixels = sample(image, 1280)
  const thumb = sample(image, 200)
  const nextScene = meter(thumb.data)
  paint(byId("neutral"),thumb,null,100)
  for (const recipe of recipes) paint(byId(recipe.name), thumb, recipe, 100)
  lookGeometry = JSON.stringify(full)
  scene = nextScene
  picks=recommend(thumb,scene)
  filterLooks()
  byId('label').classList.toggle('sample',photo.file instanceof Blob && !(photo.file instanceof File) && photo.name==='Amalfi.png')
  bitmap?.close()
  bitmap = image
  activePhoto = photo
  filename = photo.name
  original = pixels
  bars = rasterKey = raster = undefined
  framed.reset()
  thumbnail = thumb
  previewKey = sampleKey = previewBase = null
  mixer.reset()
  timeline = photo.history
  movie.attach(image)
  byId('label').textContent = filename
  byId('size').textContent = bitmap.width + ' × ' + bitmap.height
  message.textContent = ''
}

async function choose(photo) {
  if (photo === activePhoto || busy) return
  setBusy(true)
  let image
  try {
    image = await decode(photo.file)
    activate(photo, image)
    image = null
  } catch (error) {
    message.textContent = error.message
  } finally {
    image?.close()
    setBusy(false)
  }
}

async function openFiles(files, initial = null) {
  if (!files.length || busy) return
  setBusy(true)
  const next = []
  const failures = []
  try {
    for (const item of files.slice(0, 100)) {
      let image
      try {
        const clip=item.file.type.startsWith('video/')
        if(clip&&files.length>1)throw new Error('Open one clip at a time.')
        image = clip?await loadClip(item.file):await decode(item.file)
        const photo = makePhoto(item.file, item.name, image, initial)
        if (!next.length) {
          activate(photo, image)
          image = null
        }
        next.push(photo)
      } catch (error) {
        failures.push(error.message)
      } finally {
        image?.close()
      }
    }
    if (next.length) {
      updateBatch(next)
    }
    if (failures.length || files.length > 100) {
      message.textContent = next.length ?
        'Opened ' + next.length + ' photos. Skipped ' + (files.length - next.length) + '.' :
        failures[0]
    }
  } finally {
    setBusy(false)
  }
}

byId('open').onclick = () => byId('file').click()
document.addEventListener('paste',event=>{
  if(busy||document.querySelector('dialog[open]')||document.body.classList.contains('pro')||event.target.closest('input,textarea,[contenteditable]'))return
  const files=Array.from(event.clipboardData?.files??[]).filter(file=>file.type.startsWith('image/'))
  if(!files.length)return
  event.preventDefault()
  openFiles(files.map(file=>({file,name:file.name})))
})
byId('file').onchange = event => {
  const files = Array.from(event.target.files, file => ({file, name: file.name}))
  event.target.value = ''
  openFiles(files)
}
// Preview every input, commit just once when the gesture ends. A keyboard
// step also produces a change event, without any delay or debounce timer.
slider.oninput = () => {
  draft = {...timeline.current, amount: slider.valueAsNumber}
  slider.style.setProperty('--progress',draft.amount+'%')
  byId('value').dataset.number=draft.amount
  byId('value').textContent=draft.amount+'%'
  dragPreview()
}

function finishSlider() {
  if (!draft) return
  timeline.record(draft)
  draft = null
  refresh()
}
slider.addEventListener('change', finishSlider)
slider.addEventListener('blur', finishSlider)
slider.addEventListener('pointercancel', finishSlider)
window.addEventListener('blur', finishSlider)

function selectLook(name) {
  finishSlider()
  let amount = name && name===timeline.current.look ? timeline.current.amount : 100
  if(name && family.value==='Picks'){
    const look=recipes.find(r=>r.name===name)
    const contrast=Math.max(0,scene.high-scene.low-.62)*Math.max(0,look.contrast-1)
    const color=Math.max(0,scene.chroma-.16)*Math.max(0,look.saturation-.9)
    amount=Math.max(42,Math.round(87-contrast*180-color*165-(scene.mid<.3 && look.light<0?16:0)))
  }
  timeline.record({...timeline.current, look:name, amount})
  refresh()
}

function moveHistory(redo) {
  if (busy || !timeline) return
  mixer.stopPicker()
  finishSlider()
  if (redo) timeline.redo()
  else timeline.undo()
  refresh()
}

byId('reset').onclick = () => {
  finishSlider()
  framed.reset()
  timeline.record({look:null,amount:100})
  refresh()
}
byId('original').onclick = () => selectLook(null)
byId('undo').onclick = () => moveHistory(false)
byId('redo').onclick = () => moveHistory(true)
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.isComposing || event.altKey || busy || !timeline) return
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return
  const target = event.target
  if (target.isContentEditable || target.closest('textarea, select, [role="textbox"], input:not([type="range"])')) return
  event.preventDefault()
  moveHistory(event.shiftKey)
})

// Grade horizontal strips in place on the export canvas. A 16 MP photo
// otherwise needs several simultaneous 64 MB buffers and blocks the UI.
async function exportPhoto(canvas,photo,recipe,edit,signal,progress) {
  const {width,height}=bounds(photo,edit.crop)
  canvas.width=width
  canvas.height=height
  const context=canvas.getContext('2d',{willReadFrequently:true})
  drawSource(context,photo,edit.crop)
  const tones=resolved(edit)
  const film=filmSettings(edit)
  const localPad=(edit.masks||[]).reduce((n,m)=>n+(m.clarity||m.texture?Math.max(1,Math.round(Math.min(width,height)*.01)):0),0)
  const pad=support(width,height,film)+localPad
  const rows=Math.max(pad*2,Math.floor(256000/width))
  let lastYield=performance.now(), prior=null
  for(let y=0;y<height;y+=rows) {
    signal?.throwIfAborted()
    const count=Math.min(rows,height-y), start=Math.max(0,y-pad), end=Math.min(height,y+count+pad)
    const source=context.getImageData(0,start,width,end-start)
    if (prior) source.data.set(prior)
    const kept=Math.min(pad,y+count); prior=source.data.slice((y+count-kept-start)*width*4,(y+count-start)*width*4)
    const graded=developPhoto(source,recipe,edit.amount,tones,edit.color,start,height)
    const extended=applyEffects(graded,width,end-start,film||{},edit.effects?.seed||0,start,height)
    const textured=extended.slice((y-start)*width*4,(y-start+count)*width*4)
    const pixels=localPad
      ?applyMasks(extended,width,end-start,edit.masks,start,height,{image:photo,crop:edit.crop??full}).slice((y-start)*width*4,(y-start+count)*width*4)
      :applyMasks(textured,width,count,edit.masks||[],y,height,{image:photo,crop:edit.crop??full})
    context.putImageData(new ImageData(pixels,width,count),0,y)
    if(y+count<height && performance.now()-lastYield>35) {
      progress?.((y+count)/height)
      // Yield to ordinary tasks too. A chain of scheduler.yield() continuations
      // can take priority over input and timers until the last strip finishes.
      await new Promise(resolve=>setTimeout(resolve,0))
      lastYield=performance.now()
    }
  }
  finishPrint(context,edit)
}

byId('export').onclick = async () => {
  if(movie.active){
    setBusy(true)
    try{await movie.save()}catch(error){message.textContent=error.message}
    finally{setBusy(false)}
    return
  }
  byId('exportFormat').value='png'
  byId('exportScale').value='1'
  byId('exportDouble').checked=false
  byId('exportQuality').value='92'
  openExport()
}
function exportSettings(){
  const jpeg=byId('exportFormat').value==='jpeg'
  byId('qualityRow').hidden=!jpeg
  byId('exportRun').textContent=jpeg?'Save JPEG':'Save PNG'
  byId('exportScale').disabled=byId('exportDouble').checked
  if(byId('exportDouble').checked)byId('exportScale').value='1'
}
function openExport(){
  exportSettings()
  byId('exportDialog').showModal()
}
byId('exportFormat').onchange=byId('exportDouble').onchange=exportSettings
byId('exportCancel').onclick=()=>byId('exportDialog').close()
byId('exportRun').onclick=async()=>{
  byId('exportDialog').close()
  setBusy(true)
  const canvas = document.createElement('canvas')
  const button=byId('export')
  const label=button.querySelector('span').textContent
  button.setAttribute('aria-busy','true')
  button.setAttribute('aria-label',label)
  try {
    await exportPhoto(canvas,bitmap,currentLook(),timeline.current,undefined,
      fraction => {button.querySelector('span').textContent = Math.floor(100*fraction)+'%'})
    const scale=Number(byId('exportScale').value)
    const double=byId('exportDouble').checked
    if(scale!==1 || double){
      const source=document.createElement('canvas')
      source.width=canvas.width;source.height=canvas.height
      source.getContext('2d').drawImage(canvas,0,0)
      const targetWidth=Math.round(source.width*(double?2:scale))
      const targetHeight=Math.round(source.height*(double?2:scale))
      if(targetWidth*targetHeight>64000000||Math.max(targetWidth,targetHeight)>12000)throw new RangeError('Export exceeds 64 MP.')
      canvas.width=targetWidth;canvas.height=targetHeight
      canvas.getContext('2d').drawImage(source,0,0,targetWidth,targetHeight)
      source.width=source.height=0
    }
    button.querySelector('span').textContent='Saving…'
    const format=byId('exportFormat').value
    const mime=format==='jpeg'?'image/jpeg':'image/png'
    if(format==='jpeg'){const ctx=canvas.getContext('2d');const data=ctx.getImageData(0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)}
    const quality=Number(byId('exportQuality').value)/100
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,quality))
    if (!blob) throw Error()
    deliver(blob, filename.replace(/\.[^.]+$/, '') + '-LumaRoll.'+(format==='jpeg'?'jpg':'png'))
    message.textContent = ''
  } catch {
    message.textContent = 'Export failed. Try a smaller photo.'
  } finally {
    canvas.width=0
    button.querySelector('span').textContent=label
    button.setAttribute('aria-label',label)
    button.removeAttribute('aria-busy')
    setBusy(false)
  }
}

function deliver(blob, name) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

const updateBatch = wireBatch({
  choose,
  current: () => activePhoto,
  commit: finishSlider,
  refresh,
  deliver,
  async autoCrop(photo) {
    const image = photo === activePhoto ? bitmap : await decode(photo.file)
    try {
      const crop=detectBars(sample(image))
      return crop?{crop,image:{width:image.width,height:image.height}}:null
    } finally {
      if (image !== bitmap) image.close()
    }
  },
  async render(photo, signal, progress) {
    const image = photo === activePhoto ? bitmap : await decode(photo.file)
    const canvas = document.createElement('canvas')
    try {
      signal.throwIfAborted()
      const edit = photo.history.current
      const recipe = lookup.get(edit.look)
      await exportPhoto(canvas, image, recipe, edit, signal, progress)
      signal.throwIfAborted()
      const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      signal.throwIfAborted()
      if (!png) throw new Error('Could not export ' + photo.name + '.')
      return png
    } finally {
      canvas.width = 0
      if (image !== bitmap) image.close()
    }
  }
})

let projectDB
async function loadProjectDB(){
  if(!projectDB)projectDB=await openProjectsDB()
  return projectDB
}
async function refreshProjectList(){
  const db=await loadProjectDB()
  const items=await listProjects(db)
  const select=byId('projectList')
  select.replaceChildren()
  for(const item of items)select.add(new Option(item.name,item.id))
  if(!items.length)select.add(new Option('No saved projects yet',''))
  select.disabled=!items.length
  byId('projectOpen').disabled=byId('projectDelete').disabled=!items.length
}
byId('projectButton').onclick=async()=>{
  byId('projectDialog').showModal()
  try{await refreshProjectList();byId('projectStatus').textContent=''}catch(error){byId('projectStatus').textContent=error.message}
}
byId('projectSave').onclick=async()=>{
  if(!bitmap)return
  const name=byId('projectName').value.trim()
  if(!name){byId('projectName').focus();return}
  try{
    const db=await loadProjectDB()
    await saveProject(db,{id:crypto.randomUUID(),name,updated:Date.now(),settings:projectSettings(timeline.current)})
    byId('projectName').value=''
    await refreshProjectList()
    byId('projectStatus').textContent='Saved locally.'
  }catch(error){byId('projectStatus').textContent='Could not save the project.'}
}
byId('projectOpen').onclick=async()=>{
  try{
    const db=await loadProjectDB()
    const item=(await listProjects(db)).find(row=>row.id===byId('projectList').value)
    if(!item)return
    const settings=parseProjectSettings(JSON.stringify(item.settings))
    timeline.replace(settings)
    if(activePhoto)activePhoto.history=timeline
    refresh()
    byId('projectStatus').textContent='Reopened '+item.name+'.'
  }catch(error){byId('projectStatus').textContent='Could not reopen the project.'}
}
byId('projectDelete').onclick=async()=>{
  try{
    const db=await loadProjectDB()
    await deleteProject(db,byId('projectList').value)
    await refreshProjectList()
    byId('projectStatus').textContent='Deleted the local project.'
  }catch(error){byId('projectStatus').textContent='Could not delete the project.'}
}
byId('settingsExport').onclick=()=>{
  if(!timeline)return
  const blob=new Blob([JSON.stringify(projectSettings(timeline.current),null,2)],{type:'application/json'})
  deliver(blob,filename.replace(/\.[^.]+$/,'')+'-LumaRoll-settings.json')
}
byId('settingsImport').onclick=()=>byId('settingsFile').click()
byId('settingsFile').onchange=async event=>{
  const file=event.target.files?.[0];event.target.value=''
  if(!file)return
  try{
    const settings=parseProjectSettings(await file.text())
    timeline.replace(settings);if(activePhoto)activePhoto.history=timeline
    refresh();byId('projectStatus').textContent='Imported settings.'
  }catch(error){byId('projectStatus').textContent=error.message}
}

byId('closeHistory').onclick=()=>byId('editHistory').close()
byId('historyButton').onclick=()=>{
  finishSlider()
  const list=byId('historyList')
  list.replaceChildren()
  timeline.entries.forEach((edit,index)=>{
    const li=document.createElement('li'),button=document.createElement('button')
    button.textContent=[edit.look?edit.look+' '+edit.amount+'%':'Original',edit.crop&&'Crop',edit.smart&&'Auto',edit.offsets&&'Adjust',edit.effects&&'Effects',edit.color&&'HSL',edit.design&&'Studio',edit.masks?.length?'Masks':''].filter(Boolean).join(' · ')
    button.setAttribute('aria-pressed',String(index===timeline.position))
    button.onclick=()=>{timeline.seek(index);refresh();byId('editHistory').close()}
    li.append(button)
    list.append(li)
  })
  byId('editHistory').showModal()
}
let recipes,lookup
try {
  const catalog = await (await fetch(new URL('./looks.json',import.meta.url))).json()
  recipes = catalog
  const retired=await (await fetch(new URL("./legacy-looks.json",import.meta.url))).json()
  lookup=new Map([...retired,...recipes].map(item=>[item.name,item]))
  loadFavorites()
  for (const group of new Set(recipes.map(recipe => recipe.family))) {
    family.add(new Option(group))
  }
  for (const recipe of recipes) {
    const button = document.createElement('button')
    button.dataset.family = recipe.family
    if(recipes.indexOf(recipe)>=24)button.dataset.extra=''
    button.disabled = true
    const thumb = document.createElement('canvas')
    thumb.id = recipe.name
    thumb.setAttribute('aria-hidden','true')
    button.append(thumb, recipe.name)
    button.onclick = () => selectLook(recipe.name)
    byId('looks').append(button)
  }
  filterLooks()
  const photo = await (await fetch(new URL('./amalfi.png',import.meta.url))).blob()
  await openFiles([{file: photo, name: 'Amalfi.png'}], recipes[0])
  wireSamples(photo,async (file,name)=>{
    if (busy || document.body.classList.contains('pro'))return
    const look=currentLook()
    await openFiles([{file,name}],look)
  })
} catch {
  message.textContent = 'Couldn’t load the editor. Start npm run dev and open its local address.'
}


if(bitmap)setupPhone({
  filterLooks,
  review:{
    decode,sample,
    current(){finishSlider();endBefore();return timeline.current},
    source:edit=>sample(bitmap,1280,edit.crop),
    render(edit){
      const {data,width,height}=sample(bitmap,1280,edit.crop)
      const look=lookup.get(edit.look)
      const pixels=developPhoto({data,width,height},look,edit.amount,resolved(edit),edit.color)
      const film=applyEffects(pixels,width,height,filmSettings(edit)||{},edit.effects?.seed||0)
      return new ImageData(applyMasks(film,width,height,edit.masks||[],0,height,{image:bitmap,crop:edit.crop}),width,height)
    },
    apply(edit){timeline.record(edit);refresh()}
  },
  quickFix(changes){
    finishSlider()
    let edit=timeline.current
    for(const [key,value] of Object.entries(changes))edit=manual(edit,key,Math.round(value))
    timeline.record(edit)
    refresh()
  },
  reading:()=>scene,
  resetGroup(group){
    finishSlider()
    const edit={...timeline.current}
    if(group==="tone"){delete edit.offsets;delete edit.smart;delete edit.base}
    else delete edit.effects
    timeline.record(edit)
    refresh()
  },
  startMasks(){
    finishSlider()
    endBefore()
    timeline=new EditHistory(timeline.current)
  },
  finishMasks(apply){
    finishSlider()
    endBefore()
    maskStroke=null
    const edit=timeline.current
    timeline=activePhoto.history
    if(apply)timeline.record(edit)
    refresh()
  }
})

if(bitmap)wireViewer()
