const get=id=>document.getElementById(id)
const tab=name=>document.querySelector('[data-panel="'+name+'"]')
const topics={
  library:['Looks','Choose a thumbnail to apply a color recipe. Intensity mixes it with your photo. Original removes the recipe. The heart saves a favorite and Picks suggests looks for this scene.'],
  adjustments:['Adjust','Choose a dial and move the slider. Tap the number to reset one dial. Quick fixes includes a white balance picker for neutral gray areas.',{
    Exposure:'Lightens or darkens the full image.',Subject:'Changes light around the center.',Sky:'Adjusts the upper part of the frame.',Foreground:'Adjusts the lower part.',Brightness:'Lifts or lowers the midtones.',Contrast:'Separates light and dark tones.',Highlights:'Controls bright detail.',Shadows:'Controls darker detail.',Whites:'Sets the brightest tones.',Blacks:'Sets the deepest tones.',Warmth:'Moves color between blue and amber.',Tint:'Balances green and magenta.',Saturation:'Changes the strength of all colors.',Vibrance:'Boosts muted colors more than strong ones.',Fade:'Softens deep blacks.',Clarity:'Adds contrast around larger details.',Sharpen:'Defines fine edges.',Vignette:'Darkens the edges of the frame.',Blur:'Softens fine detail.'
  }],
  smart:['Smart & Auto','Auto reads brightness and color to suggest corrections. Low light lifts dim shots. Mood changes the color treatment and Strength sets how much to apply.'],
  mixer:['HSL','Pick a color band or sample the photo. Hue shifts the color, saturation changes its strength and lightness changes its brightness. Keep only isolates one color. Season presets change several bands together.'],
  effects:['Effects','Choose a preset or layer individual film textures. Reset group clears the effect settings.',{
    Grain:'Adds fine random texture.',Dust:'Scatters light and dark specks.',Scratches:'Draws thin curved film marks.',Halation:'Spreads light into a soft glow.',Leak:'Adds warm light from the left.',Paper:'Adds warm fibers.',Blinds:'Casts diagonal bands of shadow.',Prism:'Offsets color channels.',Pixelate:'Groups pixels into blocks.',Scanlines:'Adds thin horizontal lines.'
  }],
  framed:['Crop','Choose a ratio, then zoom, rotate, mirror or move the frame. Auto crop looks for black bars. Profiles save framing settings for another photo.'],
  masks:['Pro masks','Brush paints a selection. Erase removes parts of it. Drag a radial mask for an oval or a linear mask for a gradient. Feather softens edges. Opacity controls the strength. Apply keeps the layers. Cancel discards this session.'],
  design:['Studio & frames','Choose a layout for one picture, then edit its caption, ink and type.'],
  motion:['Video','Open one clip. Choose start and end points, speed, sound and frame rate. Playback previews your changes. Recording formats depend on the browser.'],
  review:['Compare, undo & history','Tap Before on a phone or hold it on desktop to see the original. The arrows undo and redo. More actions includes split view, zoom, reference matching and edit history.'],
  projects:['Projects, batch & export','Projects save edits in this browser. Batch applies the same settings to multiple photos. Export lets you choose the format and size before saving a new file.'],
}
const steps=[
 ['Start with a photo','Use the current photo or press + to open one. Your original file stays untouched.','open'],
 ['Choose a look','Try a thumbnail such as Roma. Compare it with Riviera and keep the one you like.','looks','library'],
 ['Set the strength','Drag Intensity toward 60 for a lighter touch.','intensity','library'],
 ['Balance the light','Move Exposure a little to the right. Watch the brightest areas for lost detail.','exposure','adjustments'],
 ['Add texture','Try a little Grain. A value near 15 gives a subtle texture.','effect-grain','effects'],
 ['Compare','Tap Before to see the original, then tap again to return. On desktop, hold and release.','before'],
 ['Save a copy','Press Export, choose a format and save your edit. Finish closes this guide without downloading.','export']
]
export function wireViewer(){
  document.addEventListener('pointerdown',()=>document.documentElement.setAttribute('data-pointer',''),true)
  document.addEventListener('keydown',()=>document.documentElement.removeAttribute('data-pointer'),true)
  const drawer=get('drawer'), extras=get('extras'), start=get('startTour')
  function place(){
    const phone=document.documentElement.hasAttribute('data-phone')
    const viewer=document.documentElement.classList.contains('viewer')
    if(phone&&!viewer)drawer.append(extras,start)
    else{
      if(viewer)document.body.prepend(extras)
      else document.querySelector('header').append(extras)
      get('sampleRail').append(start)
    }
  }
  new MutationObserver(place).observe(document.documentElement,{attributes:true,attributeFilter:['data-phone','class']})
  place()
  const toggle=get('sampleToggle')
  function samples(show){
    toggle.setAttribute('aria-expanded',String(show))
    get('samples').hidden=get('sampleStatus').hidden=!show
  }
  try{samples(localStorage.getItem('lumarroll.hideSamples')!=='yes')}catch{}
  let morph
  toggle.onclick=()=>{
    const show=toggle.getAttribute('aria-expanded')!=='true'
    const grid=get('samples')
    morph?.cancel()
    grid.inert=false
    samples(show)
    try{localStorage.setItem('lumarroll.hideSamples',show?'no':'yes')}catch{}
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    grid.hidden=false
    grid.inert=!show
    const open={height:grid.scrollHeight+'px',opacity:1,clipPath:'inset(0 round 10px)'}
    const closed={height:'0px',opacity:0,clipPath:'inset(0 38% 0 38% round 22px)'}
    morph=grid.animate(show?[closed,open]:[open,closed],{duration:290,easing:'cubic-bezier(.2,.8,.2,1)'})
    morph.onfinish=()=>{grid.hidden=!show;grid.inert=false}
  }
  const help=get('featureHelp'), list=get('topics')
  get('help').onclick=()=>{
    drawer.close()
    const selected=document.querySelector('[data-panel][aria-pressed=true]')?.dataset.panel||'library'
    list.replaceChildren()
    for(const key of new Set([selected,...Object.keys(topics)])){
      const [title,text,fields]=topics[key]||topics.library
      const item=document.createElement('details')
      item.open=key===selected
      const summary=document.createElement('summary'),body=document.createElement('p')
      summary.textContent=title
      body.textContent=text
      item.append(summary,body)
      for(const [name,copy] of Object.entries(fields||{})){
        const p=document.createElement('p'),b=document.createElement('b')
        b.textContent=name+' '
        p.append(b,copy)
        item.append(p)
      }
      list.append(item)
    }
    help.showModal()
    help.scrollTop=0
  }
  get('closeHelp').onclick=()=>help.close()
  const coach=get('coach')
  let index=-1
  function guide(n){
    document.querySelector('.tourTarget')?.classList.remove('tourTarget')
    index=n
    coach.hidden=!steps[n]
    if(coach.hidden)return
    const [title,text,id,panel]=steps[n]
    if(panel)tab(panel).click()
    get('choose-'+id)?.click()
    const target=get(id)
    ;(target.matches('input[type=range]')?target.closest('.dial,.adjust')||target:target).classList.add('tourTarget')
    coach.querySelector('small').textContent='FIRST EDIT   '+(n+1)+' / '+steps.length
    coach.querySelector('strong').textContent=title
    coach.querySelector('p').textContent=text
    get('tourBack').disabled=n===0
    get('tourNext').textContent=n===steps.length-1?'Finish':'Next'
  }
  get('guideHelp').onclick=start.onclick=()=>{
    help.close()
    drawer.close()
    if(document.body.classList.contains('pro'))return
    guide(0)
  }
  get('tourNext').onclick=()=>guide(index+1)
  get('tourBack').onclick=()=>guide(index-1)
  get('endTour').onclick=()=>guide(-1)
  tab('masks').addEventListener('click',()=>guide(-1))
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!document.querySelector('dialog[open]'))guide(-1)
  })
  wireStrips()
}

// One overlay follows the hovered row, so it never affects the strip's width.
function wireStrips(){
  const arrows=document.createElement('div')
  arrows.className='pageArrows'
  arrows.hidden=true
  document.body.append(arrows)
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  let row=null
  const directions=[-1,1].map(direction=>{
    const button=document.createElement('button')
    button.type='button'
    button.setAttribute('aria-label',direction<0?'Previous page':'Next page')
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>'
    button.onclick=()=>{
      if(!row)return
      row.scrollBy({left:direction*Math.max(48,row.clientWidth-50),behavior:motion.matches?'instant':'smooth'})
    }
    arrows.append(button)
    return button
  })
  function update(){
    if(!row||!row.clientWidth||row.scrollWidth<=row.clientWidth+1){
      arrows.hidden=true
      return
    }
    const r=row.getBoundingClientRect()
    const zoom=Number(getComputedStyle(document.body).zoom)||1
    // Center on artwork, excluding the caption underneath it.
    const artwork=row.querySelector('button:not([hidden]) canvas,button:not([hidden]) span:has(svg)')
    const target=artwork?.getBoundingClientRect()
    const center=target?.height?target:r
    const top=(center.top+center.height/2)/zoom
    Object.assign(arrows.style,{left:r.left/zoom+'px',top:top+'px',width:r.width/zoom+'px'})
    directions[0].disabled=row.scrollLeft<1
    directions[1].disabled=row.scrollLeft+row.clientWidth>=row.scrollWidth-1
    arrows.hidden=false
  }
  function track(next){
    if(next===row)return
    row=next
    update()
  }
  document.addEventListener('pointerover',e=>{
    if(e.pointerType==='touch'||arrows.contains(e.target))return
    track(e.target.closest('.categories,.prints,.dialStrip,#ratios,#tools,#seasons,#channels,.modes'))
  })
  document.addEventListener('pointerout',e=>{if(!e.relatedTarget)track(null)})
  document.addEventListener('scroll',()=>{if(row)update()},true)
  document.addEventListener('animationend',e=>{if(row&&e.target.contains(row))update()})
  window.addEventListener('resize',()=>track(null))
  document.addEventListener('click',e=>{if(!arrows.contains(e.target))track(null)})
}
