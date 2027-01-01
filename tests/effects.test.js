import test from 'node:test'
import assert from 'node:assert/strict'
import { applyEffects, effectPresets } from '../public/effects.js'
import { anchorMaskLayers, applyMasks, maskMask } from '../public/masks.js'
import { bounds, sourceToView } from '../public/crop.js'

test('effects replay at a fixed seed and zero is neutral', () => {
  const input = new Uint8ClampedArray([100,120,140,255, 50,60,70,255])
  assert.deepEqual(applyEffects(input,2,1,{} ,123),input)
  const a = applyEffects(input,2,1,{grain:30,dust:20},123)
  const b = applyEffects(input,2,1,{grain:30,dust:20},123)
  assert.deepEqual(a,b)
  assert.notDeepEqual(a,input)
  assert.equal(effectPresets['Fine 35'].grain,28)
})

test('brush mask coverage, erase and export opacity remain pixel accurate', () => {
  const mask = maskMask(10,10,[{points:[{x:.5,y:.5}]}],'brush',{diameter:20,feather:.02})
  assert.ok(mask[55] > 0)
  assert.equal(mask[0],0)
  const erased = maskMask(10,10,[{points:[{x:.5,y:.5}]}],'erase',{diameter:20})
  assert.equal(erased[55],0)
  const input = new Uint8ClampedArray(10*10*4).fill(100)
  for(let i=3;i<input.length;i+=4) input[i]=255
  const output = applyMasks(input,10,10,[{visible:true,kind:'brush',opacity:100,exposure:100,strokes:[{points:[{x:.5,y:.5}]}]}])
  assert.ok(output[55*4] > 100)
})

test('one-point and zero-length gradients retain point coverage', () => {
  for (const kind of ['radial','linear']) {
    for (const points of [
      [{x:.5,y:.5}],
      [{x:.5,y:.5},{x:.5,y:.5}]
    ]) {
      const mask = maskMask(10,10,[{points}],kind)
      assert.ok(mask.every(Number.isFinite))
      assert.ok(mask[55] > 0)
    }
  }
})

test('two-point radial and linear gradients remain unchanged', () => {
  const radial = maskMask(10,10,[{points:[{x:.5,y:.5},{x:.9,y:.5}]}],'radial')
  assert.equal(radial[55],1)
  assert.equal(radial[58],.25)

  const linear = maskMask(10,10,[{points:[{x:.1,y:.5},{x:.9,y:.5}]}],'linear')
  assert.equal(linear[55],.5)
})

test('legacy mask tools anchor through the rounded current crop without changing their view points',()=>{
  const image={width:101,height:67}
  const crop={turns:1,top:.137,right:.183,bottom:.091,left:.117}
  const viewPoint={x:.37,y:.62}
  const kinds=['brush','erase','radial','linear']
  const legacy=kinds.map(kind=>({
    kind,visible:true,opacity:100,exposure:30,diameter:12,feather:35,
    strokes:[{points:[viewPoint,{x:.61,y:.43}]}]
  }))
  const anchored=anchorMaskLayers(legacy,image,crop)
  const rect=bounds(image,crop)
  for(let i=0;i<kinds.length;i++){
    assert.equal(anchored[i].coordinateSpace,'source')
    assert.ok(Math.abs(anchored[i].diameter-12*Math.max(rect.width,rect.height)/Math.max(image.width,image.height))<1e-12)
    assert.equal(anchored[i].feather,35)
    const mapped=sourceToView(anchored[i].strokes[0].points[0],image,crop)
    assert.ok(Math.abs(mapped.x-viewPoint.x)<1e-12)
    assert.ok(Math.abs(mapped.y-viewPoint.y)<1e-12)
  }
})

test('legacy empty and missing-point strokes remain safe no-ops when anchored',()=>{
  const image={width:31,height:23}
  const crop={turns:1,top:.13,right:.17,bottom:.09,left:.11}
  const layers=[{
    kind:'brush',visible:true,opacity:100,exposure:30,
    strokes:[{}, {points:[]}, []]
  }]
  const anchored=anchorMaskLayers(layers,image,crop)
  assert.equal(anchored[0].coordinateSpace,'source')
  assert.deepEqual(anchored[0].strokes,[{}, {points:[]}, []])
  const {width,height}=bounds(image,crop)
  const input=new Uint8ClampedArray(width*height*4).fill(100)
  assert.deepEqual(applyMasks(input,width,height,anchored,0,height,{image,crop}),input)
})

test('source-anchored masks retain preview and strip pixels through a crop rotation',()=>{
  const image={width:31,height:23}
  const crop={turns:1,top:.13,right:.17,bottom:.09,left:.11}
  const {width,height}=bounds(image,crop)
  const layers=['brush','radial','linear'].map(kind=>({
    kind,coordinateSpace:'source',visible:true,opacity:100,exposure:100,diameter:14,feather:30,
    strokes:[{points:kind==='brush'?
      [{x:.35,y:.4},{x:.4,y:.4}]:
      [{x:.3,y:.3},{x:.6,y:.6}]}]
  }))
  const input=new Uint8ClampedArray(width*height*4)
  for(let i=0;i<input.length;i+=4){input[i]=80;input[i+1]=90;input[i+2]=100;input[i+3]=255}
  for(const layer of layers){
    const whole=applyMasks(input,width,height,[layer],0,height,{image,crop})
    const strips=[]
    for(let y=0;y<height;y+=4){
      const count=Math.min(4,height-y)
      const start=y*width*4,end=(y+count)*width*4
      strips.push(applyMasks(input.slice(start,end),width,count,[layer],y,height,{image,crop}))
    }
    assert.deepEqual(new Uint8ClampedArray(strips.flatMap(strip=>Array.from(strip))),whole,layer.kind+' strip parity')
    assert.ok(whole.some((value,index)=>index%4!==3&&value>input[index]),layer.kind+' should cover its mapped source point')
  }
})


test('advanced vignette is neutral at zero and uses full-frame coordinates', () => {
  const w=7, h=7, input=new Uint8ClampedArray(w*h*4).fill(100)
  for(let i=3;i<input.length;i+=4) input[i]=255
  assert.deepEqual(applyEffects(input,w,h,{}),input)
  const full=applyEffects(input,w,h,{vignette:-80},0,0,h)
  assert.ok(full[0]<full[(3*w+3)*4])
  const strip=applyEffects(input.slice(w*4,6*w*4),w,5,{vignette:-80},0,1,h)
  assert.deepEqual(strip,full.slice(w*4,6*w*4))
})

test('detail effects change pixels and match a haloed strip', () => {
  const w=7, h=9, input=Uint8ClampedArray.from({length:w*h*4},(_,i) => i%4===3 ? 255 : 80+((i*7)%80))
  const settings={texture:50,clarity:30,sharpAmount:80,sharpRadius:100,noiseLuma:20,noiseColor:30}
  const full=applyEffects(input,w,h,settings,0,0,h)
  assert.notDeepEqual(full,input)
  const strip=applyEffects(input.slice(w*4,8*w*4),w,7,settings,0,1,h)
  assert.deepEqual(strip.slice(3*w*4,4*w*4),full.slice(4*w*4,5*w*4))
})