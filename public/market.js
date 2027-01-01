const get=id=>document.getElementById(id)
const art=get('art'),ctx=art.getContext('2d'),note=get('status')
const clamp=(n,max=1)=>Math.max(0,Math.min(max,n))
const photo=image=>({image,x:.5,y:.5,zoom:1})
const templates=document.querySelectorAll('[data-type]')
const card={x:.5,y:.84,cover:null}
let type='grid',frames=[],active=0,boxes=[],cardBox,drag,renderSource,leave
let coverRequest=0,searchRequest=0
const load=async url=>{
  const image=new Image()
  image.crossOrigin='anonymous'
  image.src=url
  await image.decode()
  return image
}
async function read(file){
  if(!file?.type.startsWith('image/'))throw Error('Choose an image.')
  const url=URL.createObjectURL(file)
  try{
    const image=await load(url)
    const size=Math.min(1,2560/Math.max(image.width,image.height))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(image.width*size))
    canvas.height=Math.max(1,Math.round(image.height*size))
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
    return canvas
  }finally{URL.revokeObjectURL(url)}
}
function geometry(){
  const gap=+get('gap').value,n=+get('count').value
  const width=1080
  const height=type==='strip'?n*810+(n+1)*gap+120:+get('format').value
  if(art.height!==height)art.height=height
  const cols=type==='grid'?2:1,rows=type==='strip'?n:cols
  const w=(width-(cols+1)*gap)/cols,h=type==='strip'?810:(height-(rows+1)*gap)/rows
  boxes=Array.from({length:cols*rows},(_,i)=>({
    x:gap+(i%cols)*(w+gap),y:gap+Math.floor(i/cols)*(h+gap),w,h
  }))
  get('dimensions').textContent=width+' × '+height+' PNG'
}
function fit(frame,box){
  const image=frame.image,scale=Math.max(box.w/image.width,box.h/image.height)*frame.zoom
  const w=image.width*scale,h=image.height*scale
  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x,box.y,box.w,box.h)
  ctx.clip()
  ctx.drawImage(image,box.x-(w-box.w)*frame.x,box.y-(h-box.h)*frame.y,w,h)
  ctx.restore()
  return {dx:w-box.w,dy:h-box.h}
}
function draw(){
  if(!frames.length)return
  geometry()
  ctx.fillStyle=get('paper').value
  ctx.fillRect(0,0,art.width,art.height)
  boxes.forEach((box,i)=>Object.assign(box,fit(frames[i],box)))
  cardBox=null
  if(!get('card').checked)return
  const w=art.width*get('cardSize').value/100,h=w*.245,p=h*.105
  const x=(art.width-w)*card.x,y=(art.height-h)*card.y
  cardBox={x,y,w,h}
  ctx.fillStyle='#151515ee'
  ctx.beginPath()
  ctx.roundRect(x,y,w,h,h*.17)
  ctx.fill()
  fit(photo(card.cover||frames[0].image),{x:x+p,y:y+p,w:h-p*2,h:h-p*2})
  ctx.fillStyle='white'
  ctx.font='600 '+h*.24+'px system-ui, sans-serif'
  ctx.textBaseline='middle'
  const max=w-h-p*2
  let title=get('title').value.trim()||'Untitled'
  if(ctx.measureText(title).width>max){
    const chars=Array.from(title)
    while(chars.length&&ctx.measureText(chars.join('')+'…').width>max)chars.pop()
    title=chars.join('')+'…'
  }
  ctx.fillText(title,x+h+p,y+h/2,max)
}
function select(index){
  active=index
  get('zoom').value=frames[index].zoom*100
  Array.from(get('slots').children).forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)))
}
function refresh(){
  draw()
  const slots=get('slots')
  slots.replaceChildren()
  boxes.forEach((box,i)=>{
    const button=document.createElement('button'),label=document.createElement('span')
    button.setAttribute('aria-label','Frame '+(i+1))
    const thumb=document.createElement('canvas')
    thumb.width=140;thumb.height=110
    const source=frames[i].image
    const scale=Math.max(140/source.width,110/source.height)
    thumb.getContext('2d').drawImage(source,(140-source.width*scale)/2,(110-source.height*scale)/2,source.width*scale,source.height*scale)
    const img=new Image()
    img.src=thumb.toDataURL()
    img.alt=''
    label.textContent=i+1
    button.append(img,label)
    button.onclick=()=>select(i)
    slots.append(button)
  })
  select(Math.min(active,boxes.length-1))
}
function showMusic(){
  get('music').hidden=!get('card').checked
  draw()
  if(!get('music').hidden)get('query').scrollIntoView({block:'nearest'})
}
function layout(next){
  type=next
  active=0
  for(const button of templates)button.setAttribute('aria-pressed',String(next===button.dataset.type))
  get('countRow').hidden=next!=='strip'
  get('formatRow').hidden=next==='strip'
  if(next==='solo'){
    get('card').checked=true
    get('format').value='1920'
  }else if(next==='grid')get('format').value='1350'
  refresh()
  showMusic()
}
for(const button of templates)button.onclick=()=>layout(button.dataset.type)
get('count').onchange=refresh
get('card').onchange=showMusic
for(const id of ['title','paper','gap','format','cardSize'])get(id).oninput=draw
get('zoom').oninput=e=>{frames[active].zoom=e.target.value/100;draw()}
get('add').onclick=()=>get('photos').click()
get('photos').onchange=async e=>{
  const files=Array.from(e.target.files)
  e.target.value=''
  if(!files.length)return
  const n=boxes.length,first=files.length>=n?0:active
  try{
    const images=await Promise.all(files.slice(0,n).map(read))
    images.forEach((image,i)=>frames[(first+i)%n]=photo(image))
    note.textContent=files.length>n?'Used the first '+n+' photos.':''
    refresh()
  }catch{note.textContent='Could not open the selection. Try JPEG or PNG photos.'}
}
get('edit').onclick=async()=>{
  const slot=active
  try{
    note.textContent='Rendering your edit…'
    frames[slot]=photo(await renderSource())
    refresh()
    note.textContent=''
  }catch{note.textContent='The edit is unavailable. Try importing a photo.'}
}
function position(e){
  const r=art.getBoundingClientRect()
  return {x:(e.clientX-r.x)*art.width/r.width,y:(e.clientY-r.y)*art.height/r.height}
}
art.onpointerdown=e=>{
  if(!frames.length)return
  const point=position(e)
  const inside=b=>b&&point.x>=b.x&&point.y>=b.y&&point.x<=b.x+b.w&&point.y<=b.y+b.h
  const sticker=inside(cardBox)
  const i=boxes.findIndex(inside)
  if(!sticker&&i<0)return
  if(!sticker)select(i)
  const target=sticker?card:frames[i]
  drag={pointer:e.pointerId,point,target,x:target.x,y:target.y,dx:sticker?art.width-cardBox.w:-boxes[i].dx,dy:sticker?art.height-cardBox.h:-boxes[i].dy}
  art.setPointerCapture(e.pointerId)
}
art.onpointermove=e=>{
  if(!drag||drag.pointer!==e.pointerId)return
  const p=position(e)
  if(Math.abs(drag.dx)>1)drag.target.x=clamp(drag.x+(p.x-drag.point.x)/drag.dx)
  if(Math.abs(drag.dy)>1)drag.target.y=clamp(drag.y+(p.y-drag.point.y)/drag.dy)
  draw()
}
art.onlostpointercapture=()=>{drag=null}
get('save').onclick=()=>{
  draw()
  art.toBlob(blob=>{
    if(!blob){note.textContent='Could not create the PNG.';return}
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download='LumaRoll-'+type+'.png'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
}
get('changeCover').onclick=()=>get('cover').click()
get('cover').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  const request=++coverRequest
  try{
    const image=await read(file)
    if(request!==coverRequest)return
    card.cover=image
    note.textContent=''
    draw()
  }catch{note.textContent='Try another cover image.'}
}
get('useFrame').onclick=()=>{
  coverRequest++
  card.cover=frames[active].image
  note.textContent=''
  draw()
}
const results=get('matches'),status=get('searchStatus')
async function catalog(q){
  const options={credentials:'omit',signal:AbortSignal.timeout(6500)}
  try{
    const params=new URLSearchParams({query:q.toLowerCase(),fmt:'json',limit:8})
    const response=await fetch('https://musicbrainz.org/ws/2/recording/?'+params,options)
    if(response.ok){
      const entries=(await response.json()).recordings
      if(entries.length)return entries
    }
  }catch{}
  // Read metadata and artwork only. Never request audio or preview URLs.
  const params=new URLSearchParams({term:q,entity:'song',limit:8})
  const response=await fetch('https://itunes.apple.com/search?'+params,{credentials:'omit',signal:AbortSignal.timeout(7000)})
  if(!response.ok)throw Error()
  return (await response.json()).results.map(entry=>({
    title:entry.trackName,'artist-credit':[{name:entry.artistName}],
    art:entry.artworkUrl100
  }))
}
let lastSearch=0
document.querySelector('form').onsubmit=async e=>{
  e.preventDefault()
  const q=get('query').value.trim()
  if(!q||Date.now()-lastSearch<1050)return
  lastSearch=Date.now()
  const request=++searchRequest
  status.textContent='Searching…'
  results.replaceChildren()
  try{
    const entries=await catalog(q)
    if(request!==searchRequest)return
    const seen=new Set()
    for(const song of entries){
      const artist=song['artist-credit']?.map(a=>a.name).join(', ')||''
      const key=song.title+artist
      if(seen.has(key))continue
      seen.add(key)
      const ids=[...new Set((song.releases||[]).map(r=>r['release-group']?.id).filter(id=>/^[a-f0-9-]{36}$/.test(id)))].slice(0,2)
      const item=document.createElement('button'),copy=document.createElement('span'),small=document.createElement('small')
      copy.textContent=song.title
      small.textContent=artist
      copy.append(small)
      item.append(copy)
      const cover=(async()=>{
        const urls=ids.map(id=>'https://coverartarchive.org/release-group/'+id+'/front-250')
        if(/^https:\/\/is\d+(-ssl)?\.mzstatic\.com\//.test(song.art))urls.push(song.art)
        for(const url of urls){
          try{
            const image=await load(url)
            image.alt=''
            item.prepend(image)
            return image
          }catch{}
        }
      })()
      item.onclick=async()=>{
        const version=++coverRequest
        get('title').value=song.title
        card.cover=null
        draw()
        note.textContent='Loading cover…'
        const image=await cover
        if(version!==coverRequest)return
        card.cover=image||null
        note.textContent=image?'':'No artwork available. Using the first photo.'
        draw()
      }
      results.append(item)
      if(seen.size===6)break
    }
    status.textContent=seen.size?'Choose a result to add its title and cover.':'No results. Try a different song or type a title below.'
  }catch{
    if(request===searchRequest)status.textContent='Search unavailable. Enter your own title and cover below.'
  }
}
get('back').onclick=()=>leave()
window.addEventListener('keydown',e=>{if(e.key==='Escape')leave()})
window.openDesigner=async(render,close)=>{
  renderSource=render
  leave=close
  if(frames.length){
    note.textContent=''
    get('tip').textContent='Choose a frame and press Use editor to bring in the latest edit. Drag the photo to reframe it.'
    return
  }
  document.querySelector('main').inert=true
  get('save').disabled=true
  note.textContent='Preparing photos…'
  try{
    const current=await render().catch(()=>load('./amalfi.png'))
    const rest=await Promise.all(['coffee','chelsea','astronaut'].map(n=>load('./'+n+'.png').catch(()=>current)))
    frames=[current,...rest].map(photo)
    layout('grid')
    note.textContent=''
    get('save').disabled=false
    document.querySelector('main').inert=false
  }catch{note.textContent='Unable to open the photos. Return to the editor and try again.'}
}
if(window===window.parent)window.openDesigner(()=>load('./amalfi.png'),()=>location.assign('../'))
