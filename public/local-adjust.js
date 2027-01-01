// Values on older web layers use the original additive exposure model.
export const maskKeys=['exposure','highlights','shadows','warmth','contrast','clarity','texture','dehaze','saturation','opacity','feather','diameter']
export function maskDefaults(kind){
  const values={exposure:24,opacity:100,feather:55,diameter:9}
  if(kind==='linear')Object.assign(values,{exposure:-32,highlights:-15,feather:100})
  if(kind==='radial')values.warmth=22
  return values
}
export function validLocal(layer){
  return maskKeys.every(k=>layer[k]===undefined||Number.isFinite(layer[k])&&layer[k]>=-100&&layer[k]<=100)
}
const linear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4)
const encode=Uint8ClampedArray.from({length:65536},(_,i)=>255*(i<=205?i/65535*12.92:1.055*(i/65535)**(1/2.4)-.055))
export function adjustment(layer,bytes,width,height,fullHeight){
  if(!layer.localTone)return null
  const v=k=>(layer[k]||0)/100
  const shadows=v('shadows'),highs=v('highlights')
  const contrast=v('contrast')*.38+v('dehaze')*.23
  const saturation=Math.max(0,1+v('saturation')+v('dehaze')*.22)
  const exposure=2**(2.5*v('exposure')),warm=v('warmth')
  const gains=[1+.52*warm,1+.05*warm,1-.6*warm].map(x=>x*exposure)
  const points=[0,.25+shadows*.19,.5+(highs+shadows)*.042,.75+highs*.18,1+Math.min(0,highs)*.10]
  const lut=Float32Array.from(linear,value=>{
    const i=Math.min(3,Math.floor(value*4))
    return points[i]+(value*4-i)*(points[i+1]-points[i])
  })
  const details=[]
  for(const [field,scale,gain] of [['texture',1.7,1.4],['clarity',10,.68]]){
    if(!v(field))continue
    const r=Math.max(1,Math.round(Math.min(width,fullHeight)*scale/1000))
    details.push([r,v(field)*(v(field)<0?.8:gain)])
  }
  const original=details.length?bytes.slice():bytes
  return (p,weight)=>{
    if(!weight)return
    const y=.2126*lut[bytes[p]]+.7152*lut[bytes[p+1]]+.0722*lut[bytes[p+2]]
    for(let c=0;c<3;c++){
      const i=p+c,base=linear[bytes[i]]
      let result=((y+(lut[bytes[i]]-y)*saturation-.5)*(1+contrast)+.5+.27*contrast)*gains[c]
      for(const [r,gain] of details){
        const x=p/4%width,row=Math.floor(p/(width*4))
        const mean=(linear[original[i-4*Math.min(x,r)]]+linear[original[i+4*Math.min(width-x-1,r)]]+
          linear[original[i-4*width*Math.min(row,r)]]+linear[original[i+4*width*Math.min(height-row-1,r)]])*.25
        result+=(base-mean)*gain
      }
      bytes[i]=encode[Math.min(65535,Math.max(0,Math.round((base+weight*(result-base))*65535)))]
    }
  }
}
