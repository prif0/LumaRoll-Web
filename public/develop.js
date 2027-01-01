import {resolved,applyTone} from './tone.js'
import {grade} from './grade.js'
import {colorize} from './color.js'

export function filmSettings(edit){
  const {clarity,sharpen,vignette,blur}=resolved(edit)
  if(!clarity&&!sharpen&&!vignette&&!blur)return edit.effects
  return {...edit.effects,clarity:clarity||edit.effects?.clarity,sharpen,nativeVignette:vignette,blur}
}

const unit=v=>Math.max(0,Math.min(1,v))
const linear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4)
const srgb=v=>255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055)

export function developPhoto({data,width,height},look,amount,d,color,start=0,fullHeight=height){
  let input=data
  if(d.sky||d.foreground||d.subject){
    input=data.slice()
    const top=2**(d.sky*.016),bottom=2**(d.foreground*.016),subject=2**(d.subject*.016)
    for(let row=0;row<height;row++){
      const y=(row+start+.5)/fullHeight
      const t=unit((y-.26)/.48),light=top+(bottom-top)*t*t*(3-2*t)
      for(let x=0;x<width;x++){
        const dist=d.subject?Math.hypot(((x+.5)/width-.5)/.37,(y-.5)/.4):1
        const gain=light*(1+(subject-1)*unit((1-dist)/.82))
        for(let p=(row*width+x)*4,c=0;c<3;c++)input[p+c]=srgb(linear[data[p+c]]*gain)
      }
    }
  }
  const pixels=grade(input,look,amount,d)
  const result=colorize(applyTone(pixels,d),color)
  if(d.brightness||d.vibrance){
    for(let i=0;i<result.length;i+=4){
      const r=result[i],g=result[i+1],b=result[i+2],l=.2126*r+.7152*g+.0722*b
      const saturation=1+d.vibrance*.01*(1-(Math.max(r,g,b)-Math.min(r,g,b))/255)
      for(let c=0;c<3;c++)result[i+c]=l+(result[i+c]-l)*saturation+d.brightness*.0031*255
    }
  }
  return result
}
