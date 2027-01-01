import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {grade} from '../public/grade.js'
import {applyTone} from '../public/tone.js'
import {colorize,season} from '../public/color.js'
import looks from '../public/looks.json' with {type:'json'}

async function strip(page) {
  const encoded=await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=300
    c.height=100
    const ctx=c.getContext('2d')
    for(const [i,color] of ['red','#777','blue'].entries()) {
      ctx.fillStyle=color
      ctx.fillRect(i*100,0,100,100)
    }
    return c.toDataURL().split(',')[1]
  })
  await page.locator('#file').setInputFiles({name:'colors.png',mimeType:'image/png',buffer:Buffer.from(encoded,'base64')})
  await page.getByText('300 × 100',{exact:true}).waitFor()
}
async function rendered(page) {
  return page.locator('#preview').evaluate(async c=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    const ctx=c.getContext('2d')
    return [50,150,250].flatMap(x=>[...ctx.getImageData(x,50,1,1).data])
  })
}
async function savePixels(page) {
  const pending=page.waitForEvent('download')
  await page.locator('#export').click()
  await page.locator('#exportRun').click()
  const bytes=await readFile(await (await pending).path())
  return page.evaluate(async data=>{
    const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
    const c=document.createElement('canvas')
    c.width=bitmap.width
    c.height=bitmap.height
    const ctx=c.getContext('2d')
    ctx.drawImage(bitmap,0,0)
    return [c.width,c.height,...[50,150,250].flatMap(x=>[...ctx.getImageData(x,50,1,1).data])]
  },bytes.toString('base64'))
}

export async function checkColor(page,width) {
  const button=name=>page.getByRole('button',{name,exact:true})
  const click=name=>width<600?button(name).tap():button(name).click()
  const channel=()=>page.locator('#channel').textContent()
  const dial=name=>page.locator('#color'+name)
  const selected=name=>button(name).getAttribute('aria-pressed')
  const waitPaint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  await click('HSL')
  await click('Fall')
  await waitPaint()
  assert.equal(await channel(),'Yellow')
  assert.equal(await dial('Hue').inputValue(),'-43')
  await click('Green')
  assert.equal(await dial('Hue').inputValue(),'-91')
  await page.screenshot({path:'test-results/mixer-'+width+'.png',fullPage:true})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  const previews=await page.locator('#seasons canvas').evaluateAll(nodes=>nodes.map(c=>c.toDataURL()))
  assert.equal(new Set(previews).size,4)
  const raster=()=>page.locator('#preview').evaluate(c=>Math.max(c.width,c.height))
  const initialSize=await raster()
  assert.equal(initialSize,1280)
  await dial('Mix').evaluate(s=>{
    s.value=47
    s.dispatchEvent(new Event('input',{bubbles:true}))
  })
  await waitPaint()
  assert.equal(await raster(),560)
  await dial('Mix').dispatchEvent('change')
  await waitPaint()
  assert.equal(await raster(),initialSize)
  await click('Undo')
  assert.equal(await dial('Mix').inputValue(),'100')
  // Pass through the exact Fall recipe during a continuous manual edit.
  await dial('Hue').evaluate(slider=>{
    for(const value of [-90,-91,-92]){
      slider.value=value
      slider.dispatchEvent(new Event('input',{bubbles:true}))
    }
    slider.dispatchEvent(new Event('change',{bubbles:true}))
  })
  assert.equal(await channel(),'Green')
  assert.equal(await dial('Hue').inputValue(),'-92')
  await click('Undo')
  assert.equal(await channel(),'Green')
  assert.equal(await dial('Hue').inputValue(),'-91')
  assert.equal(await selected('Fall'),'true')
  await dial('Hue').fill('0')
  assert.equal(await selected('Fall'),'false')
  await click('Undo')
  assert.equal(await selected('Fall'),'true')
  await click('Redo')
  await click('Green')
  assert.equal(await dial('Hue').inputValue(),'0')
  await click('Clear HSL')
  assert.equal(await selected('Fall'),'false')
  await click('Undo')
  assert.equal(await dial('Saturation').inputValue(),'-27')
  for(const name of ['Spring','Winter','Summer']){
    await click(name)
    assert.equal(await selected(name),'true')
  }
  await click('Blue')
  await click('Boost')
  assert.equal(await dial('Saturation').inputValue(),'32')
  await click('Orange')
  await click('Boost')
  assert.equal(await dial('Saturation').inputValue(),'15')
  await click('Blue')
  assert.equal(await dial('Saturation').inputValue(),'32')
  await strip(page)
  const original=await rendered(page)
  assert.deepEqual(original,[255,0,0,255,119,119,119,255,0,0,255,255])
  assert.ok(await button('Clear HSL').isDisabled())
  const tap=async fraction=>{
    const surface=page.locator('#preview')
    const box=await surface.boundingBox()
    const w=Math.min(box.width,3*box.height)
    const x=box.x+box.width/2+(fraction-.5)*w
    const y=box.y+box.height/2
    if(width<600) await page.touchscreen.tap(x,y)
    else await page.mouse.click(x,y)
  }
  await click('Pick color')
  const box=await page.locator('#preview').boundingBox()
  await page.locator('#pickHint').waitFor()
  assert.ok(await button('Clear HSL').count()===0)
  await page.mouse.click(box.x+2,box.y+2)
  await page.getByText(/inside the photo/).waitFor()
  await tap(.5)
  await page.getByText(/spot is neutral/).waitFor()
  await tap(.17)
  assert.equal(await channel(),'Red')
  await click('Keep only')
  for(const amount of [100,50,0]){
    if(width<600)await page.click('#choose-colorMix')
    await dial('Mix').fill(String(amount))
    const after=await rendered(page)
    assert.deepEqual(after.slice(0,8),original.slice(0,8))
    assert.ok(Math.abs(after[10]-after[8]-255*(1-amount/100))<=1)
    assert.deepEqual(await savePixels(page),[300,100,...after])
  }
  await click('Undo')
  assert.equal(await dial('Mix').inputValue(),'50')
  await click('Redo')
  assert.equal(await dial('Mix').inputValue(),'0')
  await dial('Mix').fill('100')
  await click('Pick color')
  assert.deepEqual(await rendered(page),original)
  await tap(.84)
  assert.equal(await channel(),'Blue')
  await click('Keep only')
  const isolated=await rendered(page)
  assert.equal(isolated[0],isolated[1])
  assert.deepEqual(isolated.slice(8),original.slice(8))
  await click('Pick color')
  await page.keyboard.press('Escape')
  assert.deepEqual(await rendered(page),isolated)
  await click('Pick color')
  await page.keyboard.press('Control+z')
  assert.equal(await selected('Pick color'),'false')
  assert.deepEqual(await rendered(page),[...original.slice(0,8),18,18,18,255])
  await page.keyboard.press('Control+Shift+z')
  assert.deepEqual(await rendered(page),isolated)
  await click('Looks')
  await click('Roma')
  await click('Adjust')
  if(width<600)await page.click('#choose-warmth')
  await page.locator('#warmth').fill('18')
  await click('HSL')
  await click('Winter')
  const expected=colorize(applyTone(grade(original,looks[1],100),{exposure:0,contrast:0,
    saturation:0,shadows:0,highlights:0,warmth:18}),season({},'Winter').color)
  assert.deepEqual(await rendered(page),[...expected])
  assert.deepEqual(await savePixels(page),[300,100,...expected])
  if(await page.locator('#more').isVisible())await page.click('#more')
  await click('Reset')
  assert.deepEqual(await rendered(page),original)
  console.log('PASS ',width,'px · four seasons, boosts, picking, Keep only, zero, undo and exact PNGs')
}

