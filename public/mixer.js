import {centers, seasons, accents, season, changeBand, isolate, mix, clearColor, locate, pick} from './color.js'

const get = id => document.getElementById(id)
const neutral = [0,0,0]
const colors = {Red:'#fe5149',Orange:'#ff943d',Yellow:'#ffda4d',Green:'#70c96c',Aqua:'#38d2cc',Blue:'#5994ff',Purple:'#ad82f8',Pink:'#fa79bb'}
const equal = (a,b) => a.every((value,i)=>value===b[i])
const pressed = (button,value) => button.setAttribute('aria-pressed',String(value))

function match(color) {
  if (!color || color.only) return null
  return Object.keys(seasons).find(name => {
    const bands=seasons[name].bands
    return Object.keys(centers).every(key=>equal(bands[key]??neutral,color.bands[key]??neutral))
  })
}

export function wireMixer({current,change,commit,refresh,readFrame}) {
  const area=get('mixer'), preview=get('preview'), picker=get('picker')
  const status=get('mixStatus'), keep=get('isolate')
  const hint=document.createElement('span')
  hint.id='pickHint'
  hint.setAttribute('role','status')
  picker.after(hint)
  let active='Red', picking=false
  const chips={}, swatches={}, dials={}
  const values = edit => edit.color?.bands[active]??neutral
  const notify = text => {
    const target=picking?hint:status
    if(target.textContent!==text) target.textContent=text
  }

  function stopPicker() {
    if(!picking) return
    picking=false
    hint.textContent=''
    preview.classList.remove('picking')
    pressed(picker,false)
    picker.querySelector('span').textContent='Pick color'
    notify('')
    refresh()
  }
  function use(update,live=false) {
    stopPicker()
    notify('')
    change(update(current()),live)
  }
  function choose(key) {
    stopPicker()
    active=key
    notify('')
    sync(current(),false)
  }
  for(const [name,recipe] of Object.entries(seasons)) {
    const chip=document.createElement('button')
    const sample=document.createElement('canvas')
    sample.setAttribute('aria-hidden','true')
    chip.append(sample,name)
    chip.onclick=()=>{
      active=recipe.focus
      use(edit=>season(edit,name))
    }
    get('seasons').append(chip)
    chips[name]=chip
  }
  for(const name of Object.keys(centers)) {
    const b=document.createElement('button')
    b.setAttribute('aria-label',name)
    b.title=name
    b.style.setProperty('--swatch',colors[name])
    b.onclick=()=>choose(name)
    get('channels').append(b)
    swatches[name]=b
  }

  for(const [index,label] of ['Hue','Saturation','Lightness','Mix'].entries()) {
    const isMix=index===3
    const row=document.createElement('div')
    row.className='dial'
    const title=document.createElement('label')
    title.textContent=label
    const slider=document.createElement('input')
    title.htmlFor=slider.id='color'+label
    slider.type='range'
    slider.min=isMix?0:-100
    slider.max=100
    const clear=document.createElement('button')
    clear.setAttribute('aria-label','Reset HSL '+label)
    clear.title='Reset '+label
    const update=(value,live)=>use(edit=>{
      if(isMix) return mix(edit,value)
      const next=[...values(edit)]
      next[index]=value
      return changeBand(edit,active,next)
    },live)
    clear.onclick=()=>update(isMix?100:0,false)
    slider.oninput=()=>update(slider.valueAsNumber,true)
    for(const event of ['change','blur','pointercancel']) slider.addEventListener(event,commit)
    row.append(title,slider,clear)
    get('colorDials').append(row)
    dials[index]={slider,clear}
  }
  get('clearColor').onclick=()=>use(clearColor)
  get('accent').onclick=()=>use(edit=>changeBand(mix(edit,edit.color?.mix||100),active,accents[active]))
  keep.onclick=()=>use(edit=>isolate(edit,active))

  picker.onclick=()=>{
    if(picking) return stopPicker()
    commit()
    notify('')
    picking=true
    pressed(picker,true)
    picker.querySelector('span').textContent='Cancel'
    preview.classList.add('picking')
    notify('Tap a color in the photo. HSL is paused.')
    refresh()
  }
  preview.addEventListener('click',event=>{
    if(!picking || area.disabled || area.hidden) return
    const frame=readFrame()
    const point=locate(preview.getBoundingClientRect(),frame.width,frame.height,event.clientX,event.clientY)
    if(!point) return notify('Tap inside the photo.')
    const name=pick(frame,...point)
    if(!name) return notify('That spot is neutral. Try another color.')
    choose(name)
    notify(name+' selected. Adjust the sliders or try Keep only.')
  })
  window.addEventListener('keydown',event=>{
    if(picking && event.key==='Escape') stopPicker()
  })
  get('tools').addEventListener('click',stopPicker)
  for(const id of ['before','undo','redo','reset','open','export']) {
    get(id).addEventListener('pointerdown',stopPicker)
    get(id).addEventListener('click',stopPicker)
  }

  function sync(edit,busy) {
    area.disabled=busy
    const color=edit.color
    const name=match(color)
    // Returning to a preset value during a drag must not redirect the next input.
    for(const [id,chip] of Object.entries(chips)) pressed(chip,id===name)
    for(const [id,swatch] of Object.entries(swatches)) {
      pressed(swatch,id===active)
      swatch.classList.toggle('changed',!!color?.bands[id])
    }
    get('channel').textContent=active
    get('clearColor').disabled=!color
    get('accent').title='Boost '+active.toLowerCase()
    keep.title='Keep only '+active.toLowerCase()
    pressed(keep,color?.only===active)
    get('accent').disabled=equal(values(edit),accents[active]) && color?.mix!==0
    const settings=[...values(edit),color?.mix??100]
    // Keep the track endpoints aligned with the half-degree hue scale.
    const center=centers[active]
    area.style.setProperty('--center',center)
    area.style.setProperty('--shifted',center+settings[0]/2)
    settings.forEach((v,i)=>{
      const {slider,clear}=dials[i]
      const display=i===3?v+'%':(v>0?'+':'')+v
      if(slider.valueAsNumber!==v) slider.value=v
      clear.textContent=display
      clear.disabled=v===(i===3?100:0)
      slider.setAttribute('aria-valuetext',i===3?display:active+' '+display)
      clear.setAttribute('aria-description','Current value '+display)
    })
    if(!picking) notify(color?.mix===0?'Mix is at zero. Raise it to see your changes.':
      color?.only?'Keeping '+color.only.toLowerCase()+'. Adjust Mix to bring other colors back.':'')
  }
  return {
    sync, stopPicker, chips,
    isPicking:()=>picking,
    reset:()=>{stopPicker();active='Red'}
  }
}
