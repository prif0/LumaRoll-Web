// Channel centers and seasonal adjustments follow LumaRoll's iOS ColorMix.
// Each triple contains hue, saturation and lightness in editor slider units.
export const centers = {Red:0, Orange:30, Yellow:60, Green:120, Aqua:180, Blue:225, Purple:275, Pink:325}
export const seasons = {
  Fall: {focus:'Yellow',bands:{
    Red:[9,14,-4], Orange:[-7,17,5], Yellow:[-43,19,-6], Green:[-91,-27,-9],
    Aqua:[0,-30,0], Blue:[0,-24,-8]
  }},
  Winter: {focus:'Blue',bands:{
    Orange:[0,-12,6], Yellow:[0,-45,10], Green:[36,-51,0], Aqua:[23,13,15],
    Blue:[-16,12,12], Purple:[-26,-12,0]
  }},
  Spring: {focus:'Green',bands:{
    Red:[-21,4,14], Orange:[0,-6,8], Yellow:[17,10,9], Green:[-28,14,16],
    Blue:[-10,0,13], Pink:[0,23,9]
  }},
  Summer: {focus:'Aqua',bands:{
    Orange:[0,12,5], Yellow:[-18,12,0], Green:[27,-11,-5], Aqua:[-10,29,7],
    Blue:[-32,19,-10]
  }}
}
export const accents = Object.fromEntries(Object.keys(centers).map(name =>
  [name,[0,name==='Orange'?15:32,name==='Blue'?-9:6]]))

function setColor(edit,patch) {
  const color={mix:100,bands:{},only:null,...edit.color,...patch}
  if(!color.only && !Object.keys(color.bands).length && color.mix===100) {
    const {color:discard,...rest}=edit
    return rest
  }
  return {...edit,color}
}

export function season(edit,name) {
  return setColor(edit,{bands:seasons[name].bands,only:null,mix:edit.color?.mix||100})
}
export function changeBand(edit,name,triple) {
  const bands={...edit.color?.bands}
  if(triple.some(Boolean)) bands[name]=triple
  else delete bands[name]
  return setColor(edit,{bands})
}
export function isolate(edit,name) {
  const only=edit.color?.only===name?null:name
  return setColor(edit,{only,mix:only?(edit.color?.mix||100):edit.color.mix})
}
export function mix(edit,value) { return setColor(edit,{mix:value}) }
export function clearColor(edit) { const {color,...rest}=edit; return rest }

const clamp=x=>Math.min(1,Math.max(0,x))
function distance(a,b) {
  const d=Math.abs(a-b)
  return Math.min(d,360-d)
}
function hue(r,g,b,max,diff) {
  const segment=max===r?(g-b)/diff:max===g?2+(b-r)/diff:4+(r-g)/diff
  return segment<0 ? segment*60+360 : segment*60
}

// Triangular weights are linear between whole degrees. Prepare them once
// per render so even full-size exports only need one interpolation per pixel.
function curve(color) {
  const table=new Float64Array(361*3)
  for(const [name,values] of Object.entries(color.bands)){
    const center=centers[name]
    const width=center<=60?34:55
    for(let h=0;h<=360;h++){
      const w=Math.max(0,1-distance(h,center)/width)*color.mix/100
      table[h*3]+=values[0]*.5*w
      table[h*3+1]+=values[1]*.01*w
      table[h*3+2]+=values[2]*.0038*w
    }
  }
  return table
}

// Mutate only the new output from grade(), never the input photo.
export function colorize(bytes,color) {
  if(!color || color.mix===0 || (!color.only && !Object.keys(color.bands).length)) return bytes
  const lut=curve(color)
  const target=centers[color.only]
  for(let p=0;p<bytes.length;p+=4) {
    if(!bytes[p+3]) continue
    const r=bytes[p]/255,g=bytes[p+1]/255,b=bytes[p+2]/255
    const hi=Math.max(r,g,b),lo=Math.min(r,g,b),diff=hi-lo
    if(diff===0) continue
    const h=hue(r,g,b,hi,diff), l=(hi+lo)/2
    const sat=diff/(1-Math.abs(2*l-1))
    // HSL saturation can be 100% for a one-code-value difference near
    // black or white. Ease out the adjustment below 22 levels of chroma
    // so a small sensor or JPEG error cannot turn into a bright speckle.
    const signal=clamp((diff*255-2)/20)
    const w=Math.min(sat*5,signal*signal*(3-2*signal))
    const k=Math.floor(h),f=h-k,i=k*3
    const rotation=w*(lut[i]*(1-f)+lut[i+3]*f)
    const chroma=w*(lut[i+1]*(1-f)+lut[i+4]*f)
    const light=w*(lut[i+2]*(1-f)+lut[i+5]*f)
    if(!color.only && !rotation && !chroma && !light) continue
    const hh=((h+rotation+720)%360)/60
    const ll=clamp(l+light)
    const c=(1-Math.abs(2*ll-1))*clamp(sat*(1+chroma))
    const x=c*(1-Math.abs(hh%2-1)),m=ll-c/2
    let R=m,G=m,B=m
    switch(Math.floor(hh)){
      case 0:R+=c;G+=x;break
      case 1:R+=x;G+=c;break
      case 2:G+=c;B+=x;break
      case 3:G+=x;B+=c;break
      case 4:R+=x;B+=c;break
      default:R+=c;B+=x
    }
    if(color.only) {
      // The blue adjustment is centered at 225°, but a pure sRGB blue is
      // 240°. Include the primary in the plateau, keeping the same outer edge.
      const inner=target===centers.Blue?15:14
      const t=clamp((distance(h,target)-inner)/((target<=60?33:46)-inner))
      const weight=t*t*(3-2*t)*color.mix/100
      const gray=.213*R+.715*G+.072*B
      R+=(gray-R)*weight
      G+=(gray-G)*weight
      B+=(gray-B)*weight
    }
    bytes[p]=255*R
    bytes[p+1]=255*G
    bytes[p+2]=255*B
  }
  return bytes
}

// Convert CSS coordinates through object-fit:contain, rejecting letterboxing.
export function locate(rect,width,height,x,y) {
  const scale=Math.min(rect.width/width,rect.height/height)
  if(!(scale>0)) return null
  const px=Math.floor((x-rect.left-(rect.width-width*scale)/2)/scale)
  const py=Math.floor((y-rect.top-(rect.height-height*scale)/2)/scale)
  return px>=0 && py>=0 && px<width && py<height ? [px,py] : null
}

// Vote across a small patch. Favor colorful pixels near the tap and skip gray.
export function pick({width,height,data},x,y) {
  const scores=Object.fromEntries(Object.keys(centers).map(n=>[n,0]))
  for(let j=Math.max(y-2,0);j<=Math.min(y+2,height-1);j++){
    for(let i=Math.max(x-2,0);i<=Math.min(x+2,width-1);i++){
      const p=(j*width+i)*4,r=data[p],g=data[p+1],b=data[p+2]
      const hi=Math.max(r,g,b),delta=hi-Math.min(r,g,b)
      if(delta<12 || data[p+3]<32) continue
      const h=hue(r,g,b,hi,delta)
      let nearest='Red'
      for(const name of Object.keys(centers)){
        if(distance(h,centers[name])<distance(h,centers[nearest])) nearest=name
      }
      scores[nearest]+=delta*data[p+3]/(1+(x-i)**2+(y-j)**2)
    }
  }
  const best=Object.keys(scores).sort((a,b)=>scores[b]-scores[a])[0]
  return scores[best]?best:null
}
