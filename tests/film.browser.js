import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

export async function checkFilm(page){
  const click=id=>page.locator('#'+id).click()
  const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const shot=async name=>{await wait();await page.screenshot({path:'test-results/'+name+'.png'})}
  const preview=()=>page.locator('#preview').evaluate(c=>c.toDataURL())
  const before=await preview()
  await click('viewSwitch')
  await page.waitForSelector('#workspace')
  assert.equal(await page.evaluate(()=>document.body.clientWidth),393)
  await shot('viewer')
  await page.click('[data-panel=effects]')
  for(const key of ['scratches','halation','leak','prism','pixelate','paper','blinds','scanlines','dust','grain']){
    await click('choose-effect-'+key)
    const field=page.locator('#effect-'+key)
    await field.fill('100')
    await wait()
    assert.ok(await preview()!==before,key+' must change the photo')
    if(['scratches','halation','leak'].includes(key))await shot(key)
    await click('undo')
    await wait()
    assert.ok(await preview()===before,key+' undo must restore the original pixels')
  }
  await page.selectOption('#effectPreset','Sun flare')
  await wait()
  const edited=await preview()
  await click('viewSwitch')
  await wait()
  assert.ok(await preview()===edited,'switch should retain the render')
  assert.equal(await page.locator('#effect-leak').inputValue(),'44')
  await click('undo')
  await wait()
  assert.ok(await preview()===before)
  // The fixture is larger than one export strip but smaller than the preview cap.
  const photo=await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=800;c.height=1000
    const ctx=c.getContext('2d')
    ctx.fillStyle='#181818';ctx.fillRect(0,0,800,1000)
    ctx.fillStyle='white';ctx.fillRect(220,310,300,36)
    return c.toDataURL().split(',')[1]
  })
  await page.locator('#file').setInputFiles({name:'strip.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')})
  await page.getByText('strip.png',{exact:true}).waitFor()
  for(const key of ['halation','leak','dust','scratches','prism','grain','pixelate'])await page.locator('#effect-'+key).fill('72')
  await wait()
  const pending=page.waitForEvent('download')
  await click('export')
  await page.locator('#exportRun').click()
  const data=await readFile(await (await pending).path())
  const diff=await page.evaluate(async encoded=>{
    const img=await createImageBitmap(new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))]))
    const canvas=document.createElement('canvas')
    canvas.width=img.width;canvas.height=img.height
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0)
    const exported=ctx.getImageData(0,0,img.width,img.height).data
    const shown=document.querySelector('#preview').getContext('2d').getImageData(0,0,img.width,img.height).data
    return exported.reduce((n,x,i)=>n+Number(x!==shown[i]),0)
  },data.toString('base64'))
  assert.equal(diff,0,'export should equal the preview across every strip boundary')
  await page.click('[data-panel=design]')
  const templates=await page.locator('#design-layout option').allTextContents()
  assert.equal(templates.length,21)
  const prints=new Set()
  for(const name of templates){
    await page.selectOption('#design-layout',name)
    await wait()
    prints.add(await page.locator('#preview').evaluate(c=>{
      const small=document.createElement('canvas')
      small.width=80;small.height=100
      small.getContext('2d').drawImage(c,0,0,80,100)
      return small.toDataURL()
    }))
  }
  assert.equal(prints.size,templates.length)
  await click('viewSwitch')
  await click('workspace')
  await page.click('[data-panel=design]')
  await page.fill('#design-text','Amalfi')
  await page.locator('#design-text').blur()
  await shot('studio')
  await click('undo')
  assert.equal(await page.inputValue('#design-text'),'')
  await click('redo')
  assert.equal(await page.inputValue('#design-text'),'Amalfi')
  await page.click('[data-panel=adjustments]')
  assert.equal(await page.locator('#adjustments .dialStrip button').count(),19)
  await click('fix')
  await page.getByRole('button',{name:'Golden light'}).click()
  assert.equal(await page.inputValue('#warmth'),'23')
  assert.equal(await page.inputValue('#tint'),'3')
  await click('fix')
  await click('pickBalance')
  const tapSample=async color=>{
    await page.locator('#preview').evaluate((c,color)=>{
      const ctx=c.getContext('2d')
      ctx.fillStyle=color
      ctx.fillRect(c.width/2-20,c.height/2-20,40,40)
    },color)
    await click('preview')
  }
  await tapSample('#ff0000')
  assert.equal(await page.textContent('#balanceHint'),'Try a neutral midtone')
  await tapSample('#787364')
  assert.equal(await page.inputValue('#warmth'),'4')
  assert.equal(await page.inputValue('#tint'),'13')
  await click('undo')
  assert.equal(await page.inputValue('#warmth'),'23')
  assert.equal(await page.inputValue('#tint'),'3')
  await click('viewSwitch')
  console.log('PASS 21 templates, captions, history, 19 adjustment controls and Quick fix')
  console.log('PASS desktop switch, 10 film dials, undo, full-frame and strip equivalence')
}
