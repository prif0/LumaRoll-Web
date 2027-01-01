import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
export async function checkSmart(page,width,pixel) {
  const click = name => page.getByRole('button',{name,exact:true}).click()
  const values = () => page.locator('#adjustments input').evaluateAll(nodes=>nodes.map(n=>n.valueAsNumber))
  const start = await pixel()
  if(await page.locator('#workspace').isVisible())await page.click('#workspace')
  await click('Smart')
  await click('Auto')
  const base=await values()
  assert.equal(base.length,19)
  assert.ok(base.some(x=>x!==0))
  await click('Undo')
  assert.deepEqual(await values(),Array(19).fill(0))
  assert.deepEqual(await pixel(),start)
  await click('Redo')
  await click('Low light')
  await click('Lighter')
  await click('Bold')
  await page.locator('#strength').fill('50')
  const low=await values()
  assert.ok(low[0]>base[0] || low[7]>base[7])
  assert.notDeepEqual(await pixel(),start)
  await page.screenshot({path:'test-results/smart-'+width+'.png',fullPage:true})
  await click('Adjust')
  if(width<600)await page.click('#choose-warmth')
  await page.locator('#warmth').fill('26')
  if(await page.locator('#workspace').isVisible())await page.click('#workspace')
  await click('Smart')
  await click('Soft')
  assert.equal((await values())[10],26)
  await page.locator('#strength').fill('0')
  assert.deepEqual(await values(),Array.from({length:19},(_,i)=>i===10?26:0))
  await click('Adjust')
  await page.screenshot({path:'test-results/adjust-'+width+'.png',fullPage:true})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  await click('Reset warmth')
  assert.deepEqual(await pixel(),start)
  await click('Undo')
  assert.equal((await values())[10],26)
  if(await page.locator('#more').isVisible())await page.click('#more')
  await click('Reset')
  assert.deepEqual(await values(),Array(19).fill(0))
  if(width===1366) await checkRecovery(page,click)
  console.log('PASS ',width,'px · Auto, Low light, Smart strength, manual overrides, per-dial reset and history')
}

async function checkRecovery(page,click) {
  const fixture='reference/fixtures/astronaut.png'
  const input=await readFile(existsSync(fixture)?fixture:'public/amalfi.png')
  const dim=await page.evaluate(async data=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=384
    const ctx=canvas.getContext('2d')
    ctx.drawImage(image,0,0,384,384)
    const pixels=ctx.getImageData(0,0,384,384)
    for(let i=0;i<pixels.data.length;i++) if(i%4!==3) pixels.data[i]*=.28
    ctx.putImageData(pixels,0,0)
    // Known highlights at the edge of the deliberately darkened image.
    ctx.fillStyle='rgb(225 225 225)'
    ctx.fillRect(0,0,15,15)
    ctx.fillStyle='rgb(245 245 245)'
    ctx.fillRect(15,0,15,15)
    return canvas.toDataURL().split(',')[1]
  },input.toString('base64'))
  await page.locator('#file').setInputFiles({name:'dark.png',mimeType:'image/png',buffer:Buffer.from(dim,'base64')})
  await page.getByText('384 × 384').waitFor()
  if(await page.locator('#workspace').isVisible())await page.click('#workspace')
  await click('Smart')
  await click('Low light')
  const download=page.waitForEvent('download')
  await click('Export')
  await page.locator('#exportRun').click()
  const png=await readFile(await (await download).path())
  const metrics=await page.evaluate(async encoded=>{
    const image=await createImageBitmap(new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))]))
    const c=document.createElement('canvas')
    c.width=c.height=384
    const ctx=c.getContext('2d')
    ctx.drawImage(image,0,0)
    const data=ctx.getImageData(0,0,384,384).data
    const shown=document.querySelector('#preview').getContext('2d').getImageData(0,0,384,384).data
    const mean=data.reduce((sum,x,i)=>sum+(i%4===3?0:x),0)/(384*384*3)
    return {width:image.width,mean,lo:data[0],hi:data[80],same:shown.every((v,i)=>data[i]===v)}
  },png.toString('base64'))
  console.log('Low light PNG',metrics)
  assert.equal(metrics.width,384)
  assert.ok(metrics.same && metrics.lo<metrics.hi && metrics.hi<255)
  assert.ok(metrics.mean>50)
}

