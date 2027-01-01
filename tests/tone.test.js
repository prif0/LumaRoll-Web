import test from 'node:test'
import assert from 'node:assert/strict'
import {meter, auto, manual, resolved, applyTone} from '../public/tone.js'
import {EditHistory} from '../public/history.js'
const gray = value=>[value,value,value,255]
const dark = meter([...gray(24),...gray(28),...gray(230)])
const edit={look:null,amount:100}

test('photo metering ignores clear pixels and balances both extremes',()=>{
  assert.deepEqual(meter([...gray(24),255,255,255,0]),meter(gray(24)))
  assert.ok(resolved(auto(edit,dark)).exposure>0)
  assert.ok(resolved(auto(edit,meter(gray(226)))).exposure<0)
})
test('low light opens shadows, protects highlights and preserves alpha',()=>{
  const pixels=Uint8ClampedArray.from([...gray(24),230,225,220,113])
  const result=applyTone(pixels,resolved(auto(edit,dark,{low:true})))
  assert.ok(result[0]>34 && result[4]<255 && result[4]>=result[5])
  assert.equal(result[7],113)
})
test('manual offsets survive mood changes and zero strength',()=>{
  const first=auto(edit,dark)
  const tweaked=manual(first,'warmth',resolved(first).warmth+12)
  const bold=auto(tweaked,dark,{mood:'Bold'})
  assert.equal(resolved(bold).warmth,resolved(tweaked).warmth)
  assert.ok(resolved(bold).contrast>resolved(first).contrast)
  assert.equal(resolved(auto(bold,dark,{strength:0})).warmth,12)
  assert.equal(resolved(auto(bold,dark,{strength:0})).exposure,0)
})
test('neutral and strength zero preserve all bytes, Auto is one history step',()=>{
  const pixels=Uint8ClampedArray.from([10,140,180,128])
  assert.deepEqual(applyTone(pixels.slice(),resolved(edit)),pixels)
  const timeline=new EditHistory(edit)
  timeline.record(auto(edit,dark))
  const before=resolved(timeline.current)
  timeline.undo()
  assert.deepEqual(timeline.current,edit)
  timeline.redo()
  assert.deepEqual(resolved(timeline.current),before)
})
