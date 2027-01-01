import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

// A screenshot with unequal bars and four unique corners catches upside-down
// crops and accidental mirroring even if the exported dimensions look right.
async function loadFrame(page,width,height,top,right,bottom,left) {
  const data=await page.evaluate(([w,h,t,r,b,l])=>{
    const c=document.createElement('canvas')
    c.width=w
    c.height=h
    const g=c.getContext('2d')
    g.fillStyle='#000'
    g.fillRect(0,0,w,h)
    g.fillStyle='#376886'
    g.fillRect(l,t,w-l-r,h-t-b)
    for(const [x,y,color] of [[l,t,'red'],[w-r-1,t,'lime'],[w-r-1,h-b-1,'blue'],[l,h-b-1,'yellow']]){
      g.fillStyle=color
      g.fillRect(x,y,1,1)
    }
    return c.toDataURL().split(',')[1]
  },[width,height,top,right,bottom,left])
  const name='shot-'+width+'.png'
  await page.locator('#file').setInputFiles({name,mimeType:'image/png',buffer:Buffer.from(data,'base64')})
  await page.getByText(name,{exact:true}).waitFor()
}

async function inspect(page){
  const pending=page.waitForEvent('download')
  await page.locator('#export').click()
  await page.locator('#exportRun').click()
  const file=await pending
  const bytes=await readFile(await file.path())
  return page.evaluate(async data=>{
    const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
    const {width:w,height:h}=bitmap
    const canvas=document.createElement('canvas')
    canvas.width=w
    canvas.height=h
    const g=canvas.getContext('2d',{willReadFrequently:true})
    g.drawImage(bitmap,0,0)
    bitmap.close()
    const pixels=[[0,0],[w-1,0],[w-1,h-1],[0,h-1]].map(([x,y])=>[...g.getImageData(x,y,1,1).data])
    return [w,h,...pixels]
  },bytes.toString('base64'))
}
const red=[255,0,0,255],green=[0,255,0,255],blue=[0,0,255,255],yellow=[255,255,0,255]
export async function checkCrop(page,width){
  const button=name=>page.getByRole('button',{name,exact:true})
  async function cropDetails(show){
    if(width<600 && await page.locator('#cropMore').getAttribute('aria-expanded')!==String(show))await page.tap('#cropMore')
  }
  const click=async name=>{
    if(['Save profile','Apply','Delete'].includes(name))await cropDetails(true)
    if(['Reset crop','Rotate 90°','Auto crop'].includes(name))await cropDetails(false)
    return width<600?button(name).tap():button(name).click()
  }
  const size=()=>page.locator('#size').textContent()
  const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const inset=key=>page.locator('#inset-'+key)
  const set=async (key,value)=>{
    await cropDetails(true)
    await inset(key).fill(value)
    await inset(key).press('Enter')
  }
  await click('Crop')
  await loadFrame(page,1170,2532,375,24,524,12)
  await click('Auto crop')
  assert.equal(await size(),'1134 × 1633')
  await paint()
  await page.screenshot({path:'test-results/crop-'+width+'.png',fullPage:true})
  await click('Save profile')
  assert.equal(await page.locator('#profileList').inputValue(),'Framed')
  assert.deepEqual(await inspect(page),[1134,1633,red,green,blue,yellow])
  await click('Preview crop')
  await paint()
  const preview=page.locator('#preview')
  assert.deepEqual(await preview.evaluate(c=>[c.width,c.height]),[889,1280])
  assert.ok(await page.locator('#cropLayer').isHidden())
  await button('Before').focus()
  await page.keyboard.down('Space')
  assert.equal(await size(),'1170 × 2532')
  await page.keyboard.up('Space')
  assert.equal(await size(),'1134 × 1633')
  await click('Edit crop')
  await click('Rotate 90°')
  assert.deepEqual(await inspect(page),[1633,1134,yellow,red,green,blue])
  await click('Reset crop')
  assert.equal(await size(),'1170 × 2532')
  await click('Undo')
  assert.equal(await size(),'1633 × 1134')
  await click('Redo')
  assert.equal(await size(),'1170 × 2532')
  await page.reload()
  await page.waitForSelector('#export:enabled')
  await click('Crop')
  await loadFrame(page,1290,2796,414,26,579,13)
  await click('Apply')
  assert.deepEqual(await inspect(page),[1251,1803,red,green,blue,yellow])
  await click('Reset crop')
  await click('Rotate 90°')
  await click('Auto crop')
  assert.deepEqual(await inspect(page),[1803,1251,yellow,red,green,blue])
  await click('Reset crop')
  await loadFrame(page,420,300,0,0,0,0)
  await click('Auto crop')
  assert.match(await page.locator('#cropNote').textContent(),/No solid/)
  let dialog=''
  page.once('dialog',async d=>{dialog=d.message();await d.dismiss()})
  await click('Apply')
  assert.match(dialog,/aspect ratio/)
  assert.equal(await size(),'420 × 300')
  page.once('dialog',async d=>{await d.accept()})
  await click('Apply')
  assert.notEqual(await size(),'420 × 300')
  await click('Reset crop')
  await set('top','10')
  await set('bottom','99')
  assert.equal(await size(),'420 × 3')
  await set('bottom','-7')
  assert.equal(await size(),'420 × 270')
  await click('Reset crop')
  const edge=page.locator('[data-edge=top]')
  await paint()
  const rect=await page.locator('#cropLayer').boundingBox()
  const handle=await edge.boundingBox()
  const x=handle.x+handle.width/2,y=rect.y+5
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x,y+rect.height*.2,{steps:12})
  await page.mouse.up()
  assert.ok(Math.abs(Number(await inset('top').inputValue())-20)<1)
  await click('Undo')
  assert.equal(await size(),'420 × 300')
  await click('Redo')
  await click('Looks')
  await paint()
  assert.equal(await preview.evaluate(c=>c.height),Number((await size()).split(' × ')[1]))
  await click('Crop')
  if(await page.locator('#more').isVisible())await page.click('#more')
  await click('Reset')
  assert.deepEqual(await inspect(page),[420,300,red,green,blue,yellow])
  page.once('dialog',async d=>{await d.accept()})
  await click('Delete')
  assert.ok(await page.locator('#applyProfile').isDisabled())
  assert.ok(await page.locator('#profileList').isHidden())
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  console.log('PASS',width,'px · exact Framed crops, profiles, mismatch, edges, undo and PNG corners')
}
