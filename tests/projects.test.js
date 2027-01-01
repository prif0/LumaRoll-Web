

test('portable project settings accept legacy crops without turns',()=>{
  const settings=parseProjectSettings('{"version":1,"amount":40,"crop":{"top":0,"left":0,"bottom":0,"right":0}}')
  assert.deepEqual(settings.crop,{top:0,left:0,bottom:0,right:0})
})
import test from 'node:test'
import assert from 'node:assert/strict'
import { projectSettings,parseProjectSettings } from '../public/projects.js'

test('portable project settings contain no photo names or source data',()=>{
  const settings=projectSettings({look:'Roma',amount:40,crop:{top:.1,left:.1,bottom:.1,right:.1},filename:'private.jpg',bitmap:new Uint8Array(8)})
  assert.deepEqual(settings,{version:1,look:'Roma',amount:40,crop:{top:.1,left:.1,bottom:.1,right:.1}})
  assert.deepEqual(parseProjectSettings(JSON.stringify(settings)),settings)
  assert.throws(()=>parseProjectSettings('{"version":1,"amount":999}'),/Invalid/)
})

test('portable project settings reject malformed edits',()=>{
  for(const text of [
    '{"version":1,"amount":40,"effects":{"grain":101}}',
    '{"version":1,"amount":40,"crop":{"turns":4,"top":0,"left":0,"bottom":0,"right":0}}',
    '{"version":1,"amount":40,"color":{"mix":50,"bands":{"red":[101,0,0]}}}',
    '{"version":1,"amount":40,"masks":[{"kind":"unknown","exposure":0,"opacity":100,"strokes":[]}]}',
    '{"version":1,"amount":40,"masks":[{"kind":"brush","exposure":20,"opacity":100,"strokes":[{"points":[{"x":2,"y":0}]}]}]}',
    '{"version":1,"amount":40,"masks":[{"kind":"brush","exposure":20,"opacity":100,"coordinateSpace":"view","strokes":[]}]}',
    '{"version":1,"amount":40,"masks":[{"kind":"brush","exposure":20,"opacity":100,"diameter":101,"strokes":[]}]}'
  ]) assert.throws(()=>parseProjectSettings(text),/Invalid/)
})

test('portable settings preserve unmarked legacy masks and source-anchored metadata',()=>{
  const legacy={version:1,amount:40,masks:[{kind:'brush',exposure:20,opacity:100,strokes:[{points:[{x:.3,y:.4}]}]}]}
  assert.deepEqual(parseProjectSettings(JSON.stringify(legacy)),legacy)
  const anchored={...legacy,masks:[{...legacy.masks[0],coordinateSpace:'source',diameter:8.1,feather:35}]}
  assert.deepEqual(parseProjectSettings(JSON.stringify(anchored)),anchored)
})

test('portable settings validate and preserve legacy array-form mask strokes',()=>{
  const legacy={version:1,amount:40,masks:[{
    kind:'brush',exposure:20,opacity:100,
    strokes:[[{x:.3,y:.4},{x:0,y:1}]]
  }]}
  assert.deepEqual(parseProjectSettings(JSON.stringify(legacy)),legacy)
  for(const stroke of [
    [{x:1.01,y:.4}],
    [{x:.3,y:-.01}],
    [{x:.3}],
    [null]
  ]){
    const invalid={...legacy,masks:[{...legacy.masks[0],strokes:[stroke]}]}
    assert.throws(()=>parseProjectSettings(JSON.stringify(invalid)),/Invalid/)
  }
})

test('portable settings retain empty and missing-point legacy mask strokes',()=>{
  const legacy={version:1,amount:40,masks:[{
    kind:'brush',exposure:20,opacity:100,strokes:[{}, {points:[]}, []]
  }]}
  assert.deepEqual(parseProjectSettings(JSON.stringify(legacy)),legacy)
})
