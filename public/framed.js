import {dimensions,full,edges,turn,rotateInsets,setInset,validProfile,conflict,ratios} from './crop.js'

const get=id=>document.getElementById(id)
const storageKey='lumaroll.crop.v1'
const guidance='Drag the gold handles or type a percentage.'
const keyOf=name=>name.trim().toLowerCase()
const sameName=(a,b)=>keyOf(a)===keyOf(b)
const format=value=>String(Number((value*100).toFixed(3)))

export function wireFramed({image,current,update,commit,refresh,findBars}){
  const area=get('framed'),layer=get('cropLayer'),box=get('cropBox')
  const list=get('profileList'),name=get('profileName'),view=get('cropView')
  const note=get('cropNote'),status=get('profileNote')
  const inputs={}
  let toastTimer
  new MutationObserver(()=>{
    if(!document.documentElement.hasAttribute('data-phone')||area.hidden||note.textContent===guidance)return
    const message=get('message'),text=note.textContent
    message.textContent=text
    clearTimeout(toastTimer)
    toastTimer=setTimeout(()=>{if(message.textContent===text)message.textContent=''},2200)
  }).observe(note,{childList:true})
  let result=false,drag=null,profiles=[],locked=false,storageError=''
  const active=()=>current()?.crop??full
  const editing=()=>!area.hidden&&!result
  const more=get('cropMore')
  function details(open){
    area.classList.toggle('detailsOpen',open)
    more.setAttribute('aria-expanded',String(open))
    more.textContent=open?'Back to crop':'Edges & profiles'
  }
  more.onclick=()=>details(!area.classList.contains('detailsOpen'))
  const selected=()=>profiles.find(p=>p.name===list.value)

  function position(){
    if(layer.hidden||!image())return
    const frame=get('preview').getBoundingClientRect()
    const stage=get('stage').getBoundingClientRect()
    const crop=active()
    const {width,height}=dimensions(image(),crop)
    const scale=Math.min(frame.width/width,frame.height/height)
    const w=width*scale,h=height*scale
    const zoom=Number(getComputedStyle(document.body).zoom)||1
    Object.assign(layer.style,{left:(frame.left-stage.left+(frame.width-w)/2)/zoom+'px',
      top:(frame.top-stage.top+(frame.height-h)/2)/zoom+'px',width:w/zoom+'px',height:h/zoom+'px'})
    for(const edge of edges)box.style[edge]=crop[edge]*100+'%'
  }
  new ResizeObserver(position).observe(get('stage'))

  function apply(crop,live=false,message=guidance,preview=false){
    if(locked)return
    result=preview
    note.textContent=message
    const next={...current()}
    if(crop.turns||edges.some(edge=>crop[edge])||crop.mirrored||crop.angle||crop.zoom>1||crop.x||crop.y||(crop.aspect&&crop.aspect!=='Original'))next.crop=crop
    else delete next.crop
    update(next,live)
  }
  function finish(event){
    if(!drag||event.pointerId!==drag.id)return
    drag=null
    commit()
  }
  for(const edge of edges){
    const label=document.createElement('label')
    const title=edge[0].toUpperCase()+edge.slice(1)
    const input=document.createElement('input')
    input.type='number'
    input.inputMode='decimal'
    input.min=0
    input.max=99
    input.step='any'
    input.id='inset-'+edge
    input.setAttribute('aria-label',title+' inset percent')
    input.onchange=()=>{
      if(!Number.isFinite(input.valueAsNumber)){
        input.value=format(active()[edge])
        return
      }
      const v=input.valueAsNumber/100
      const next=setInset(active(),edge,v,image())
      apply(next,false,next[edge]===v?guidance:'Limited to keep part of the image visible.')
      input.value=format(next[edge])
    }
    input.onkeydown=e=>{
      if(e.key==='Enter')input.blur()
      if(e.key==='Escape'){input.value=format(active()[edge]);input.blur()}
    }
    const caption=document.createElement('span')
    caption.textContent=title+' %'
    label.append(caption,input)
    get('insets').append(label)
    inputs[edge]=input

    const handle=document.createElement('div')
    handle.className='edge '+edge
    handle.dataset.edge=edge
    handle.setAttribute('aria-hidden','true')
    box.append(handle)
    handle.onpointerdown=e=>{
      if(locked||drag||e.button!==0)return
      e.preventDefault()
      document.activeElement?.blur()
      handle.setPointerCapture(e.pointerId)
      const rect=layer.getBoundingClientRect()
      const vertical=edge==='top'||edge==='bottom'
      drag={id:e.pointerId,start:active(),origin:vertical?e.clientY:e.clientX,
        length:vertical?rect.height:rect.width,vertical}
    }
    handle.onpointermove=e=>{
      if(!drag||e.pointerId!==drag.id||!drag.length)return
      const delta=((drag.vertical?e.clientY:e.clientX)-drag.origin)/drag.length
      const direction=edge==='bottom'||edge==='right'?-1:1
      apply(setInset(drag.start,edge,drag.start[edge]+direction*delta,image()),true)
    }
    handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=finish
  }
  get('trim').onclick=()=>{
    const crop=findBars()
    if(crop)apply(rotateInsets(crop,active().turns),false,'Black edges removed. Check the preview.')
    else note.textContent='No solid black bars found. Your crop is unchanged.'
  }
  get('rotate').onclick=()=>apply(turn(active()),false,guidance,result)
  get('mirror').onclick=()=>apply({...active(),mirrored:!active().mirrored},false,'Mirrored crop preview.',true)
  const optionsByRatio=[]
  for(const name of Object.keys(ratios)){
    const button=document.createElement('button')
    button.textContent=name
    button.onclick=()=>apply({...active(),aspect:name},false,'Crop preview.',true)
    get('ratios').append(button)
    optionsByRatio.push(button)
  }
  const axes={zoom:[1,5,1],angle:[-25,25,0],x:[-1,1,0],y:[-1,1,0]}
  const dial=get('cropDial'),axis=get('cropAxis')
  function setDial(){
    const key=axis.value,[min,max,normal]=axes[key]
    dial.min=min;dial.max=max
    dial.value=active()[key]??normal
    get('cropValue').textContent=dial.value+(key==='angle'?'°':key==='zoom'?'×':'')
  }
  axis.onchange=setDial
  dial.oninput=()=>{
    if(locked)return
    result=true
    const crop={...active(),[axis.value]:dial.valueAsNumber}
    update({...current(),crop},true)
    setDial()
  }
  dial.onchange=dial.onblur=commit
  get('clearCrop').onclick=()=>apply(full)
  view.onclick=()=>{
    result=!result
    note.textContent=result?'This is the area that will be exported.':guidance
    refresh()
  }
  get('tools').addEventListener('click',()=>{result=false;note.textContent=guidance})
  function options(pick){
    list.replaceChildren()
    for(const profile of profiles)list.add(new Option(profile.name,profile.name))
    if(!profiles.length)list.add(new Option('No saved profiles',''))
    if(profiles.some(p=>p.name===pick))list.value=pick
    list.disabled=get('applyProfile').disabled=get('deleteProfile').disabled=!profiles.length
  }
  function load(){
    const previous=list.value
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey)??'[]')
      if(!Array.isArray(saved)||!saved.every(validProfile))throw Error()
      profiles=saved
      storageError=''
    }catch{
      profiles=[]
      storageError='Saved profiles unavailable. You can still crop manually.'
    }
    status.textContent=storageError
    options(previous)
  }
  window.addEventListener('storage',event=>{
    if(event.key===storageKey||event.key===null)load()
  })
  function save(next,pick,message){
    try{
      localStorage.setItem(storageKey,JSON.stringify(next))
      profiles=next
      options(pick)
      status.textContent=message
    }catch{
      status.textContent='Could not save changes to browser storage.'
    }
  }
  list.onchange=()=>{status.textContent='';name.value=list.value}
  name.onkeydown=event=>{
    if(event.key==='Enter'&&!event.isComposing)get('saveProfile').click()
  }
  get('saveProfile').onclick=()=>{
    if(storageError){status.textContent=storageError;return}
    const title=name.value.trim()
    if(!title){status.textContent='Enter a profile name.';name.focus();return}
    const existing=profiles.find(p=>sameName(p.name,title))
    if(existing&&!confirm('Replace the saved crop “'+existing.name+'”?'))return
    const photo=image()
    const entry={name:title,ratio:photo.width/photo.height,crop:{...active()}}
    save([...profiles.filter(p=>p!==existing),entry],title,'Saved “'+title+'” in this browser.')
  }
  get('deleteProfile').onclick=()=>{
    const p=selected()
    if(p&&confirm('Delete “'+p.name+'” from this browser?'))
      save(profiles.filter(item=>item!==p),null,'Profile deleted.')
  }
  get('applyProfile').onclick=()=>{
    const p=selected()
    if(!p)return
    if(conflict(p,image())&&!confirm('This photo has a different aspect ratio. Apply the same percentage crop anyway?')){
      status.textContent='Different aspect ratio. Crop unchanged.'
      return
    }
    apply({...p.crop})
    status.textContent='Applied “'+p.name+'”.'
  }
  load()
  function sync(busy,before){
    locked=busy
    if(area.hidden){
      if(area.classList.contains("detailsOpen"))details(false)
      layer.hidden=true
      return
    }
    const crop=active()
    get('mirror').setAttribute('aria-pressed',String(!!crop.mirrored))
    for(const button of optionsByRatio)button.setAttribute('aria-pressed',String(button.textContent===(crop.aspect||'Original')))
    setDial()
    for(const key of edges){
      if(document.activeElement!==inputs[key])inputs[key].value=format(crop[key])
    }
    layer.hidden=!editing()||before
    layer.inert=busy
    position()
    get('clearCrop').disabled=!current().crop
    get('saveProfile').disabled=!current().crop
    view.setAttribute('aria-pressed',String(result))
    view.textContent=result?'Edit crop':'Preview crop'
    if(!note.textContent)note.textContent=guidance
  }
  return {sync,editing,reset(){
    result=false
    drag=null
    note.textContent=guidance
    status.textContent=storageError
  }}
}
