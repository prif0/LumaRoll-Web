import test from 'node:test'
import assert from 'node:assert/strict'
import {bounds,setInset,turn,detectBars,rotateInsets,validProfile,conflict,sourceToView,viewToSource} from '../public/crop.js'
import {EditHistory} from '../public/history.js'

function frame(width,height,top,bottom,left=0,right=0){
  const data=new Uint8ClampedArray(4*width*height)
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      const p=4*(y*width+x)
      data[p+3]=255
      if(y>=top&&y<height-bottom&&x>=left&&x<width-right)data[p]=146
    }
  }
  return {width,height,data}
}
test('exact unequal borders and reusable normalized Framed coordinates',()=>{
  const a=frame(1170,2532,375,524,12,24)
  const crop=detectBars(a)
  assert.deepEqual(bounds(a,crop),{x:12,y:375,width:1134,height:1633})
  const b=frame(1290,2796,414,579,13,26)
  assert.deepEqual(bounds(b,crop),bounds(b,detectBars(b)))
  const profile={name:'Framed',ratio:a.width/a.height,crop}
  assert.ok(validProfile(profile))
  assert.ok(!conflict(profile,b))
  assert.ok(conflict(profile,{width:900,height:500}))
  for(const broken of [null,{}, {...profile,ratio:0},{...profile,crop:{...crop,top:NaN}},
    {...profile,crop:{...crop,left:1}},{...profile,name:''}])assert.ok(!validProfile(broken))
})
test('bar detector rejects no bars, fades, transparent margins, black and narrow content',()=>{
  for(const image of [frame(80,80,0,0),frame(80,80,80,0),frame(80,80,33,32),frame(80,80,1,0)]){
    assert.equal(detectBars(image),null)
  }
  const fade=frame(128,128,0,0)
  for(let p=0;p<fade.data.length;p+=4) fade.data[p]=Math.floor(p/512)
  assert.equal(detectBars(fade),null)
  const transparent=frame(80,80,12,0)
  transparent.data.fill(0,0,12*80*4)
  assert.equal(detectBars(transparent),null)
})
test('four rotations recover the same rectangle, and history owns crop snapshots',()=>{
  const image=frame(80,120,20,12,7,15)
  const crop=detectBars(image)
  const once=turn(crop)
  assert.deepEqual(bounds(image,once),{x:12,y:7,width:88,height:58})
  assert.deepEqual(rotateInsets(crop,1),once)
  assert.deepEqual(turn(turn(turn(once))),crop)
  const h=new EditHistory({look:null,amount:100})
  h.record({...h.current,crop})
  h.record({...h.current,crop:once})
  h.undo()
  assert.throws(()=>{h.current.crop.top=0},TypeError)
  assert.deepEqual(h.current.crop,crop)
  h.redo()
  assert.deepEqual(h.current.crop,once)
})
test('clipping cannot produce empty pixels even at tiny sizes',()=>{
  for(const n of [1,2,3,37,4000]){
    const size={width:n,height:n}
    let crop
    for(const key of ['left','right','top','bottom']){
      crop=setInset(crop,key,5,size)
      const r=bounds(size,crop)
      assert.ok(r.width>=1&&r.height>=1&&r.x+r.width<=n&&r.y+r.height<=n)
    }
  }
})
test('source and view coordinates round-trip through rounded crop bounds and all rotations',()=>{
  const image={width:101,height:67}
  const point={x:.371,y:.629}
  for(let turns=0;turns<4;turns++){
    const crop={turns,top:.137,right:.183,bottom:.091,left:.117}
    const view=sourceToView(point,image,crop)
    const source=viewToSource(view,image,crop)
    assert.ok(Math.abs(source.x-point.x)<1e-12)
    assert.ok(Math.abs(source.y-point.y)<1e-12)
  }
})
