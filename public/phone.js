import {wireReview} from './review.js'
import {dialIcon,fixes,whiteBalance} from './dials.js'
import {locate} from './color.js'
const get = id => document.getElementById(id)
const one = selector => document.querySelector(selector)
const viewport=matchMedia(get('phoneStyles').media)
let simulate=!new URLSearchParams(location.search).has('desktop')
const phone={get matches(){return viewport.matches||simulate}}

const paths = {
  motion:'M3 4h18v16H3ZM3 9h18M3 15h18M8 4v16M16 4v16',
  menu:'M3 7h18M3 12h18M3 17h18',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  compare:'M2 5h20v14H2zM12 5v14',
  more:'M4 12h.1M12 12h.1M20 12h.1',
  save:'M6 3h12v18l-6-5-6 5z',
  auto:'m3 4 17 17 2-2L5 2zM7 9l3-3M16 2v5m-2.5-2.5h5M4 14v5m-2.5-2.5h5',
  library:'M18 8a6 6 0 1 1-12 0 6 6 0 1 1 12 0M14 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0M22 15a6 6 0 1 1-12 0 6 6 0 1 1 12 0',
  adjustments:'M2 5h4m4 0h12M2 12h12m4 0h4M2 19h6m4 0h10M10 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  mixer:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M12 2v20a10 10 0 0 1 0-20',
  effects:'M13 6Q13 14 6 14Q13 14 13 22Q13 14 20 14Q13 14 13 6M5 2v7M2 5.5h6M18 2v4m-2-2h4',
  framed:'M5 2v17h17M2 5h17v17',
  masks:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'
}
function icon(name) {
  return '<svg class="mobile" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>'
}
function action(parent,id,label,symbol,handler) {
  const button=document.createElement('button')
  button.id=id
  button.className='mobile'
  button.setAttribute('aria-label',label)
  button.innerHTML=symbol ? icon(symbol) : label
  button.onclick=handler
  parent.append(button)
  return button
}
function sheet(title) {
  const dialog=document.createElement('dialog')
  dialog.className='phoneSheet'
  dialog.setAttribute('aria-label',title)
  dialog.innerHTML='<div class="line"><h2>'+title+'</h2><button>Done</button></div>'
  dialog.querySelector('button').onclick=()=>dialog.close()
  dialog.onclick=e=>{if(e.target===dialog && e.clientY<dialog.getBoundingClientRect().top)dialog.close()}
  document.body.append(dialog)
  return dialog
}

function dialStrip(parent) {
  const strip=document.createElement('div')
  strip.className='mobile dialStrip'
  const rows=[...parent.querySelectorAll(':scope > .dial')]
  rows[0].before(strip)
  rows.forEach((row,index)=>{
    const input=row.querySelector('input'), title=row.querySelector('label').textContent
    const button=action(strip,'choose-'+input.id,title,null,()=>{
      for(const item of strip.children)item.setAttribute('aria-pressed',String(item===button))
      for(const item of rows)item.classList.toggle('selected',item===row)
      button.scrollIntoView({block:'nearest',inline:'center'})
    })
    const value=document.createElement('span')
    const illustrated=['adjustments','effectDials'].includes(parent.id)
    if(illustrated){
      value.innerHTML=dialIcon(input)
      button.prepend(value)
    }else button.append(value)
    const sync=()=>{
      if(illustrated){
        button.classList.toggle('changed',input.valueAsNumber!==0)
        button.title=title+' '+input.value
      }else value.textContent=input.value
      input.style.setProperty('--progress',100*(input.valueAsNumber-input.min)/(input.max-input.min)+'%')
    }
    new MutationObserver(sync).observe(row.lastElementChild,{childList:true,subtree:true,characterData:true})
    input.addEventListener('input',sync)
    sync()
    button.setAttribute('aria-pressed',String(!index))
    row.classList.toggle('selected',!index)
  })
  parent.classList.add('singleDial')
}

export function setupPhone({startMasks,finishMasks,resetGroup,review,quickFix,reading,filterLooks}) {
  const header=one('header'), footer=one('footer'), browse=one('.browse')
  const workspace=sheet('Workspace'), more=sheet('Photo'), saved=sheet('My looks')
  const tab=name=>one('[data-panel="'+name+'"]')
  wireReview(more,review)
  workspace.id='drawer'
  workspace.querySelector('h2').textContent='LumaRoll'
  action(workspace,'editProfiles','Edit profiles',null,()=>saved.showModal())
  const themes=document.createElement('section')
  themes.innerHTML='<p>Appearance</p>'
  workspace.append(themes)
  function setAppearance(name){
    document.documentElement.dataset.appearance=name
    for(const b of themes.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.id===name))
  }
  for(const [id,title] of [['classic','Original dark'],['black','Deep black'],['charcoal','Light charcoal']]){
    action(themes,id,title,null,()=>{
      setAppearance(id)
      try{localStorage.setItem('lumaroll.appearance',id)}catch{}
    })
  }
  try{setAppearance(localStorage.getItem('lumaroll.appearance')||'classic')}catch{setAppearance('classic')}
  for(const name of ['adjustments','effectDials','colorDials','masks'])dialStrip(get(name))
  const adjustHead=document.createElement('div')
  adjustHead.className='mobile dialHead'
  get('adjustments').prepend(adjustHead)
  const quick=sheet('Quick fixes')
  const preview=get('preview'), hint=document.createElement('span')
  hint.id='balanceHint'
  hint.setAttribute('role','status')
  hint.hidden=true
  get('stage').append(hint)
  const balance=on=>{
    hint.hidden=!on
    hint.textContent=on?'Tap a gray or white area':''
    fix.textContent=on?'Cancel balance':'Quick fixes'
    fix.setAttribute('aria-label',fix.textContent)
  }
  action(quick,'pickBalance','Pick white balance',null,()=>{
    quick.close()
    get('choose-warmth').click()
    balance(true)
  })
  preview.addEventListener('click',e=>{
    if(hint.hidden)return
    const {width,height}=preview
    const point=locate(preview.getBoundingClientRect(),width,height,e.clientX,e.clientY)
    if(!point)return
    const [x,y]=point,left=Math.max(0,x-3),top=Math.max(0,y-3)
    const {data}=preview.getContext('2d').getImageData(left,top,Math.min(width,x+4)-left,Math.min(height,y+4)-top)
    const rgba=[0,0,0,0]
    for(let i=0;i<data.length;i++)rgba[i%4]+=data[i]
    const [r,g,b,a]=rgba.map(n=>Math.round(n*4/data.length))
    const delta=a>128&&whiteBalance(r/255,g/255,b/255)
    if(!delta){hint.textContent='Try a neutral midtone';return}
    balance(false)
    const values={}
    for(const [key,amount] of Object.entries(delta)){
      values[key]=Math.max(-100,Math.min(100,get(key).valueAsNumber+amount))
    }
    quickFix(values)
  })
  for(const id of ['tools','open','undo','redo','reset','viewSwitch','export']){
    get(id).addEventListener('click',()=>balance(false))
  }
  window.addEventListener('keydown',e=>{if(e.key==='Escape')balance(false)})
  for(const name of Object.keys(fixes(reading()))){
    const b=document.createElement('button')
    b.textContent=name
    b.onclick=()=>{
      const changes=fixes(reading())[name]
      quick.close()
      quickFix(changes)
      get('choose-'+(name==='Gentle portrait'?'sharpen':Object.keys(changes)[0])).click()
    }
    quick.append(b)
  }
  const fix=action(adjustHead,'fix','Quick fixes',null,()=>hint.hidden?quick.showModal():balance(false))
  action(adjustHead,'resetTone','Reset group',null,()=>resetGroup('tone'))
  const clearEffects=action(get('effects'),'resetEffects','Reset group',null,()=>resetGroup('effects'))
  get('effectPreset').after(clearEffects)
  const reveal=action(footer,'reveal','Show mask','mixer',()=>{
    const visible=get('maskCanvas').classList.toggle('concealed')===false
    reveal.setAttribute('aria-pressed',String(visible))
  })
  reveal.setAttribute('aria-pressed','true')
  action(footer,'maskOptions','Layer controls','more',()=>{
    const panel=get('masks')
    panel.scrollTop=panel.scrollTop ? 0 : one('#masks .cropRow').offsetTop-panel.offsetTop
  })
  const help=document.createElement('div')
  help.className='mobile maskHelp'
  one('#masks .modes').after(help)
  const tips={brush:'Paint over the area to adjust.',erase:'Erase parts of the last mask.',radial:'Drag from the center to the edge.',linear:'Drag from full effect to zero.'}
  help.textContent=tips.brush
  for(const button of document.querySelectorAll('[data-mask-kind]')){
    button.addEventListener('click',()=>{
      help.textContent=tips[button.dataset.maskKind]
      if(get('maskCanvas').classList.contains('concealed'))reveal.click()
    })
  }
  action(header,'workspace','Workspace','menu',()=>{
    balance(false)
    workspace.append(themes)
    workspace.showModal()
  })
  action(header,'projects','Project library','grid',()=>get('projectButton').click())
  action(footer,'more','More actions','more',()=>more.showModal())
  tab('design').addEventListener('click',()=>{if(phone.matches)get('tools').dispatchEvent(new Event('click'))})
  tab('smart').addEventListener('click',()=>{
    if(phone.matches)get('tools').dispatchEvent(new Event('click'))
  })
  get('before').insertAdjacentHTML('beforeend',icon('compare'))
  get('before').setAttribute('aria-label','Before')
  get('open').setAttribute('aria-label','Open photo')
  get('export').setAttribute('aria-label','Save PNG')
  for(const name of ['library','adjustments','mixer','effects','framed','masks','motion']){
    tab(name).insertAdjacentHTML('afterbegin',icon(name))

  }
  tab('masks').setAttribute('aria-label','Masks')
  tab('masks').insertAdjacentHTML('beforeend','<span class="mobile">Pro</span>')
  const auto=action(browse,'quickAuto','Auto','auto',()=>{
    tab('smart').click()
    if(get('auto').getAttribute('aria-pressed')!=='true')get('auto').click()
  })
  auto.append('Auto')
  const strip=document.createElement('div')
  strip.className='mobile categories'
  browse.append(strip)
  const family=get('family')
  const sync=()=>{for(const b of strip.children)b.setAttribute('aria-pressed',String(b.textContent===family.value))}
  for(const name of ['All','Picks','Italia','Favorites','Film','Sun','Soft','Night','Coast','Mono','Saved']){
    const b=document.createElement('button')
    b.textContent=name
    b.onclick=()=>{
      if(name==='Saved')return saved.showModal()
      family.value=name
      family.dispatchEvent(new Event('change'))
      b.scrollIntoView({inline:'nearest',block:'nearest'})
    }
    strip.append(b)
  }
  family.addEventListener('change',sync)
  sync()
  action(browse,'bookmark','Save look','save',()=>saved.showModal())
  const prints=document.createElement('div')
  prints.className='prints'
  get('looks').before(prints)
  prints.append(get('looks'),get('empty'))
  const moves=[]
  function relocate(node,parent,first=false){
    const marker=document.createComment('desktop')
    node.before(marker)
    moves.push(enable=>{
      if(!enable)marker.after(node)
      else if(first)parent.prepend(node)
      else parent.append(node)
    })
  }
  relocate(get('original'),prints,true)
  relocate(get('favorite'),one('.adjust'))
  relocate(one('.edit-presets'),saved)
  for(const node of [tab('smart'),tab('design'),get('openBatch'),get('exportOptions'),get('themeButton')])relocate(node,workspace)
  for(const node of [get('historyButton'),one('.edit-transfer'),get('reset')])relocate(node,more)
  for(const d of [workspace,more])d.addEventListener('click',e=>{
    if(e.target.closest('button'))d.close()
  },true)
  const pro=document.createElement('div')
  pro.className='mobile proHeader'
  header.append(pro)
  let previous
  function closeMasks(apply){
    finishMasks(apply)
    document.body.classList.remove('pro')
    get('samples').inert=get('sampleOpen').disabled=false
    previous.click()
  }
  action(pro,'cancelPro','Cancel',null,()=>closeMasks(false))
  pro.append('Pro masks')
  action(pro,'applyPro','Apply',null,()=>closeMasks(true))
  tab('masks').addEventListener('click',()=>{
    if(!phone.matches)return
    previous=one('[data-panel][aria-pressed=true]')
    startMasks()
    document.body.classList.add('pro')
    get('samples').inert=get('sampleOpen').disabled=true
  },true)
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && document.body.classList.contains('pro')&&!one('dialog[open]'))closeMasks(false)
  })
  function layout(){
    balance(false)
    if(document.body.classList.contains('pro'))closeMasks(true)
    for(const d of [workspace,more,saved])d.close()
    for(const move of moves)move(phone.matches)
    if(phone.matches)one('#masks .dial:last-of-type')?.after(one('#masks .cropRow'))
    else one('#masks .modes').after(one('#masks .cropRow'))
    get('maskCanvas').classList.remove('concealed')
    reveal.setAttribute('aria-pressed','true')
    one('.edit-presets').open=phone.matches
  }
  const toggle=get('viewSwitch')
  function fitViewer(){
    if(!document.documentElement.classList.contains('viewer'))return
    // Leave the outline and both rounded edges inside the viewport.
    const scale=Math.min((innerHeight-20)/852,(innerWidth-190)/393)
    const space=innerWidth-393*scale
    const style=document.documentElement.style
    style.setProperty('--phone-scale',scale)
    style.setProperty('--rail-space',Math.max(176,Math.min(206,space/2-12))+'px')
    style.setProperty('--phone-shift',Math.max(0,184-space/2)/scale+'px')
    style.setProperty('--phone-top',Math.max(0,(innerHeight/scale-852)/2)+'px')
  }
  window.addEventListener('resize',fitViewer)
  function switchView(){
    const viewing=simulate&&!viewport.matches
    toggle.setAttribute('aria-checked',String(viewing))
    toggle.hidden=viewport.matches
    document.documentElement.classList.toggle('viewer',viewing)
    fitViewer()
    get('phoneStyles').media=phone.matches?'all':'not all'
    if(viewing)get('sampleRail').prepend(toggle)
    else header.querySelector('h1').after(toggle)
    layout()
    document.documentElement.toggleAttribute('data-phone',phone.matches)
    filterLooks()
    if(phone.matches && !get('masks').hidden)tab('library').click()
    requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')))
  }
  toggle.onclick=()=>{simulate=!simulate;switchView()}
  viewport.addEventListener('change',switchView)
  switchView()
}


