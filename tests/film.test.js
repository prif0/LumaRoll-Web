import test from 'node:test'
import assert from 'node:assert/strict'
import {filmRandom,texture,support} from '../public/film.js'
import {applyEffects} from '../public/effects.js'
import {ratios,full,bounds,viewToSource,sourceToView} from '../public/crop.js'
import {layouts,template} from '../public/design.js'
import {parseProjectSettings,projectSettings} from '../public/projects.js'

test('Artwork uses all 48 curves and consumes the Swift random stream in order',()=>{
  const curves=[],dots=[],stops=[],rects=[]
  const ctx={
    save(){},restore(){},beginPath(){},fill(){},stroke(){},moveTo(x,y){this.from=[x,y]},
    quadraticCurveTo(...p){curves.push([...this.from,...p,this.globalAlpha,this.lineWidth])},
    ellipse(...args){dots.push(args)},fillRect(...p){rects.push(p)},
    createRadialGradient(...args){this.gradient=args;return {addColorStop(...args){stops.push(args)}}}
  }
  texture(ctx,1000,1500,{scratches:100,leak:100,scanlines:100})
  assert.equal(curves.length,48)
  const next=filmRandom()
  const x=next()*1000,y=next()*1500,alpha=.2+.45*next(),line=.35+next()*1.6
  const endX=x+8*next(),endY=y+1500*next()*.32
  assert.deepEqual(curves[0],[x,y,x-9*next(),y+42,endX,endY,alpha,line])
  assert.deepEqual(ctx.gradient,[-40,1095,0,-40,1095,690])
  assert.deepEqual(stops.map(s=>s[0]),[0,.36,1])
  assert.equal(rects.length,241)
  texture(ctx,1000,1500,{dust:50,scratches:50})
  assert.equal(dots.length,1100)
  assert.notEqual(curves[48][0],curves[0][0])
})

test('halation spreads neutral light beyond the source and has seamless export support',()=>{
  const w=300,h=500,e={halation:100}
  const src=new Uint8ClampedArray(w*h*4)
  for(let p=0;p<src.length;p+=4)src[p+3]=255
  for(let y=228;y<250;y++)src.fill(255,(w*y+130)*4,(w*y+170)*4)
  const result=applyEffects(src,w,h,e)
  const i=(250*w+150)*4
  assert.ok(result[i]>0&&result[i]===result[i+1]&&result[i]===result[i+2])
  assert.equal(result[0],0)
  const pad=support(w,h,e),strip=applyEffects(src.slice((250-pad)*w*4),w,250+pad,e,0,250-pad,h)
  assert.deepEqual(strip.slice(pad*w*4),result.slice(250*w*4))
})

test('all native crop ratios remain inscribed and invertible at both angle limits',()=>{
  const image={width:1122,height:1402}
  for(const aspect of Object.keys(ratios))for(const turns of [0,1,2,3])for(const angle of [-25,25]){
    const c={...full,aspect,turns,angle,x:-1,y:1,mirrored:true,zoom:1.5}
    const box=bounds(image,c)
    if(ratios[aspect])assert.ok(Math.abs(box.width/box.height-ratios[aspect])<.01)
    for(const x of [0,1])for(const y of [0,1]){
      const source=viewToSource({x,y},image,c)
      for(const n of [source.x,source.y])assert.ok(n>=-1e-10&&n<=1+1e-10)
      const actual=sourceToView(source,image,c)
      assert.ok(Math.abs(x-actual.x)<1e-10&&Math.abs(y-actual.y)<1e-10)
    }
  }
})

test('all Studio templates and captions round-trip while malformed input fails',()=>{
  for(const layout of layouts){
    const design=template(layout,'Amalfi')
    const settings=projectSettings({amount:100,design})
    assert.deepEqual(parseProjectSettings(JSON.stringify(settings)).design,design)
  }
  for(const patch of [{design:{layout:'bad'}},{crop:{...full,zoom:0}},{crop:{...full,angle:30}}]){
    assert.throws(()=>parseProjectSettings(JSON.stringify({version:1,amount:100,...patch})))
  }
})
