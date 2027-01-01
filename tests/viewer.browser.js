import assert from 'node:assert/strict'
export async function checkViewer(browser,host){
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.setDefaultTimeout(9000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(host)
  await page.waitForSelector('#samples button')
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('#samples img')).every(img=>img.naturalWidth))
  assert.equal(await page.locator('.mode-options,#editorMode').count(),0)
  await page.screenshot({path:'test-results/desktop-viewer.png'})
  for(const [width,height] of [[1440,900],[1920,1200],[1280,720],[800,1100],[1024,540]]){
    await page.setViewportSize({width,height})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const box=await page.locator('body').boundingBox()
    const rail=await page.locator('#sampleRail').boundingBox()
    assert.ok(Math.abs(box.height-Math.min(height-20,(width-190)*852/393))<2)
    assert.ok(box.y>=9 && box.y+box.height<=height-9)
    assert.ok(Math.abs(box.width/box.height-393/852)<.002)
    assert.ok(rail.x+rail.width<=box.x+1 && box.x+box.width<=width+1)
    await page.click('#workspace')
    await page.locator('#drawer').evaluate(d=>Promise.all(d.getAnimations().map(a=>a.finished)))
    const drawer=await page.locator('#drawer').boundingBox()
    assert.ok(Math.abs(box.x-drawer.x)<2,JSON.stringify(drawer))
    await page.keyboard.press('Escape')
  }
  await page.setViewportSize({width:1366,height:768})
  for(const title of ['Dark','Bright','Portrait','Warm','Detail','Normal']){
    const button=page.locator('#samples button').getByText(title,{exact:true})
    await button.click()
    await page.waitForFunction(t=>document.querySelector('#samples [aria-pressed=true]')?.textContent===t,title)
    await page.waitForSelector('#export:enabled')
  }
  await page.click('#viewSwitch')
  await page.waitForSelector('#sampleRail',{state:'hidden'})
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS viewer sizing, drawer, sample inputs and desktop toggle')
}
