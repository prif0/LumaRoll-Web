import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { crc32 } from 'node:zlib'

export async function checkBatch(page, width = 1366) {
  const get = id => page.locator('#' + id)
  const click = async id => { if(id==='openBatch' && width<600)await get('workspace').click(); await get(id).click() }
  const fixture = async (width, height) => Buffer.from(await page.evaluate(({width,height}) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#c04080'
    ctx.fillRect(0, 6, width, height - 12)
    const encoded = canvas.toDataURL().split(',')[1]
    canvas.width = canvas.height = 0
    return encoded
  }, {width,height}), 'base64')
  const portrait = await fixture(60, 90)
  const landscape = await fixture(91, 63)
  await get('file').setInputFiles([
    {name: 'same.png', mimeType: 'image/png', buffer: portrait},
    {name: 'same.png', mimeType: 'image/png', buffer: landscape},
    {name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('invalid')}
  ])
  await page.waitForFunction(() => document.querySelector('#message').textContent.includes('Skipped 1'))
  if(width<600)await page.locator('.categories button').first().click(); else await get('family').selectOption('All')
  await page.locator('#looks button').filter({hasText: /^Ink$/}).click()
  await click('openBatch')
  assert.equal(await get('batchCount').textContent(), '2 of 2 selected')
  await click('batchCopy')
  await get('batchName').fill('Mono')
  await click('batchSave')
  await get('batchScope').selectOption('look')
  await get('batchList').locator('input').first().uncheck()
  await click('batchPaste')
  await get('batchList').getByRole('button').nth(1).click()
  await page.waitForFunction(() => document.querySelector('#size').textContent === '91 × 63')
  assert.equal(await page.locator('#looks [aria-pressed=true]').textContent(), 'Ink')
  await click('undo')
  assert.equal(await get('original').getAttribute('aria-pressed'), 'true')
  await click('openBatch')
  await click('batchApply')
  await click('batchAll')
  await click('batchFrame')
  await page.waitForFunction(() => document.querySelector('#batchStatus').textContent.includes('Cropped 2'))
  await page.evaluate(() => {
    const button = document.querySelector('#batchExport')
    button.click()
    document.querySelector('#batchCancel').click()
  })
  await page.waitForFunction(() => document.querySelector('#batchStatus').textContent === 'Cancelled.')
  const download = page.waitForEvent('download')
  await click('batchExport')
  const file = await download
  assert.equal(file.suggestedFilename(), 'LumaRoll-Photos.zip')
  const zip = await readFile(await file.path())
  const end = zip.length - 22
  assert.equal(zip.readUInt32LE(end), 0x06054b50)
  assert.equal(zip.readUInt16LE(end + 10), 2)
  let central = zip.readUInt32LE(end + 16)
  for (const [index, expected] of [
    ['same-LumaRoll.png', 60, 78],
    ['same-LumaRoll-2.png', 91, 51]
  ].entries()) {
    const [name, width, height] = expected
    assert.equal(zip.readUInt32LE(central), 0x02014b50)
    assert.equal(zip.readUInt16LE(central + 10), 0)
    const size = zip.readUInt32LE(central + 24)
    const nameLength = zip.readUInt16LE(central + 28)
    assert.equal(zip.toString('utf8', central + 46, central + 46 + nameLength), name)
    const local = zip.readUInt32LE(central + 42)
    assert.equal(zip.readUInt32LE(local), 0x04034b50)
    const dataStart = local + 30 + nameLength
    const png = zip.subarray(dataStart, dataStart + size)
    assert.equal(crc32(png), zip.readUInt32LE(central + 16))
    const decoded = await page.evaluate(async encoded => {
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
      const photo = await createImageBitmap(new Blob([bytes], {type:'image/png'}))
      const canvas = document.createElement('canvas')
      canvas.width = photo.width
      canvas.height = photo.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(photo, 0, 0)
      photo.close()
      return [canvas.width, canvas.height, ...ctx.getImageData(0, 0, 1, 1).data]
    }, png.toString('base64'))
    assert.deepEqual(decoded.slice(0,2), [width,height], 'photo ' + index)
    assert.equal(decoded[2], decoded[3])
    assert.equal(decoded[2], decoded[4])
    central += 46 + nameLength
  }
  assert.equal(central, end)
  const overflow = await get('batch').evaluate(el => el.scrollWidth > el.clientWidth)
  assert.equal(overflow, false)
  console.log('PASS batch subset, profile, undo, cancellation, ZIP order, CRCs, dimensions and pixels')

  if (width === 1366) {
    await page.reload()
    await page.waitForSelector('#export:enabled')
    const inputs = Array.from({length:100}, (_, index) => ({
      name: `batch-${String(index + 1).padStart(3,'0')}.png`,
      mimeType: 'image/png',
      buffer: index % 2 ? portrait : landscape
    }))
    await page.locator('#file').setInputFiles(inputs)
    await page.getByText('100 photos',{exact:false}).waitFor().catch(() => {})
    await page.waitForFunction(() => document.querySelector('#openBatch').hidden === false)
    await click('openBatch')
    assert.equal(await get('batchCount').textContent(), '100 of 100 selected')
    const download = page.waitForEvent('download')
    await click('batchExport')
    const file = await download
    const zip = await readFile(await file.path())
    const end = zip.length - 22
    assert.equal(zip.readUInt32LE(end), 0x06054b50)
    assert.equal(zip.readUInt16LE(end + 10), 100)
    assert.equal(zip.readUInt16LE(end + 8), 100)
    assert.equal(await get('batchStatus').textContent(), 'Exported 100 photos.')
    console.log('PASS 100-input mixed-aspect batch and 100-entry ZIP')

    await page.reload()
    await page.waitForSelector('#export:enabled')
    const large = await fixture(4032, 3024)
    await get('file').setInputFiles([
      {name:'large-one.png',mimeType:'image/png',buffer:large},
      {name:'large-two.png',mimeType:'image/png',buffer:large}
    ])
    await page.waitForFunction(() => document.querySelector('#openBatch').hidden === false)
    await click('openBatch')
    const lifecycle = await page.evaluate(() => {
      window.qaVisibilityChanges = []
      document.addEventListener('visibilitychange', () => window.qaVisibilityChanges.push(document.visibilityState))
      window.qaExportActive = false
      const progress = document.querySelector('#batchProgress')
      new MutationObserver(() => {
        if (!progress.hidden) window.qaExportActive = true
      }).observe(progress, {attributes:true,attributeFilter:['hidden']})
      return document.visibilityState
    })
    assert.equal(lifecycle, 'visible')
    const largeDownload = page.waitForEvent('download')
    const started = performance.now()
    await click('batchExport')
    const background = await page.context().newPage()
    try {
      await background.goto('about:blank')
      await background.bringToFront()
      assert.equal(await get('batchProgress').isVisible(), true, 'export should still be active after the real tab switch')
      assert.match(await get('batchStatus').textContent(), /^[12] of 2/)
      assert.equal(await page.evaluate(() => window.qaExportActive), true, 'the export must have entered its active state')
      const actualState = await page.evaluate(() => document.visibilityState)
      const actualEvents = await page.evaluate(() => window.qaVisibilityChanges.slice())
      if (actualState === 'hidden') {
        console.log('PASS real Chromium page lifecycle reported hidden during active batch export')
      } else {
        assert.equal(actualState, 'visible')
        console.log('NOTE real tab activation attempted; this Chromium run kept the background page visibilityState=visible')
        await page.evaluate(() => {
          Object.defineProperty(document, 'visibilityState', {configurable:true,value:'hidden'})
          document.dispatchEvent(new Event('visibilitychange'))
          Object.defineProperty(document, 'visibilityState', {configurable:true,value:'visible'})
          document.dispatchEvent(new Event('visibilitychange'))
          delete document.visibilityState
        })
        assert.ok(await page.evaluate(() => window.qaVisibilityChanges.includes('hidden') &&
          window.qaVisibilityChanges.includes('visible')), 'simulated visibility events should be separately observable')
        console.log('PASS simulated visibility events during active export (not evidence of real background suspension)')
      }
      if (actualState === 'hidden') assert.ok(actualEvents.includes('hidden'))
      await page.waitForFunction(() => document.querySelector('#batchStatus').textContent === 'Exported 2 photos.')
      await background.close()
      await page.bringToFront()
      assert.equal(await page.evaluate(() => document.visibilityState), 'visible')
      const file = await largeDownload
      assert.equal(file.suggestedFilename(), 'LumaRoll-Photos.zip')
      const zip = await readFile(await file.path())
      const end = zip.length - 22
      assert.equal(zip.readUInt32LE(end), 0x06054b50)
      assert.equal(zip.readUInt16LE(end + 10), 2)
      assert.equal(zip.readUInt16LE(end + 8), 2)
      let central = zip.readUInt32LE(end + 16)
      for (const name of ['large-one-LumaRoll.png','large-two-LumaRoll.png']) {
        assert.equal(zip.readUInt32LE(central), 0x02014b50)
        assert.equal(zip.readUInt16LE(central + 10), 0)
        const size = zip.readUInt32LE(central + 24)
        const nameLength = zip.readUInt16LE(central + 28)
        assert.equal(zip.toString('utf8', central + 46, central + 46 + nameLength), name)
        const local = zip.readUInt32LE(central + 42)
        assert.equal(zip.readUInt32LE(local), 0x04034b50)
        const localNameLength = zip.readUInt16LE(local + 26)
        const localExtraLength = zip.readUInt16LE(local + 28)
        const dataStart = local + 30 + localNameLength + localExtraLength
        const png = zip.subarray(dataStart, dataStart + size)
        assert.equal(crc32(png), zip.readUInt32LE(central + 16))
        const dimensions = await page.evaluate(async encoded => {
          const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
          const photo = await createImageBitmap(new Blob([bytes], {type:'image/png'}))
          const result = [photo.width, photo.height]
          photo.close()
          return result
        }, png.toString('base64'))
        assert.deepEqual(dimensions, [4032, 3024])
        central += 46 + nameLength + zip.readUInt16LE(central + 30) + zip.readUInt16LE(central + 32)
      }
      assert.equal(central, end)
      const elapsed = performance.now() - started
      assert.ok(elapsed > 0)
      console.log(`PASS active export returned and archive integrity verified; 2 × 12.2 MP; ${elapsed.toFixed(0)} ms; native tab state after activation: ${actualState}; native events: ${actualEvents.join(', ') || 'none'}`)
      await page.reload()
      await page.waitForSelector('#export:enabled')
    } finally {
      if (!background.isClosed()) await background.close()
    }
  }
}


