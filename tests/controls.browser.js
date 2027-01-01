import assert from 'node:assert/strict'
export async function checkControls(browser,host){
  const page=await browser.newPage({viewport:{width:1280,height:780}})
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const click=id=>page.locator('#'+id).click()
  await page.goto(host)
  await page.waitForSelector('#samples button')
  await click('sampleToggle')
  await page.waitForSelector('#samples',{state:'hidden'})
  await page.reload()
  await page.waitForSelector('#sampleToggle')
  assert.equal(await page.isVisible('#samples'),false)
  await click('sampleToggle')
  await click('help')
  assert.ok(await page.locator('#topics details').count()>=10)
  await click('guideHelp')
  for(const id of ['open','looks','intensity','exposure','effect-grain','before','export']){
    await page.waitForSelector('#'+id+':visible')
    await page.waitForSelector('.tourTarget')
    await click('tourNext')
  }
  assert.ok(!await page.isVisible('#coach'))
  for(const [panel,selector] of [['library','.categories'],['library','.prints'],['adjustments','#adjustments .dialStrip'],['effects','#effectDials .dialStrip'],['framed','#ratios']]){
    await page.click('[data-panel='+panel+']')
    await page.locator(selector).hover()
    const strip=page.locator(selector)
    const target=selector==='.prints'?page.locator('#neutral'):selector.includes('dialStrip')?strip.locator('button span').first():strip
    const box=await target.boundingBox()
    const arrow=await page.locator('.pageArrows button:last-child').boundingBox()
    assert.ok(Math.abs(arrow.y+arrow.height/2-box.y-box.height/2)<2,selector)
    await page.click('.pageArrows button:last-child')
    await page.waitForFunction(s=>document.querySelector(s).scrollLeft>5,selector)
    await page.click('.pageArrows button:first-child')
    await page.waitForFunction(s=>document.querySelector(s).scrollLeft<2,selector)
  }
  for(const width of [1280,390,320]){
    await page.setViewportSize({width,height:780})
    await page.waitForSelector('#cropMore')
    const heading=await page.locator('header h1').boundingBox()
    const phone=await page.locator('body').boundingBox()
    assert.ok(Math.abs(heading.x+heading.width/2-phone.x-phone.width/2)<1.5)
    for(let j=0;j<2;j++){
      assert.ok(await page.locator('#framed').evaluate(el=>el.scrollHeight<=el.clientHeight+1))
      await click('cropMore')
    }
  }
  await click('export')
  await page.selectOption('#exportFormat','jpeg')
  assert.ok(await page.isVisible('#qualityRow'))
  const pending=page.waitForEvent('download')
  await click('exportRun')
  assert.match((await pending).suggestedFilename(),/\.jpg$/)
  assert.deepEqual(errors,[])
  await page.close()
  console.log('PASS help, guide, sample toggle, paging arrows, logo, crop fit and JPEG dialog')
}
