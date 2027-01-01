import assert from 'node:assert/strict'

// Chromium touch events exercise pointer capture and touch-action, which
// Playwright mouse drags and individual taps alone do not cover.
export async function checkCropTouch(page){
  const cd=await page.context().newCDPSession(page)
  const input=(type,x,y)=>cd.send('Input.dispatchTouchEvent',{type,
    touchPoints:x===undefined?[]:[{x,y,id:1,radiusX:3,radiusY:3}]})
  const tap=id=>page.locator('#'+id).tap()
  const start=page.viewportSize()
  const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  try{
    await page.locator('[data-panel=framed]').tap()
    for(const {width,height} of [start,{width:844,height:390},{width:320,height:568}]){
      await page.setViewportSize({width,height})
      await settle()
      for(const edge of ['top','left','bottom','right']){
        const rect=await page.locator('#cropLayer').boundingBox()
        const horizontal=edge==='top'||edge==='bottom'
        const dir=edge==='top'||edge==='left'?1:-1
        const x=rect.x+(horizontal?rect.width/2:dir===1?5:rect.width-5)
        const y=rect.y+(!horizontal?rect.height/2:dir===1?5:rect.height-5)
        const target=await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.dataset.edge,[x,y])
        assert.equal(target,edge)
        await input('touchStart',x,y)
        for(let step=1;step<=6;step++){
          const offset=dir*step/30
          await input('touchMove',x+(horizontal?0:rect.width*offset),y+(horizontal?rect.height*offset:0))
        }
        // Settle at the chosen edge before lifting. Chromium treats an
        // immediate release at swipe velocity as a fling and eats the next tap.
        await page.waitForTimeout(160)
        await input('touchEnd')
        await settle()
        const value=Number(await page.locator('#inset-'+edge).inputValue())
        assert.ok(Math.abs(value-20)<2,edge+' '+width+' got '+value)
        await tap('undo')
        assert.equal(await page.locator('#inset-'+edge).inputValue(),'0')
        assert.equal(await page.locator('#size').textContent(),'1122 × 1402')
      }
      const scroll=await page.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight])
      assert.deepEqual(scroll,[width,height])
    }
    console.log('PASS touch drags on four edges in portrait, landscape and compact layouts')
  } finally {
    await cd.detach()
    await page.setViewportSize(start)
  }
}

export async function checkProfiles(page){
  const storage='lumaroll.crop.v1'
  const loc=id=>page.locator('#'+id)
  const crop=async p=>{
    await p.waitForSelector('#export:enabled')
    await p.locator('[data-panel=framed]').click()
  }
  const entry=async (id,text)=>{
    if(await loc('cropMore').getAttribute('aria-expanded')==='false')await loc('cropMore').click()
    await loc(id).fill(text)
    await loc(id).press('Enter')
  }
  const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storage)
  await crop(page)
  await entry('inset-top','12.5')
  await entry('profileName',' Travel ')
  assert.equal((await read())[0].name,'Travel')
  await entry('inset-top','25')
  page.once('dialog',d=>d.dismiss())
  await entry('profileName','travel')
  assert.equal((await read())[0].crop.top,.125)
  page.once('dialog',d=>d.accept())
  await entry('profileName','TRAVEL')
  assert.equal((await read()).length,1)
  assert.equal((await read())[0].crop.top,.25)
  const second=await page.context().newPage()
  try{
    await second.goto(page.url())
    await crop(second)
    await second.locator('#rotate').click()
    await second.click('#cropMore')
    await second.locator('#profileName').fill('Framed')
    await second.locator('#saveProfile').click()
    await page.waitForFunction(()=>document.querySelector('#profileList').length===2)
    assert.equal(await loc('profileList').inputValue(),'TRAVEL')
    await entry('profileName','Archive')
    await second.waitForFunction(()=>document.querySelector('#profileList').length===3)
    assert.deepEqual((await read()).map(p=>p.name),['TRAVEL','Framed','Archive'])
  }finally{await second.close()}
  // Only the profile metadata should be stored, never image data or file names.
  for(const p of await read())assert.deepEqual(Object.keys(p).sort(),['crop','name','ratio'])
  await page.evaluate(key=>localStorage.setItem(key,'broken'),storage)
  await page.reload()
  await crop(page)
  await loc('rotate').click()
  await loc('cropMore').click()
  await loc('saveProfile').click()
  assert.match(await loc('profileNote').textContent(),/unavailable/)
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),storage),'broken')
  await page.evaluate(key=>localStorage.removeItem(key),storage)
  await page.reload()
  await crop(page)
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Storage full','QuotaExceededError')}})
  await loc('rotate').click()
  await loc('cropMore').click()
  await loc('saveProfile').click()
  assert.match(await loc('profileNote').textContent(),/Could not save/)
  assert.equal(await loc('size').textContent(),'1402 × 1122')
  assert.equal(await read(),null)
  console.log('PASS profile overwrite, cancel, multi-tab sync, invalid data and blocked writes')
}
