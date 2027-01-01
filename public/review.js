import {finishPrint} from './design.js'
import {centers,changeBand} from './color.js'
import {manual,meter,resolved} from './tone.js'

const clamp=(value,limit=100)=>Math.min(limit,Math.max(-limit,value))

// ReferenceGrade.swift, using the web meter and the available tone dials.
export function palette(data){
  const bands={},tone=meter(data)
  let weight=0,temp=0,chroma=0,count=0
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]<=240)continue
    const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255
    const hi=Math.max(r,g,b),lo=Math.min(r,g,b),c=hi-lo,l=(hi+lo)/2
    chroma+=c
    count++
    if(l<=.065||l>=.94)continue
    const w=1/(1+28*c*c)
    temp+=(r-b)*w
    weight+=w
    if(c<.045)continue
    const hue=60*(hi===r?(g-b)/c:hi===g?2+(b-r)/c:4+(r-g)/c)
    let key,offset=360
    for(const [name,center] of Object.entries(centers)){
      const d=(hue-center+540)%360-180
      if(Math.abs(d)<Math.abs(offset)){key=name;offset=d}
    }
    const band=bands[key]??={n:0,hue:0,color:0,light:0}
    band.n++
    band.hue+=offset
    band.color+=c
    band.light+=l
  }
  return {...tone,bands,temp:temp/Math.max(1,weight),chroma:chroma/Math.max(1,count),range:tone.high-tone.low}
}

export function matchGrade(edit,a,b,amount,light){
  if(!amount)return edit
  const base=resolved(edit)
  const shift=(delta,limit)=>Math.round(clamp(delta,limit)*amount/100)
  const adjust=(key,delta,limit)=>{
    const step=shift(delta,limit)
    if(step)edit=manual(edit,key,clamp(base[key]+step))
  }
  adjust('warmth',(b.temp-a.temp)*162,28)
  adjust('saturation',(b.chroma-a.chroma)*51,11)
  if(light){
    adjust('exposure',(b.mid-a.mid)*160,32)
    adjust('shadows',(a.range-b.range)*54,22)
    adjust('highlights',(b.high-a.high)*42,20)
    adjust('contrast',(b.range-a.range)*15,5)
  }
  for(const name of Object.keys(centers)){
    const x=a.bands[name],y=b.bands[name]
    if(!x||!y||Math.min(x.n,y.n)<65)continue
    const diff=field=>y[field]/y.n-x[field]/x.n
    const changes=[shift(diff('hue')*1.45,22),shift(diff('color')*65,20),light?shift(diff('light')*55,12):0]
    if(changes.some(Boolean))edit=changeBand(edit,name,changes.map((d,i)=>clamp(d+(edit.color?.bands[name]?.[i]??0))))
  }
  return edit
}

export function wireReview(menu,{source,render,current,apply,decode,sample}){
  const dialog=document.createElement('dialog')
  dialog.id='review'
  dialog.innerHTML=`<div class="line"><button id="dismissReview">Close</button><h2></h2><button id="applyMatch">Apply</button></div>
    <div class="reviewStage"><canvas></canvas></div>
    <label><span></span><input type="range" aria-label="Review amount"></label>
    <label><input type="checkbox" checked> Match light</label>
    <input type="file" accept="image/png,image/jpeg,image/webp"><p role="status"></p>`
  document.body.append(dialog)
  const find=s=>dialog.querySelector(s)
  const stage=find('.reviewStage'),canvas=find('canvas'),range=find('input'),light=find('[type=checkbox]'),file=find('[type=file]')
  const applyButton=find('#applyMatch'),status=find('p')
  let mode,reference,original,reading,edit,next,frame
  const ctx=canvas.getContext('2d')
  function draw(){
    const value=range.valueAsNumber
    find('span').textContent=(mode==='Inspect detail'?'Zoom':mode==='Split view'?'Divider':'Strength')+'  '+value+'%'
    next=reference?matchGrade(edit,reading,reference,value,light.checked):edit
    if(mode==='Inspect detail'){
      canvas.style.width=value+'%'
      return
    }
    ctx.putImageData(render(next),0,0)
    finishPrint(ctx,next)
    if(mode==='Split view'){
      const x=Math.round(canvas.width*value/100)
      if(x)ctx.putImageData(original,0,0,0,0,x,canvas.height)
      ctx.fillStyle='white'
      ctx.fillRect(x,0,Math.max(2,canvas.width/300),canvas.height)
    }
  }
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
  range.oninput=light.onchange=schedule
  file.onchange=async()=>{
    const input=file.files[0]
    if(!input)return
    applyButton.disabled=true
    status.textContent='Reading photo…'
    try{
      const image=await decode(input)
      try{
        if(!dialog.open||input!==file.files[0])return
        reference=palette(sample(image,128).data)
        applyButton.disabled=false
        status.textContent=''
        draw()
      }finally{image.close()}
    }catch(error){status.textContent=error.message}
  }
  find('#dismissReview').onclick=()=>dialog.close()
  applyButton.onclick=()=>{draw();apply(next);dialog.close()}
  dialog.onclose=()=>{
    cancelAnimationFrame(frame)
    original=reading=reference=next=edit=null
    file.value=''
    canvas.width=canvas.height=0
  }
  for(const title of ['Split view','Inspect detail','Match photo']){
    const button=document.createElement('button')
    button.textContent=title
    menu.append(button)
    button.onclick=()=>{
      mode=title
      edit=current()
      const match=mode==='Match photo',zoom=mode==='Inspect detail'
      find('h2').textContent=title
      status.textContent=''
      original=source(edit)
      canvas.width=original.width
      canvas.height=original.height
      canvas.style.width=''
      stage.classList.toggle('zoom',zoom)
      applyButton.hidden=light.parentNode.hidden=file.hidden=!match
      applyButton.disabled=true
      range.min=zoom?100:0
      range.max=zoom?500:100
      range.value=zoom?200:match?80:50
      if(match)reading=palette(sampleCanvas(original))
      if(zoom){ctx.putImageData(render(edit),0,0);finishPrint(ctx,edit)}
      dialog.showModal()
      draw()
      stage.scrollLeft=(stage.scrollWidth-stage.clientWidth)/2
      stage.scrollTop=(stage.scrollHeight-stage.clientHeight)/2
    }
  }
  function sampleCanvas(pixels){
    ctx.putImageData(pixels,0,0)
    return sample(canvas,128).data
  }
}
