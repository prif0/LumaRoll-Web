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
  design:['Studio & frames','Choose a layout for one picture, then edit its caption, ink and type. Use Marketplace for several different photos.'],
  motion:['Video','Open one clip. Choose start and end points, speed, sound and frame rate. Playback previews your changes. Recording formats depend on the browser.'],
  review:['Compare, undo & history','Tap Before on a phone or hold it on desktop to see the original. The arrows undo and redo. More actions includes split view, zoom, reference matching and edit history.'],
  projects:['Projects, batch & export','Projects save edits in this browser. Batch applies the same settings to multiple photos. Export saves a new file. Export options changes format and size.'],
  market:['Marketplace','Create a four-photo post, print strip or cover card. Choose a numbered frame to replace its image. Drag a photo to reframe it or drag the music card to move it. Export downloads a separate PNG.']
}
const steps=[
 ['Start with a photo','Use the current photo or press + to open one. Your original file stays untouched.','open'],
 ['Choose a look','Try a thumbnail such as Roma. Compare it with Riviera and keep the one you like.','looks','library'],
 ['Set the strength','Drag Intensity toward 60 for a lighter touch.','intensity','library'],
 ['Balance the light','Move Exposure a little to the right. Watch the brightest areas for lost detail.','exposure','adjustments'],
 ['Add texture','Try a little Grain. A value near 15 gives a subtle texture.','effect-grain','effects'],
 ['Compare','Tap Before to see the original, then tap again to return. On desktop, hold and release.','before'],
 ['Save a copy','Press Export to download your edit. Finish closes this guide without downloading.','export']
]
export function wireViewer(renderEdit){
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
  toggle.onclick=()=>{
    samples(get('samples').hidden)
    try{localStorage.setItem('lumarroll.hideSamples',get('samples').hidden?'yes':'no')}catch{}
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
    get(id).classList.add('tourTarget')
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
  const host=get('marketHost'),frame=host.querySelector('iframe')
  get('marketOpen').onclick=()=>{
    guide(-1)
    drawer.close()
    host.showModal()
    const open=()=>frame.contentWindow.openDesigner(renderEdit,()=>host.close())
    if(frame.contentWindow.openDesigner)open()
    else{
      frame.onload=open
      frame.src=new URL('./market.html',import.meta.url)
    }
  }
}
