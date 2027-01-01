export const controls = ['exposure','subject','sky','foreground','brightness','contrast','highlights','shadows','whites','blacks','warmth','tint','saturation','vibrance','fade','clarity','sharpen','vignette','blur']
export const positive = new Set(controls.slice(14))
const clamp = (x,low=-100,high=100) => Math.min(high,Math.max(low,x))
export const defaults = {brightness:'Balanced', mood:'Natural', strength:100, low:false}

// Sample up to about 20k points on the original thumbnail, once per import.
export function meter(data) {
  const hist=new Uint32Array(256)
  const stride=Math.max(1,Math.floor(data.length/80000))*4
  let total=0, cast=0
  for (let p=0;p<data.length;p+=stride) {
    if (data[p+3]<32) continue
    const y=Math.round(.2126*data[p]+.7152*data[p+1]+.0722*data[p+2])
    hist[y]++
    cast+=data[p]-data[p+2]
    total++
  }
  function percentile(fraction) {
    let count=0
    for (let i=0;i<256;i++) {
      count+=hist[i]
      if (count>=fraction*total) return i/255
    }
    return .5
  }
  if (!total) return {low:.2,mid:.48,high:.8,cast:0}
  return {low:percentile(.1),mid:percentile(.5),high:percentile(.97),cast:cast/total}
}

export function auto(edit,scene,patch={}) {
  const settings={...defaults,...edit.smart,...patch}
  const light={Darker:-14,Balanced:0,Lighter:14}[settings.brightness]
  const contrast={Soft:-15,Natural:3,Bold:20}[settings.mood]
  const lift=settings.low ? 17 : 0
  const targets={
    exposure:clamp(27*Math.log2(.47/Math.max(.045,scene.mid)),-38,37)+light+lift,
    contrast:contrast+Math.round((.60-scene.high+scene.low)*12),
    shadows:clamp((.23-scene.low)*100,0,24)+lift,
    highlights:-clamp((scene.high-.78)*115,0,28),
    saturation:settings.mood==='Bold'?10:settings.mood==='Soft'?-5:4,
    warmth:clamp(-scene.cast*.17,-12,12)
  }
  const base={}
  for(const key of controls) base[key]=Math.round((targets[key]??0)*settings.strength/100)
  return {...edit,smart:settings,base}
}

export function manual(edit,key,value) {
  return {...edit,offsets:{...edit.offsets,[key]:value-(edit.base?.[key]??0)}}
}

export function resolved(edit) {
  return Object.fromEntries(controls.map(key=>[key,clamp((edit.base?.[key]??0)+(edit.offsets?.[key]??0),positive.has(key)?0:-100)]))
}

// The input is a fresh grade buffer. Use a smooth exposure curve to preserve
// highlight detail, then apply a luminance-weighted shadow and highlight lift.
export function applyTone(bytes,dials) {
  if (!dials || !controls.some(k=>dials[k])) return bytes
  const gain=2**(dials.exposure/50)
  const contrast=dials.contrast/100
  const saturation=1+dials.saturation/100
  const temp=dials.warmth*.0015
  for (let p=0;p<bytes.length;p+=4) {
    const y=(.2126*bytes[p]+.7152*bytes[p+1]+.0722*bytes[p+2])/255
    const slope=.015*(dials.shadows*(1-y)+dials.highlights*y)
    for (let c=0;c<3;c++) {
      const v=y+(bytes[p+c]/255-y)*saturation
      const x=clamp(v,0,1)
      const t=x*gain/(1+x*(gain-1))
      const balanced=t+t*(1-t)*(slope+contrast*(2*t-1)*1.5)
      bytes[p+c]=255*(balanced+(1-c)*temp*(1-Math.abs(2*y-1)))
    }
  }
  return bytes
}
