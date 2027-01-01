const get=id=>document.getElementById(id)
const choices=[
  ['Normal','amalfi',1],
  ['Dark','amalfi',.45],
  ['Bright','amalfi',1.42],
  ['Portrait','astronaut',1],
  ['Warm','coffee',1],
  ['Detail','chelsea',1]
]
const buttons=new Map()
const sampleNames=new WeakMap()

export function selectSample(file){
  for(const [title,button] of buttons)button.setAttribute('aria-pressed',String(title===sampleNames.get(file)))
}

async function exposed(source,gain){
  const image=await createImageBitmap(source)
  const canvas=document.createElement('canvas')
  canvas.width=image.width
  canvas.height=image.height
  const ctx=canvas.getContext('2d')
  ctx.drawImage(image,0,0)
  image.close()
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
  const table=Uint8ClampedArray.from({length:256},(_,i)=>i*gain)
  for(let i=0;i<pixels.data.length;i+=4){
    for(let c=i;c<i+3;c++)pixels.data[c]=table[pixels.data[c]]
  }
  ctx.putImageData(pixels,0,0)
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Unavailable'))))
}

export function wireSamples(original,load){
  const rail=get('sampleRail'),status=get('sampleStatus')
  const files=new Map([['Normal',original]])
  sampleNames.set(original,'Normal')
  get('sampleOpen').onclick=()=>get('open').click()
  for(const [title,source,gain] of choices){
    const url=new URL('./'+source+'.png',import.meta.url)
    const button=document.createElement('button')
    button.type='button'
    const thumb=new Image()
    thumb.alt=''
    thumb.loading='lazy'
    thumb.src=url
    thumb.style.filter='brightness('+gain+')'
    button.append(thumb,title)
    buttons.set(title,button)
    get('samples').append(button)
    button.onclick=async()=>{
      if(rail.hasAttribute('inert')||get('open').disabled)return
      rail.inert=true
      status.textContent='Loading '+title+'…'
      try{
        if(!files.has(title)){
          if(gain!==1)files.set(title,await exposed(original,gain))
          else{
            const response=await fetch(url)
            if(!response.ok)throw new Error('Unavailable')
            files.set(title,await response.blob())
          }
        }
        const file=files.get(title)
        sampleNames.set(file,title)
        await load(file,title==='Normal'?'Amalfi.png':title+'.png')
        status.textContent='Each sample starts a new edit.'
      }catch{
        status.textContent='Couldn’t load that sample. Try again.'
      }finally{
        rail.inert=false
        button.focus({preventScroll:true})
      }
    }
  }
  selectSample(original)
}
