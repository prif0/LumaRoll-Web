import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import looks from '../public/looks.json' with { type:'json' }
import { grade } from '../public/grade.js'

export async function checkLooks(page, width, pixel) {
  const catalog=width<600?looks.slice(0,24):looks
  const choose = name => page.getByRole('button',{name,exact:true}).click()
  const family = group => width<600 ? page.locator('.categories').getByRole('button',{name:group,exact:true}).click() : page.locator('#family').selectOption({label:group})
  const visible = () => page.locator('#looks button:visible').allTextContents()
  const fav = page.locator('#favorite')
  const slider = page.locator('#intensity')
  const thumb = () => page.locator('#Roma').evaluate(c=>c.toDataURL())
  assert.deepEqual(await visible(),catalog.map(item=>item.name))
  const first = await thumb()
  for (const group of new Set(catalog.map(item=>item.family))) {
    await family(group)
    assert.deepEqual(await visible(),catalog.filter(i=>i.family===group).map(i=>i.name))
  }
  await choose('Ink')
  await slider.fill('100')
  const ink=await pixel()
  assert.equal(ink[0],ink[1])
  await family('Italia')
  await choose('Caffè')
  assert.notDeepEqual(await pixel(),ink)
  await fav.click()
  await family('Favorites')
  assert.deepEqual(await visible(),['Caffè'])
  await page.reload()
  await page.waitForSelector('#export:enabled')
  await family('Favorites')
  assert.deepEqual(await visible(),['Caffè'])
  await choose('Caffè')
  assert.equal(await fav.getAttribute('aria-pressed'),'true')
  await fav.click()
  assert.deepEqual(await visible(),[])
  assert.ok(await page.locator('#empty').isVisible())
  await family('All')
  assert.equal(await thumb(),first)
  await choose('Original')
  assert.ok(await slider.isDisabled())
  // Use a tiny existing public asset with known, full-resolution source pixels.
  await page.locator('#file').setInputFiles('public/icon.png')
  await page.getByText('icon.png',{exact:true}).waitFor()
  assert.notEqual(await thumb(),first)
  await choose('Roma')
  const source = await page.evaluate(async () => {
    const img = await createImageBitmap(await (await fetch('./public/icon.png')).blob())
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img,0,0)
    return [...ctx.getImageData(64,64,1,1).data]
  })
  for (const amount of [0,50,100]) {
    await slider.fill(String(amount))
    const download = page.waitForEvent('download')
    await choose('Export')
    await page.locator('#exportRun').click()
    const data = await readFile(await (await download).path())
    const pixelValue = await page.evaluate(async bytes => {
      const img = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))]))
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.drawImage(img,0,0)
      return [...ctx.getImageData(64,64,1,1).data]
    },data.toString('base64'))
    assert.deepEqual(pixelValue,[...grade(source,looks[1],amount)])
  }
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}}))
  await page.reload()
  await page.waitForSelector('#export:enabled')
  await fav.click()
  await family('Favorites')
  assert.deepEqual(await visible(),['Riviera'])
  assert.match(await page.locator('#storage').innerText(),/tab/)
  console.log('PASS ',width,'px ·',catalog.length,'looks, families, storage, thumbnail replacement and 0/50/100% PNGs')
}


