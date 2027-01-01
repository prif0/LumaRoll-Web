import test from 'node:test'
import assert from 'node:assert/strict'
import { validEditingProfile } from '../public/batch.js'

test('editing profiles reject malformed and out-of-range values', () => {
  const good = {name:'Mono',edit:{look:'Ink',amount:75,crop:{top:.1,left:.2,bottom:.1,right:.2,turns:0}}}
  assert.equal(validEditingProfile(good),true)
  for (const broken of [
    null,
    {name:'',edit:good.edit},
    {name:'Mono',edit:{look:'Ink',amount:101}},
    {name:'Mono',edit:{look:'Ink',amount:75,smart:{strength:-1}}},
    {name:'Mono',edit:{look:'Ink',amount:75,offsets:{exposure:101}}},
    {name:'Mono',edit:{look:'Ink',amount:75,crop:{top:NaN,left:0,bottom:0,right:0}}},
    {name:'Mono',edit:{look:'Ink',amount:75,color:{mix:200,bands:{}}}},
    {name:'Mono',edit:{look:'Ink',amount:75,effects:{grain:101}}},
    {name:'Mono',edit:{look:'Ink',amount:75,masks:[{kind:'brush',exposure:0,opacity:100,strokes:'bad'}]}},
    {name:'Mono',edit:{look:'Ink',amount:'75'}}
  ]) assert.equal(validEditingProfile(broken),false)
})
