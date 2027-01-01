import {filmRandom,artwork} from './film.js'

export const layouts=['Clean','Mat','Instant','35 mm','8 mm','Cinema','Finder','Postcard','Cover','Diptych','Triptych','Contact','Stack','Porthole','Arch','Torn','Tape','Subtitles','VHS','Datestamp','Gallery']
const inks={cream:'#fff4d8',charcoal:'#19181a',poppy:'#e03821',butter:'#ffda73',olive:'#4d5534',blush:'#f8c0bb',blue:'#253e87',lilac:'#d1bdef',white:'#ffffff',mint:'#b3d7c9'}
const faces={Serif:'Georgia,serif',Italic:'Georgia,serif',Modern:'system-ui',Mono:'monospace',Poster:'system-ui',Script:'"Snell Roundhand","Segoe Script",cursive'}
const slots={
  Mat:[[.045,.045,.91,.91]],Instant:[[.052,.043,.896,.79]],
  '35 mm':[[.04,.08,.92,.84]],'8 mm':[[.09,.02,.89,.96]],
  Postcard:[[.05,.045,.9,.84]],Gallery:[[.12,.09,.76,.72]],
  Diptych:[[.034,.034,.932,.455],[.034,.511,.932,.455]],
  Triptych:Array.from({length:3},(_,i)=>[.045,.035+.315*i,.91,.30]),
  Contact:Array.from({length:4},(_,i)=>[.033+.48*(i%2),.035+.48*Math.floor(i/2),.453,.45]),
  Stack:[[.105,.076,.63,.44,.11],[.26,.475,.63,.44,-.09]],Tape:[[.07,.07,.86,.86]]
}
export function template(layout='Clean',text=''){
  const d={layout,mat:'cream',text,face:'Serif',ink:'white',size:6,x:.5,y:.82,shadow:true}
  if(['35 mm','8 mm','Cinema','Contact'].includes(layout))d.mat='charcoal'
  if(['Instant','Gallery'].includes(layout))Object.assign(d,{y:.91,face:'Italic',ink:'charcoal',shadow:false})
  if(layout==='Cover')Object.assign(d,{y:.12,size:13,text:text||'JOURNAL'})
  if(layout==='Subtitles')Object.assign(d,{face:'Poster',size:4.6,ink:'butter',text:text||'Somewhere in time'})
  d.mat=({Datestamp:'butter',Stack:'olive',Arch:'poppy',Porthole:'blue'})[layout]||d.mat
  return d
}

export function validDesign(d){
  return !!d&&layouts.includes(d.layout)&&Object.hasOwn(inks,d.mat)&&Object.hasOwn(inks,d.ink)&&Object.hasOwn(faces,d.face)&&
    typeof d.text==='string'&&d.text.length<=500&&typeof d.shadow==='boolean'&&
    [d.x,d.y,d.size].every(Number.isFinite)&&d.size>=1&&d.size<=30&&Math.min(d.x,d.y)>=0&&Math.max(d.x,d.y)<=1
}

function prints(ctx,d,w,h){
  const frames=slots[d.layout]
  if(!frames)return
  const photo=document.createElement('canvas')
  photo.width=w;photo.height=h
  photo.getContext('2d').drawImage(ctx.canvas,0,0)
  ctx.fillStyle=inks[d.mat]
  ctx.fillRect(0,0,w,h)
  frames.forEach(([x,y,width,height,angle],i)=>{
    const a=width*w,b=height*h,scale=Math.max(a/w,b/h)/(1-.186*i)
    ctx.save()
    ctx.translate(x*w+a/2,y*h+b/2)
    if(angle){
      ctx.rotate(-angle)
      ctx.fillStyle='white'
      ctx.fillRect(-a/2-.018*w,-b/2-.021*h,a+.036*w,b+.042*h)
    }
    ctx.beginPath();ctx.rect(-a/2,-b/2,a,b);ctx.clip()
    ctx.drawImage(photo,-w*scale/2,-h*scale/2,w*scale,h*scale)
    ctx.restore()
  })
  photo.width=photo.height=0
}

export function finishPrint(ctx,edit){
  const d=edit.design
  const {width:w,height:h}=ctx.canvas
  if(d)prints(ctx,d,w,h)
  artwork(ctx,edit.effects)
  if(!d)return
  const u=Math.min(w,h)/1000,mat=inks[d.mat],type=['olive','charcoal','blue','poppy'].includes(d.mat)?'#fff':'#000'
  const now=new Date(),two=n=>String(n).padStart(2,'0')
  const stamp=two(now.getDate())+'  '+two(now.getMonth()+1)+"  '"+two(now.getFullYear()%100)
  ctx.save()
  function label(text,x,y,size,color,face='Mono',shadow=false){
    if(!text)return
    ctx.save()
    ctx.fillStyle=color
    ctx.font=(face==='Italic'?'italic ':face==='Poster'?'900 ':'')+size+'px '+faces[face]
    ctx.textBaseline='middle';ctx.textAlign='center'
    if(shadow){
      ctx.shadowColor=['#000',inks.charcoal,inks.blue,inks.olive].includes(color)?'#fffd':'#000d'
      ctx.shadowBlur=5*u;ctx.shadowOffsetY=2*u
    }
    const lines=[]
    for(const paragraph of text.split('\n')){
      let line=''
      for(const word of paragraph.split(' ')){
        if(line&&ctx.measureText(line+' '+word).width>.92*w){lines.push(line);line=''}
        line+=line?' '+word:word
      }
      lines.push(line)
    }
    const block=Math.min(h,size*1.14*lines.length)
    const cy=Math.min(h-block/2,Math.max(block/2,y*h))
    lines.forEach((line,i)=>{
      const half=Math.min(.46*w,ctx.measureText(line).width/2)
      ctx.fillText(line,Math.min(w-half,Math.max(half,x*w)),cy+(i-(lines.length-1)/2)*size*1.14,.92*w)
    })
    ctx.restore()
  }
  ctx.strokeStyle=ctx.fillStyle=mat
  switch(d.layout){
    case '35 mm':
    case '8 mm':{
      const negative=d.layout==='35 mm'
      ctx.fillStyle=type;ctx.globalAlpha=negative?.88:1
      for(let i=0;i<(negative?12:6);i++){
        ctx.beginPath()
        if(negative)for(const y of [.019,.945])ctx.roundRect((i+.25)*w/12,y*h,w/24,.036*h,4*u)
        else ctx.roundRect(.013*w,(i+.28)*h/6,.056*w,.07*h,9*u)
        ctx.fill()
      }
      ctx.globalAlpha=1
      break
    }
    case 'Cinema':ctx.fillRect(0,0,w,h*.105);ctx.fillRect(0,h*.895,w,h*.105);break
    case 'Finder':
      ctx.lineWidth=4*u;ctx.beginPath()
      for(const x of [.07,.93])for(const y of [.07,.93]){
        ctx.moveTo(x*w,(y+(y<.5?.06:-.06))*h);ctx.lineTo(x*w,y*h);ctx.lineTo((x+(x<.5?.07:-.07))*w,y*h)
      }
      ctx.moveTo(w/2-22*u,h/2);ctx.lineTo(w/2+22*u,h/2)
      ctx.moveTo(w/2,h/2-22*u);ctx.lineTo(w/2,h/2+22*u);ctx.stroke()
      break
    case 'Postcard':
      label(stamp,.78,.943,27*u,type);ctx.fillStyle=type;ctx.fillRect(.05*w,.944*h,.44*w,1.3*u);break
    case 'Cover':
      ctx.fillRect(.07*w,.2*h,.86*w,2.5*u);label('VOL. 01',.16,.23,24*u,mat);label(stamp,.82,.23,24*u,mat);break
    case 'Arch':
    case 'Porthole':
      ctx.beginPath();ctx.rect(0,0,w,h)
      if(d.layout==='Arch'){
        const r=Math.min(.84*w,.876*h)/2
        ctx.roundRect(.08*w,.062*h,.84*w,.876*h,[r,r,0,0])
      }else{ctx.moveTo(w/2+430*u,h/2);ctx.arc(w/2,h/2,430*u,0,Math.PI*2)}
      ctx.fill('evenodd');break
    case 'Torn':{
      const next=filmRandom()
      for(const edge of [0,h]){
        ctx.beginPath();ctx.moveTo(0,edge)
        for(let i=0;i<=190;i++){
          const offset=(.03+.017*next()+.012*Math.sin(i*.13))*h
          ctx.lineTo(i*w/190,edge?h-offset:offset)
        }
        ctx.lineTo(w,edge);ctx.fill()
      }
      break
    }
    case 'Tape':
      for(const n of [.071,.929]){
        ctx.save();ctx.translate(n*w,n*h);ctx.rotate(-Math.PI/4)
        ctx.fillStyle='rgba(224,204,163,.78)';ctx.fillRect(-.15*w,-.025*h,.30*w,.05*h);ctx.restore()
      }
      break
    case 'VHS':label('PLAY  ▶',.18,.10,47*u,mat,'Mono',true);label(stamp,.76,.91,43*u,mat,'Mono',true);break
    case 'Datestamp':label(stamp,.75,.91,51*u,mat,'Mono',true);break
  }
  label(d.text,d.x,d.y,Math.min(w,h)*d.size/100,inks[d.ink],d.face,d.shadow)
  ctx.restore()
}

export function wireDesign({change,commit}){
  const root=document.getElementById('design')
  const fields={}
  const reset=document.createElement('button')
  reset.textContent='Reset design'
  reset.onclick=()=>change(undefined,false)
  root.append(reset)
  let current=template()
  for(const [key,name,options] of [
    ['layout','Template',layouts],['text','Caption'],['face','Lettering',Object.keys(faces)],
    ['ink','Ink',Object.keys(inks)],['mat','Mat',Object.keys(inks)],
    ['size','Size'],['x','Horizontal'],['y','Vertical'],['shadow','Shadow']
  ]){
    const label=document.createElement('label')
    const input=document.createElement(options?'select':'input')
    input.id='design-'+key
    if(options)for(const value of options)input.add(new Option(value,value))
    else if(key==='text'){input.maxLength=500;input.placeholder='Add text'}
    else if(key==='shadow')input.type='checkbox'
    else{
      input.type='range'
      input.min=key==='size'?1:0
      input.max=key==='size'?30:1
      input.step=key==='size'?.1:.01
    }
    fields[key]=input
    label.append(name,input);root.append(label)
    input.oninput=()=>{
      const value=input.type==='range'?input.valueAsNumber:input.type==='checkbox'?input.checked:input.value
      const next=key==='layout'?template(value,current.text===template(current.layout).text?'':current.text):{...current,[key]:value}
      change(next,input.type==='range'||input.type==='text')
    }
    input.onchange=input.onblur=commit
  }
  return edit=>{
    current=edit.design||template()
    for(const [key,input] of Object.entries(fields)){
      if(key==='shadow')input.checked=current.shadow
      else if(input.value!==String(current[key]))input.value=current[key]
    }
  }
}
