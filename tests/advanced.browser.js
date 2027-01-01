import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

export async function checkEffectsMasksProjects(page) {
  const fixture = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 120
    canvas.height = 80
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#804020'
    ctx.fillRect(0, 0, 120, 80)
    // Keep every channel above black so a multiplicative exposure change is measurable.
    ctx.fillStyle = '#c0b050'
    ctx.fillRect(30, 18, 18, 14)
    return canvas.toDataURL().split(',')[1]
  }), 'base64')

  await page.locator('#file').setInputFiles({name:'advanced.png',mimeType:'image/png',buffer:fixture})
  await page.waitForSelector('#export:enabled')
  await page.locator('[data-panel="library"]').click()
  await page.locator('#family').selectOption('All')
  await page.locator('#looks button').filter({hasText:/^Roma$/}).click()
  await page.locator('[data-panel="effects"]').click()
  await page.locator('#effectPreset').selectOption('Fine 35')
  await page.locator('#effectSeed').fill('123')
  await page.locator('#effectSeed').dispatchEvent('change')

  const pixelAt = (selector,x,y) => page.locator(selector).evaluate((canvas,point) =>
    Array.from(canvas.getContext('2d').getImageData(point.x,point.y,1,1).data),{x,y})
  const waitForPreview = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  await page.locator('[data-panel="masks"]').click()
  await page.locator('#maskExposure').fill('60')
  await page.locator('#maskExposure').dispatchEvent('input')
  await page.locator('#maskOpacity').fill('100')
  await page.locator('#maskOpacity').dispatchEvent('input')
  const mask = page.locator('#maskCanvas')
  const overlay = mask
  const box = await mask.boundingBox()
    await page.mouse.move(box.x + box.width * .25, box.y + box.height * .3)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * .35, box.y + box.height * .3, {steps:8})
  await page.mouse.up()
  const maskOverlay = () => mask.evaluate(canvas => {
    const data = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
    let hash = 2166136261
    let painted = 0
    for (const value of data) {
      hash = Math.imul(hash ^ value, 16777619)
      if (value) painted++
    }
    return {hash:hash>>>0,painted}
  })
  const alphaAt = (x,y) => overlay.evaluate((canvas,point) =>
    canvas.getContext('2d').getImageData(Math.floor(point.x*canvas.width),Math.floor(point.y*canvas.height),1,1).data[3],{x,y})
  const paintStroke = async (x1,y1,x2,y2) => {
    const box = await overlay.boundingBox()
    await page.mouse.move(box.x+box.width*x1,box.y+box.height*y1)
    await page.mouse.down()
    await page.mouse.move(box.x+box.width*x2,box.y+box.height*y2,{steps:8})
    await page.mouse.up()
  }
  const setInset = async (edge,value) => {
    const input=page.locator('#inset-'+edge)
    await input.fill(String(value))
    await input.dispatchEvent('change')
  }
  const exportSamples = async () => {
    const pending=page.waitForEvent('download')
    await page.locator('#export').click()
    await page.locator('#exportRun').click()
    const file=await pending
    const png=await readFile(await file.path())
    return page.evaluate(async encoded => {
      const photo=await createImageBitmap(new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))]))
      const canvas=document.createElement('canvas')
      canvas.width=photo.width
      canvas.height=photo.height
      const ctx=canvas.getContext('2d')
      ctx.drawImage(photo,0,0)
      const read=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data)
      const result={
        width:photo.width,height:photo.height,
        center:read(Math.floor(photo.width/2),Math.floor(photo.height/2)),
        corner:read(2,2),marker:read(56,24),untouched:read(20,88)
      }
      photo.close()
      return result
    },png.toString('base64'))
  }
  const importSettings = async (settings,name) => {
    await page.locator('#projectButton').click()
    await page.locator('#settingsImport').evaluate(button=>button.click())
    await page.locator('#settingsFile').setInputFiles({
      name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(settings))
    })
    await page.getByText('Imported settings.',{exact:true}).waitFor()
    await page.locator('#projectDialog').evaluate(dialog=>dialog.close())
  }
  const exportSettings = async () => {
    await page.locator('#projectButton').click()
    const pending=page.waitForEvent('download')
    await page.locator('#settingsExport').click()
    const file=await pending
    const settings=JSON.parse(await readFile(await file.path(),'utf8'))
    await page.locator('#projectDialog').evaluate(dialog=>dialog.close())
    return settings
  }
  const reopenProject = async name => {
    await page.locator('#projectButton').click()
    await page.locator('#projectList').selectOption({label:name})
    await page.locator('#projectOpen').click()
    await page.getByText(new RegExp('Reopened '+name)).waitFor()
    await page.locator('#projectDialog').evaluate(dialog=>dialog.close())
  }

  // The first stroke is already committed. Establish an unmasked frame
  // explicitly, independent of whether requestAnimationFrame has fired.
  await page.locator('#maskClear').click()
  await waitForPreview()
  const unmaskedSourcePixel=await pixelAt('#preview',36,24)
  await page.locator('[data-panel="masks"]').click()
  await page.locator('#maskExposure').fill('60')
  await page.locator('#maskExposure').dispatchEvent('input')
  await page.locator('#maskOpacity').fill('100')
  await page.locator('#maskOpacity').dispatchEvent('input')
  await paintStroke(.25,.3,.35,.3)
  const originalOverlay=await maskOverlay()
  assert.ok(originalOverlay.painted>0,'committed brush strokes should remain visible')
  assert.ok(await alphaAt(.3,.3)>0,'off-centre fiducial stroke should be visible before geometry changes')
  await page.waitForFunction(({blue})=>
    document.querySelector('#preview').getContext('2d').getImageData(36,24,1,1).data[2]>blue,
    {blue:unmaskedSourcePixel[2]})

  await page.locator('[data-panel="framed"]').click()
  await page.locator('#rotate').click()
  await page.waitForFunction(()=>document.querySelector('#size').textContent==='80 × 120')
  await page.locator('[data-panel="masks"]').click()
  assert.ok(await alphaAt(.7,.3)>0,'mask overlay should follow clockwise rotation')
  const simpleRotationOverlay=await maskOverlay()
  await page.locator('#undo').click()
  await page.waitForFunction(()=>document.querySelector('#size').textContent==='120 × 80')
  assert.ok(await alphaAt(.3,.3)>0,'undo should restore the original mask coordinates')
  await page.locator('#redo').click()
  await page.waitForFunction(()=>document.querySelector('#size').textContent==='80 × 120')
  assert.deepEqual(await maskOverlay(),simpleRotationOverlay,'redo should restore the clockwise mask overlay')
  await page.locator('#undo').click()
  await page.waitForFunction(()=>document.querySelector('#size').textContent==='120 × 80')

  await page.locator('[data-panel="framed"]').click()
  await setInset('left',10)
  await setInset('top',10)
  await page.locator('#rotate').click()
  await page.waitForFunction(()=>document.querySelector('#size').textContent==='72 × 108')
  await page.locator('[data-panel="masks"]').click()
  assert.ok(await alphaAt(.78,.22)>0,'mask overlay should follow crop and clockwise rotation')
  assert.equal(await alphaAt(.3,.3),0,'mask overlay should leave its former view location')
  const rotatedOverlay=await maskOverlay()
  await waitForPreview()
  const maskedPreview=await pixelAt('#preview',56,24)

  await page.locator('#undo').click()
  await page.waitForFunction(()=>document.querySelector('#size').textContent==='108 × 72')
  assert.ok(await alphaAt(.22,.22)>0,'undo should restore the pre-rotation mask coordinates')
  assert.equal(await alphaAt(.78,.22),0)
  await page.locator('#redo').click()
  await page.waitForFunction(()=>document.querySelector('#size').textContent==='72 × 108')
  assert.deepEqual(await maskOverlay(),rotatedOverlay,'redo should restore the rotated overlay')

  await page.locator('#projectButton').click()
  await page.locator('#projectName').fill('QA Film Mask Rotation')
  await page.locator('#projectSave').click()
  await page.getByText('Saved locally.',{exact:true}).waitFor()
  await page.locator('#projectDialog').evaluate(dialog=>dialog.close())
  const maskedExport=await exportSamples()
  assert.deepEqual([maskedExport.width,maskedExport.height],[72,108])
  assert.notDeepEqual(maskedExport.center,maskedExport.corner)

  await page.reload()
  await page.waitForSelector('#export:enabled')
  await page.locator('#file').setInputFiles({name:'advanced.png',mimeType:'image/png',buffer:fixture})
  await page.waitForSelector('#export:enabled')
  await reopenProject('QA Film Mask Rotation')
  await page.waitForFunction(()=>document.querySelector('#size').textContent==='72 × 108')
  assert.equal(await page.locator('#effectPreset').inputValue(),'Fine 35')
  assert.equal(await page.locator('#effectSeed').inputValue(),'123')
  assert.equal(await page.locator('#maskExposure').inputValue(),'60')
  await page.locator('[data-panel="masks"]').click()
  assert.deepEqual(await maskOverlay(),rotatedOverlay,'reopened project should restore the transformed mask')
  assert.deepEqual(await pixelAt('#preview',56,24),maskedPreview,'reopened preview should keep the mask on the fiducial')
  assert.deepEqual(await exportSamples(),maskedExport,'reopened full-resolution export should retain masked and unmasked positions')
  const settings=await exportSettings()
  assert.equal(settings.look,'Roma')
  assert.equal(settings.effects.seed,123)
  assert.equal(settings.masks[0].exposure,60)
  assert.equal(settings.masks[0].coordinateSpace,'source')
  assert.equal(settings.crop.turns,1)

  const noMaskSettings={...settings}
  delete noMaskSettings.masks
  await importSettings(noMaskSettings,'unmasked.json')
  await waitForPreview()
  const unmaskedPreview=await pixelAt('#preview',56,24)
  const unmaskedExport=await exportSamples()
  assert.ok(maskedPreview[2]>unmaskedPreview[2],'preview mask should brighten the transformed fiducial')
  assert.ok(maskedExport.marker[2]>unmaskedExport.marker[2],'export mask should brighten the transformed fiducial')
  assert.deepEqual(maskedExport.untouched,unmaskedExport.untouched,'mask should not alter the off-stroke export pixel')
  await reopenProject('QA Film Mask Rotation')
  await page.locator('[data-panel="masks"]').click()
  assert.deepEqual(await maskOverlay(),rotatedOverlay,'local reopen should restore the source-anchored overlay')
  await importSettings(settings,'roundtrip.json')
  assert.deepEqual(await maskOverlay(),rotatedOverlay,'portable settings should preserve source coordinates')

  const legacySettings={
    version:1,look:'Roma',amount:75,
    masks:[{kind:'brush',visible:true,inverted:false,opacity:100,exposure:60,
      strokes:[{points:[{x:.25,y:.3},{x:.35,y:.3}]}]}]
  }
  await importSettings(legacySettings,'legacy.json')
  await page.locator('[data-panel="masks"]').click()
  assert.ok(await alphaAt(.3,.3)>0,'legacy mask should retain its old view position on import')
  await page.locator('#projectButton').click()
  await page.locator('#projectName').fill('QA Legacy Mask')
  await page.locator('#projectSave').click()
  await page.getByText('Saved locally.',{exact:true}).waitFor()
  await page.locator('#projectDialog').evaluate(dialog=>dialog.close())
  await page.reload()
  await page.waitForSelector('#export:enabled')
  await page.locator('#file').setInputFiles({name:'advanced.png',mimeType:'image/png',buffer:fixture})
  await page.waitForSelector('#export:enabled')
  await reopenProject('QA Legacy Mask')
  await page.locator('[data-panel="masks"]').click()
  assert.ok(await alphaAt(.3,.3)>0,'reopened legacy project should retain its original view position')
  await paintStroke(.6,.65,.65,.65)
  const migratedSettings=await exportSettings()
  assert.equal(migratedSettings.masks[0].coordinateSpace,'source','painting should anchor an existing legacy layer first')
  assert.deepEqual(migratedSettings.masks[0].strokes[0].points[0],{x:.25,y:.3})
  await page.locator('[data-panel="framed"]').click()
  await setInset('left',10)
  await setInset('top',10)
  await page.locator('#rotate').click()
  await page.waitForFunction(()=>document.querySelector('#size').textContent==='72 × 108')
  await page.locator('[data-panel="masks"]').click()
  assert.ok(await alphaAt(.78,.22)>0,'legacy stroke should anchor to the photo before crop changes')
  assert.ok(await alphaAt(.39,.56)>0,'new stroke on the legacy layer should follow the same transform')

  await page.locator('[data-panel="library"]').click()
  await page.locator('#family').selectOption('All')
  await page.locator('#looks button').filter({hasText:/^Roma$/}).click()
  await page.locator('#reset').click()
  await page.locator('#projectButton').click()
  await page.locator('#settingsImport').evaluate(button=>button.click())
  await page.locator('#settingsFile').setInputFiles({
    name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"version":1,"amount":999}')
  })
  await page.getByText(/Invalid LumaRoll settings file/).waitFor()
  await page.locator('#projectDialog').evaluate(dialog=>dialog.close())

  console.log('PASS film effects, source-anchored masks, rounded crop/rotation, pixels, undo/redo, projects, portable and legacy settings')
}
