import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { chromium } from 'playwright-core'

const root = normalize(process.cwd() + '/release')
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.png':'image/png','.json':'application/json'}
const server = createServer(async (request,response) => {
  try {
    const url = new URL(request.url,'http://localhost')
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts[0] === 'lumaroll') parts.shift()
    let file = join(root,...parts)
    if ((await stat(file)).isDirectory()) file = join(file,'index.html')
    const body = await readFile(file)
    response.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream','Cache-Control':'no-store'})
    response.end(body)
  } catch {
    response.writeHead(404).end()
  }
})
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
const host = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({headless:true})
try {
  for (const path of ['/', '/lumaroll/']) {
    const page = await browser.newPage({viewport:{width:390,height:844}})
    await page.goto(host + path)
    await page.waitForSelector('#export:enabled')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),390)
    await page.setViewportSize({width:1440,height:900})
    await page.waitForSelector('#samples button')
    await page.waitForFunction(()=>[...document.querySelectorAll('#samples img')].every(img=>img.naturalWidth))
    await page.getByRole('button',{name:'Portrait',exact:true}).click()
    await page.waitForFunction(()=>document.getElementById('label').textContent==='Portrait.png')
    await page.click('#marketOpen')
    const market=page.frameLocator('#marketHost iframe')
    await market.locator('#save:enabled').waitFor()
    assert.equal(await market.locator('#slots button').count(),4)
    await market.locator('#back').click()
    await page.close()
  }
  for (const path of ['/PROGRESS.md','/README.md','/package.json','/tests/browser.js','/reference/ios/README.md','/.git/config']) {
    const response = await fetch(host + path)
    assert.equal(response.status,404,path + ' must not be in the static release')
  }
  const response = await fetch(host + '/')
  assert.equal(response.headers.get('content-type'),'text/html; charset=utf-8')
  assert.equal(response.headers.get('cache-control'),'no-store')
  console.log('PASS static release at root and /lumaroll subdirectory')
  console.log('PASS static release excludes workspace/private files and serves only its static entry point')
} finally {
  await browser.close()
  server.close()
}
