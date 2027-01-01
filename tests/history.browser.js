import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { grade } from '../public/grade.js'
import looks from '../public/looks.json' with {type:'json'}

// Run on a fresh sample and leave it back at the original Riviera setting.
export async function checkHistory(page, width, pixel) {
  const undo = page.getByRole('button', {name: 'Undo', exact: true})
  const redo = page.getByRole('button', {name: 'Redo', exact: true})
  const slider = page.getByRole('slider', {name: 'Intensity'})
  const look = name => page.getByRole('button', {name, exact: true})
  const press = button => width < 600 ? button.tap() : button.click()
  const expectEdit = async (name, amount) => {
    assert.equal(await page.locator('#looks [aria-pressed=true]').textContent(), name)
    assert.equal(await slider.inputValue(), String(amount))
    assert.equal(await page.locator('#value').textContent(), amount + '%')
  }
  assert.equal(await undo.count(), 1, 'a labelled Undo button is required')
  assert.equal(await redo.count(), 1, 'a labelled Redo button is required')
  assert.ok(await undo.isDisabled() && await redo.isDisabled())
  for (const button of [undo,redo]) {
    const box = await button.boundingBox()
    assert.ok(box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width)
  }
  await press(look('Roma'))
  await expectEdit('Roma',100)
  // Deterministic 20-event drag ending at exactly 40%.
  await slider.evaluate(input => {
    for (let n=1; n<=20; n++) {
      input.value = String(80 - 2*n)
      input.dispatchEvent(new Event('input', {bubbles:true}))
    }
    input.dispatchEvent(new Event('change', {bubbles:true}))
  })
  await expectEdit('Roma',40)
  const roma40 = await pixel()
  await press(look('Apricot'))
  assert.notDeepEqual(await pixel(),roma40)
  await press(undo)
  await expectEdit('Roma',40)
  assert.deepEqual(await pixel(),roma40)
  await page.screenshot({path:'test-results/history-' + width + '.png',fullPage:true})
  await press(undo)
  await expectEdit('Roma',100)
  await press(redo)
  await expectEdit('Roma',40)
  await press(look('Roma'))
  assert.ok(await redo.isEnabled(), 'a no-op must preserve redo')
  if(width<600)await page.tap('#more')
  await press(look('Reset'))
  assert.ok(await slider.isDisabled() && await redo.isDisabled())
  await page.keyboard.press('Control+z')
  await expectEdit('Roma',40)
  await page.keyboard.press('Control+Shift+z')
  assert.ok(await slider.isDisabled())
  await page.keyboard.press('Meta+z')
  await expectEdit('Roma',40)
  await page.keyboard.press('Meta+Shift+z')
  assert.ok(await slider.isDisabled())
  await press(undo)
  // Exercise native range events in addition to the exact synthetic sequence.
  await slider.scrollIntoViewIfNeeded()
  const box = await slider.boundingBox()
  const y = box.y + box.height/2
  await page.mouse.move(box.x + box.width*.4, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width*.92, y, {steps:20})
  await page.mouse.up()
  assert.ok(Number(await slider.inputValue()) > 80)
  assert.ok(await redo.isDisabled())
  await press(undo)
  await expectEdit('Roma',40)
  await slider.press('ArrowRight')
  await expectEdit('Roma',41)
  await slider.press('Control+z')
  await expectEdit('Roma',40)

  const nativeUndo = await page.evaluate(() => {
    return ['input','textarea','div'].map(tag => {
      const field = document.createElement(tag)
      if (tag === 'div') field.contentEditable = 'true'
      document.body.append(field)
      field.focus()
      const event = new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true})
      const allowed = field.dispatchEvent(event)
      field.remove()
      return allowed
    })
  })
  assert.deepEqual(nativeUndo,[true,true,true])
  await expectEdit('Roma',40)
  await press(undo)
  await press(undo)
  await expectEdit('Riviera',80)
  assert.ok(await undo.isDisabled())
  console.log('PASS ',width,'px · history buttons, slider gestures, shortcuts, reset and branching')
}

// A tiny, opaque test strip avoids resampling, so the entire exported image
// must match the preview byte for byte, including the restored intensity.
export async function checkRestoredExport(page) {
  const pixels = [201,10,27,255, 9,110,203,255, 66,97,63,255]
  const encoded = await page.evaluate(values => {
    const canvas = document.createElement('canvas')
    canvas.width = 3
    canvas.height = 1
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(values),3,1),0,0)
    return canvas.toDataURL().split(',')[1]
  }, pixels)
  const file = {name:'strip.png',mimeType:'image/png',buffer:Buffer.from(encoded,'base64')}
  await page.locator('#file').setInputFiles(file)
  await page.getByText('3 × 1',{exact:true}).waitFor()
  assert.ok(await page.locator('#undo').isDisabled() && await page.locator('#redo').isDisabled())
  await page.getByRole('button',{name:'Roma'}).click()
  await page.locator('#intensity').fill('40')
  await page.getByRole('button',{name:'Apricot'}).click()
  await page.locator('#undo').click()
  const expected = grade(pixels,looks.find(item => item.name === 'Roma'),40)
  await page.waitForFunction(() => document.querySelector('#preview').width === 3)
  const preview = await page.locator('#preview').evaluate(async canvas => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return [...canvas.getContext('2d').getImageData(0,0,3,1).data]
  })
  assert.deepEqual(preview,[...expected])
  const download = page.waitForEvent('download')
  await page.locator('#export').click()
  await page.locator('#exportRun').click()
  const png = await readFile(await (await download).path())
  const result = await page.evaluate(async bytes => {
    const source = await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}))
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(source,0,0)
    return [source.width,source.height,...ctx.getImageData(0,0,3,1).data]
  },[...png])
  assert.deepEqual(result,[3,1,...preview])
  assert.ok(await page.locator('#redo').isEnabled(), 'saving must leave redo available')
}
