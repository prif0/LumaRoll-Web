// Same unsigned wraparound and upper 32 bits as Seed.next() in Artwork.swift.
export function filmRandom(seed=0) {
  let state=BigInt(seed||6937)
  return ()=>{
    state=BigInt.asUintN(64,state*6364136223846793005n+1442695040888963407n)
    return Number(state>>32n)/4294967295
  }
}

export function texture(ctx,w,h,e){
  const next=filmRandom(e.seed),u=Math.min(w,h)/1000
  ctx.save()
  if(e.dust>0){
    for(let i=0;i<1100;i++){
      const r=(.4+next()**6*3.5)*u
      ctx.globalAlpha=(.15+next()*.8)*e.dust/100
      ctx.fillStyle=i%5?'white':'black'
      ctx.beginPath()
      ctx.ellipse(next()*w+.65*r,next()*h+.5*r,.65*r,.5*r,0,0,2*Math.PI)
      ctx.fill()
    }
  }
  if(e.scratches>0){
    ctx.strokeStyle='white'
    for(let i=0;i<48;i++){
      const x=next()*w,y=next()*h
      ctx.globalAlpha=(.2+.45*next())*e.scratches/100
      ctx.lineWidth=(.35+next()*1.6)*u
      // Swift takes the destination before the control point.
      const endX=x+next()*8*u,endY=y+h*next()*.32
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.quadraticCurveTo(x-next()*9*u,y+42*u,endX,endY)
      ctx.stroke()
    }
  }
  if(e.paper>0){
    ctx.globalAlpha=e.paper*.002
    ctx.fillStyle='#fad6a6'
    ctx.fillRect(0,0,w,h)
    ctx.globalAlpha=e.paper/430
    for(let i=0;i<8500;i++){
      const x=next()*w,y=next()*h
      ctx.strokeStyle=next()>.35?'white':'#996633'
      ctx.lineWidth=(next()+.4)*u
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.lineTo(x+12*u*(next()-.5),y+8*u*next())
      ctx.stroke()
    }
  }
  if(e.blinds>0){
    ctx.save()
    ctx.translate(w/2,h/2)
    ctx.rotate(-.46)
    ctx.fillStyle='black'
    ctx.globalAlpha=e.blinds/195
    for(let i=-12;i<=12;i++)ctx.fillRect(-w-h,i*Math.max(w,h)/8,2*(w+h),Math.max(w,h)/16)
    ctx.restore()
  }
  if(e.leak>0){
    const x=-.04*w,y=.73*h
    const leak=ctx.createRadialGradient(x,y,0,x,y,w*.69)
    leak.addColorStop(0,'rgba(255,232,143,.96)')
    leak.addColorStop(.36,'rgba(255,77,15,.68)')
    leak.addColorStop(1,'rgba(255,0,36,0)')
    ctx.fillStyle=leak
    ctx.globalAlpha=e.leak/100
    ctx.fillRect(0,0,w,h)
  }
  if(e.scanlines>0){
    ctx.fillStyle='black'
    ctx.globalAlpha=e.scanlines/225
    for(let i=0;i<240;i++)ctx.fillRect(0,i*h/240,w,h/580)
  }
  ctx.restore()
}

let overlay,key
export function artwork(ctx,e={}){
  const {width,height}=ctx.canvas
  const names=['dust','scratches','paper','blinds','leak','scanlines']
  if(!names.some(k=>e[k]>0))return
  const scale=Math.min(1,3072/Math.max(width,height))
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale))
  const signature=[w,h,e.seed||0,...names.map(k=>e[k]||0)].join('/')
  if(key!==signature){
    overlay??=document.createElement('canvas')
    overlay.width=w
    overlay.height=h
    texture(overlay.getContext('2d'),w,h,e)
    key=signature
  }
  ctx.drawImage(overlay,0,0,width,height)
}

const linear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4)
const encode=Uint8ClampedArray.from({length:65536},(_,i)=>{
  const v=i/65535
  return 255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)
})
const byte=x=>encode[Math.max(0,Math.min(65535,Math.round(x*65535)))]

// Three separable rolling box filters approximate the clamped Gaussian in
// Core Image. Use the same finite support to overlap adjacent export strips.
function box(src,dst,n,lines,stride,step,r){
  const span=2*r+1
  for(let line=0;line<lines;line++){
    const first=line*step,last=first+(n-1)*stride
    let sum=(r+1)*src[first]
    for(let k=1;k<=r;k++)sum+=src[Math.min(last,first+k*stride)]
    for(let i=first;i<=last;i+=stride){
      dst[i]=sum/span
      sum+=src[Math.min(last,i+(r+1)*stride)]-src[Math.max(first,i-r*stride)]
    }
  }
}
const radius=(side,amount)=>amount>0?Math.max(1,Math.round(side*amount/1000)):0
export function support(w,h,e={}){
  const side=Math.min(w,h)
  return 3+(e.sharpen?3:0)+3*(radius(side,e.halation?15:0)+radius(side,(e.blur||0)*.25)+radius(side,e.clarity>0?5.5:0))+Math.ceil(side*.048*(e.pixelate||0)/100)
}
function filter(data,w,h,r,strength,mode){
  if(!r||!strength)return
  const a=new Float32Array(w*h),b=new Float32Array(w*h)
  for(let c=0;c<3;c++){
    for(let i=0,p=c;i<a.length;i++,p+=4)a[i]=linear[data[p]]*(data[p+3-c]/255)
    for(let pass=0;pass<3;pass++){
      box(a,b,w,h,1,w,r)
      box(b,a,h,w,w,1,r)
    }
    for(let i=0,p=c;i<a.length;i++,p+=4){
      const v=linear[data[p]]
      data[p]=byte(mode==='bloom'?v+(1-v)*a[i]*strength:mode==='detail'?v+strength*(v-a[i]):a[i])
    }
  }
}
let tileSeed,tile
function noise(seed){
  if(tile&&seed===tileSeed)return tile
  const next=filmRandom(seed)
  tile=Float32Array.from({length:512*512},()=>linear[Math.floor(next()*255)])
  tileSeed=seed
  return tile
}
export function develop(out,w,h,e,seed,yOffset,fullHeight){
  const side=Math.min(w,fullHeight),scale=side/1000
  if(e.clarity>0&&side>=90)filter(out,w,h,radius(side,5.5),e.clarity*.017,'detail')
  if(e.sharpen>0)filter(out,w,h,1,e.sharpen*.018,'detail')
  if(e.blur>0)filter(out,w,h,radius(side,e.blur*.25),1,'blur')
  if(e.halation>0)filter(out,w,h,radius(side,15),e.halation*.0095,'bloom')
  if(e.nativeVignette>0){
    const intensity=e.nativeVignette*.024
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const d=Math.hypot(x+.5-w/2,y+yOffset+.5-fullHeight/2)
      const t=Math.max(0,(d-440*scale)/(710*scale))
      const gain=Math.exp(-intensity*t*t)
      for(let p=(y*w+x)*4,c=0;c<3;c++)out[p+c]=byte(linear[out[p+c]]*gain)
    }
  }
  if(e.prism>0){
    const shift=e.prism*.19*scale
    for(let y=0;y<h;y++)for(let x=w-1;x>=0;x--){
      const sx=Math.max(0,x-shift),left=Math.floor(sx),t=sx-left
      const p=(y*w+left)*4
      out[(y*w+x)*4]=byte(linear[out[p]]*(1-t)+linear[out[p+4]]*t)
    }
  }
  if(e.pixelate>0){
    const size=Math.max(1,scale*48*e.pixelate/100)
    const center=(i,n)=>Math.floor((Math.floor((i+.5-n/2)/size)+.5)*size+n/2)
    const copy=out.slice()
    for(let y=0;y<h;y++){
      const sy=Math.max(0,Math.min(h-1,center(y+yOffset,fullHeight)-yOffset))
      for(let x=0;x<w;x++){
        const sx=Math.max(0,Math.min(w-1,center(x,w)))
        const p=(sy*w+sx)*4,q=(y*w+x)*4
        for(let c=0;c<4;c++)out[q+c]=copy[p+c]
      }
    }
  }
  if(e.grain>0){
    const frame=Math.floor((e.time||0)*18)
    const tile=noise(seed),s=Math.max(.77,scale*1.35),gain=e.grain*.0063
    for(let y=0;y<h;y++){
      const ty=Math.floor((y+yOffset+.5+frame*23)/s)&511
      for(let x=0;x<w;x++){
        const f=2*tile[ty*512+(Math.floor((x+.5-frame*37)/s)&511)]-1
        const p=(y*w+x)*4
        for(let c=0;c<3;c++){
          const v=linear[out[p+c]]
          const d=v<=.25?((16*v-12)*v+4)*v:Math.sqrt(v)
          out[p+c]=byte(v+gain*f*(f<0?v*(1-v):d-v))
        }
      }
    }
  }
  return out
}
