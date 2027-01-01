import { checkMovie } from './movie.browser.js'
import { checkViewer } from './viewer.browser.js'
import { checkControls } from './controls.browser.js'
import { checkFilm } from './film.browser.js'
import { checkPhone } from './phone.browser.js'
import { checkBatch } from './batch.browser.js'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright-core'
import { serve } from '../scripts/server.js'
import { checkHistory, checkRestoredExport } from './history.browser.js'
import { checkSmart } from './smart.browser.js'
import { checkColor } from './color.browser.js'
import { checkCrop } from './crop.browser.js'
import { checkCropTouch,checkProfiles } from './crop.touch.js'
import { checkLooks } from './looks.browser.js'
import { checkEffectsMasksProjects } from './advanced.browser.js'

const server = await serve()
const host = 'http://127.0.0.1:' + server.address().port
let browser
try {
  await mkdir('test-results', {recursive:true})
  for (const path of ['/reference/ios/README.md', '/package.json','/.git/config',
    '/PROGRESS.md','/README.md','/debug.log','/tests/browser.js']) {
    assert.equal((await fetch(host + path)).status, 404)
  }
  assert.equal((await fetch(host + '/', {method:'POST'})).status, 404)
  assert.equal((await fetch(host + '/app/index.html')).status, 200)
  assert.equal((await fetch(host + '/app/public/editor.css')).status, 200)
  console.log('PASS  Local server excludes private workspace files')
  browser = await chromium.launch({headless:true})
  await checkViewer(browser,host)
  await checkControls(browser,host)
  for (const [width, height] of [[1366,840],[390,844],[320,660]]) {
    const context = await browser.newContext({viewport:{width,height},hasTouch:width<600})
    const page = await context.newPage()
    page.setDefaultTimeout(7000)
    const issues = []
    page.on('pageerror', error => issues.push(error.message))
    page.on('request', req => {if (req.url().startsWith('http') && !req.url().startsWith(host + '/')) issues.push(req.url())})
    const click = name => page.getByRole('button',{name,exact:true}).click()
    const pixel = () => page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const canvas = document.querySelector('#preview')
      return Array.from(canvas.getContext('2d').getImageData(Math.floor(canvas.width/2),Math.floor(canvas.height/2),1,1).data)
    })
    await page.goto(width===1366?host+'/?desktop':host)
    await page.waitForSelector('#export:enabled')
    assert.equal(await page.locator('#size').innerText(),'1122 × 1402')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    const initial = await pixel()
    await page.screenshot({path:'test-results/editor-' + width + '.png', fullPage:true})
    if(width===1366){
      await checkFilm(page)
      await checkMovie(page)
      await page.reload()
      await page.waitForSelector('#export:enabled')
    }
    if(width<600){
      await checkPhone(page,width)
      await page.reload()
      await page.waitForSelector('#export:enabled')
    }
    await checkCrop(page,width)
    if(width===390){
      await page.reload()
      await page.waitForSelector('#export:enabled')
      await checkCropTouch(page)
      await page.reload()
      await checkProfiles(page)
    }
    await page.reload()
    await page.waitForSelector('#export:enabled')
    await checkColor(page,width)
    await page.reload()
    await page.waitForSelector('#export:enabled')
    await checkHistory(page,width,pixel)
    await click('Roma')
    const roma = await pixel()
    assert.notDeepEqual(roma, initial)
    await click('Apricot')
    assert.notDeepEqual(await pixel(),roma)
    await click('Ink')
    await page.locator('#intensity').press('End')
    const gray = await pixel()
    assert.ok(gray[0] === gray[1] && gray[1] === gray[2] && gray[3] === 255)
    const before = page.getByRole('button',{name:'Before',exact:true})
    const beforeBox = await before.boundingBox()
    assert.ok(beforeBox && beforeBox.height >= 44)
    await page.mouse.move(beforeBox.x + beforeBox.width / 2, beforeBox.y + beforeBox.height / 2)
    await page.mouse.down()
    await before.getAttribute('aria-pressed').then(value => assert.equal(value,'true'))
    const held = await pixel()
    assert.notDeepEqual(held,gray)
    await page.mouse.up()
    assert.equal(await before.getAttribute('aria-pressed'),'false')
    assert.deepEqual(await pixel(),gray)
    await before.focus()
    await page.keyboard.down('Space')
    await before.getAttribute('aria-pressed').then(value => assert.equal(value,'true'))
    assert.notDeepEqual(await pixel(),gray)
    await page.keyboard.up('Space')
    assert.deepEqual(await pixel(),gray)
    await page.mouse.move(beforeBox.x + beforeBox.width / 2, beforeBox.y + beforeBox.height / 2)
    await page.mouse.down()
    await before.dispatchEvent('pointercancel')
    assert.equal(await before.getAttribute('aria-pressed'),'false')
    assert.deepEqual(await pixel(),gray)
    await page.mouse.up()
    await before.focus()
    await page.keyboard.down('Space')
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    assert.equal(await before.getAttribute('aria-pressed'),'false')
    assert.deepEqual(await pixel(),gray)
    await page.keyboard.up('Space')
    await page.locator('#intensity').press('Home')
    const unchanged = await pixel()
    assert.notDeepEqual(unchanged,gray)
    if(await page.locator('#more').isVisible())await page.click('#more')
  await click('Reset')
    assert.deepEqual(await pixel(),unchanged)
    assert.equal(await page.locator('#intensity').isDisabled(), true)
    await click('Roma')
    await click('Undo')
    assert.ok(await page.locator('#redo').isEnabled())
    console.log('PASS ', width, 'px · sample, previews, keyboard intensity and reset')

    await page.locator('#file').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('bad file')})
    await page.getByText(/Couldn’t read/).waitFor()
    assert.deepEqual(await pixel(),unchanged)
    assert.ok(await page.locator('#undo').isEnabled(), 'bad input must preserve history')
    assert.ok(await page.locator('#redo').isEnabled(), 'bad input must also preserve redo')
    await page.locator('#file').setInputFiles('public/amalfi.png')
    await page.getByText('amalfi.png',{exact:true}).waitFor()
    await page.waitForSelector('#export:enabled')
    assert.equal(await page.locator('#message').textContent(), '')
    assert.ok(await page.locator('#undo').isDisabled() && await page.locator('#redo').isDisabled())
    await click('Ink')
    await click('Apricot')
    await click('Undo')
    assert.equal(await page.locator('#looks [aria-pressed=true]').textContent(),'Ink')
    assert.ok(await page.locator('#redo').isEnabled())
    const download = page.waitForEvent('download')
    await click('Export')
    await page.locator('#exportRun').click()
    const file = await download
    assert.equal(file.suggestedFilename(),'amalfi-LumaRoll.png')
    const encoded = (await readFile(await file.path())).toString('base64')
    const result = await page.evaluate(async encoded => {
      const photo = await createImageBitmap(new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))]))
      const c = document.createElement('canvas')
      c.width=photo.width
      c.height=photo.height
      const ctx=c.getContext('2d')
      ctx.drawImage(photo,0,0)
      return [photo.width, photo.height,...ctx.getImageData(561,701,1,1).data]
    },encoded)
    assert.deepEqual(result.slice(0,2),[1122,1402])
    assert.ok(result[2] === result[3] && result[3] === result[4] && result[5] === 255 && result[2]>0 && result[2]<255)
    await click('Redo')
    assert.equal(await page.locator('#looks [aria-pressed=true]').textContent(),'Apricot')
    assert.notDeepEqual(await pixel(),gray)
    await checkRestoredExport(page)
    await page.reload()
    await page.waitForSelector('#export:enabled')
    await checkSmart(page,width,pixel)
    if (width === 1366) await checkEffectsMasksProjects(page)
    await page.reload()
    await page.waitForSelector('#export:enabled')
    if (width !== 390) {
      await checkBatch(page,width)
      await page.reload()
      await page.waitForSelector('#export:enabled')
    }
    await checkLooks(page,width,pixel)
    assert.deepEqual(issues,[])
    console.log('PASS ', width, 'px · bad file recovery, import, PNG dimensions and color, local requests')
    await context.close()
  }
  let webkitBrowser
  try {
    webkitBrowser = await webkit.launch({headless:true})
    const context = await webkitBrowser.newContext({viewport:{width:390,height:844},hasTouch:true})
    const page = await context.newPage()
    await page.goto(host + '/app/')
    await page.waitForSelector('#export:enabled')
    await checkBatch(page,390)
    await context.close()
    console.log('PASS local WebKit engine at 390 px')
  } finally {
    await webkitBrowser?.close()
  }
} finally {
  await browser?.close()
  server.close()
}






