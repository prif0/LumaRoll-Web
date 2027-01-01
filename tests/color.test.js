import test from 'node:test'
import assert from 'node:assert/strict'
import { colorize, seasons, season, changeBand, isolate, mix, pick, locate, accents } from '../public/color.js'
import { EditHistory } from '../public/history.js'

const red=[255,0,0,255], green=[0,255,0,255], blue=[0,0,255,255]
const original={look:'Roma',amount:40}
const run=(rgba,state)=>[...colorize(Uint8ClampedArray.from(rgba),state.color)]

test('four seasonal recipes and eight accents preserve the look and work at zero mix',()=>{
  const palette=[...red,...green,...blue,220,145,79,128,150,180,210,150]
  const outputs=new Set()
  assert.equal(Object.keys(seasons).length,4)
  assert.equal(Object.keys(accents).length,8)
  for(const name of Object.keys(seasons)){
    const s=season(original,name)
    assert.equal(s.look,'Roma')
    assert.deepEqual(run(palette,mix(s,0)),palette)
    const out=run(palette,s)
    for(let p=3;p<out.length;p+=4)assert.equal(out[p],palette[p])
    outputs.add(out.toString())
  }
  assert.equal(outputs.size,4)
  const fall=season(original,'Fall')
  assert.deepEqual(fall.color.bands.Green,[-91,-27,-9])
  assert.deepEqual(season(fall,'Winter').color.bands.Blue,[-16,12,12])
})
test('red wraps around hue zero, grays stay neutral and adjacent hues fade smoothly',()=>{
  const state=changeBand(original,'Red',[-40,0,0])
  const a=run([255,0,2,255],state)
  const b=run([255,2,0,255],state)
  assert.ok(a[2]>75 && Math.abs(a[2]-b[2])<6)
  assert.deepEqual(run([77,77,77,99],state),[77,77,77,99])
  assert.deepEqual(run(blue,state),blue)
  const pixels=run([255,80,0,255,255,82,0,255],state)
  assert.ok(Math.abs(pixels[1]-pixels[5])<6)
})
test('one-step tint noise at black and white cannot become colored speckles',()=>{
  const edge=[255,254,254,255,1,0,0,255,0,1,0,255,254,255,254,255]
  for(const state of [season(original,'Spring'),season(original,'Winter'),
    changeBand(original,'Red',[0,0,-100]),changeBand(original,'Green',[0,0,100])]){
    assert.deepEqual(run(edge,state),edge)
  }
  const result=run([64,0,0,255],changeBand(original,'Red',[0,0,20]))
  assert.ok(result[0]>90,'real shadow color remains editable')
})
test('Keep only reaches grayscale at 100% and half chroma at 50%',()=>{
  const s=isolate(original,'Red')
  const rgba=[...red,...blue]
  assert.deepEqual(run(rgba,mix(s,0)),rgba)
  assert.deepEqual(run(rgba,s),[...red,18,18,18,255])
  const half=run(rgba,mix(s,50))
  assert.ok(Math.abs(half[6]-half[4]-127.5)<1)
  assert.deepEqual(run(rgba,isolate(s,'Red')),rgba)
})
test('zero mix and edited zero channel values survive undo, redo and serialization',()=>{
  const timeline=new EditHistory(original)
  const fall=season(original,'Fall')
  const edited=changeBand(fall,'Green',[0,-27,-9])
  timeline.record(edited)
  timeline.record(mix(edited,0))
  timeline.undo()
  assert.deepEqual(timeline.current.color.bands.Green,[0,-27,-9])
  assert.throws(()=>{timeline.current.color.bands.Green[0]=99},TypeError)
  timeline.redo()
  assert.equal(JSON.parse(JSON.stringify(timeline.current)).color.mix,0)
  assert.equal(fall.color.bands.Green[0],-91)
})
test('eyedropper maps contain fit coordinates and ignores the surround',()=>{
  const rect={left:10,top:20,width:400,height:400}
  assert.deepEqual(locate(rect,800,400,210,220),[400,200])
  assert.deepEqual(locate(rect,800,400,10,120),[0,0])
  assert.equal(locate(rect,800,400,15,80),null)
  assert.equal(locate(rect,400,800,350,120),null)
  assert.equal(locate(rect,800,400,410,210),null)
  const frame={width:3,height:1,data:[...red,...red,...green]}
  assert.equal(pick(frame,0,0),'Red')
  assert.equal(pick({width:1,height:1,data:[10,10,10,255]},0,0),null)
  assert.equal(pick({width:1,height:1,data:[255,0,0,0]},0,0),null)
})
