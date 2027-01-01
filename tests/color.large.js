// Optional full-size export stress test. Run with node tests/color.large.js.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { serve } from '../scripts/server.js'
import { grade } from '../public/grade.js'
import { applyTone } from '../public/tone.js'
import { colorize, season } from '../public/color.js'
import looks from '../public/looks.json' with {type:'json'}

const server=await serve()
const browser=await chromium.launch()
try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.waitForSelector('#export:enabled')
  const tap=name=>page.getByRole('button',{name,exact:true}).tap()
  for(const [w,h] of [[4032,3024],[4000,4000],[4000,4001],[8193,1]]) {
    const over=w*h>16000000||w>8192
    await page.evaluate(async ([w,h])=>{
      const canvas=document.createElement('canvas')
      canvas.width=w
      canvas.height=h
      const ctx=canvas.getContext('2d')
      const pixels=ctx.createImageData(w,h)
      for(let y=0;y<h;y++) {
        for(let x=0;x<w;x++) {
          const i=4*(y*w+x)
          pixels.data[i]=x%256
          pixels.data[i+1]=y%256
          pixels.data[i+2]=(x+y)%256
          pixels.data[i+3]=x===0?0:255
        }
      }
      ctx.putImageData(pixels,0,0)
      const blob=await new Promise(r=>canvas.toBlob(r))
      canvas.width=0
      const transfer=new DataTransfer()
      transfer.items.add(new File([blob],'test-'+w+'-'+h+'.png',{type:'image/png'}))
      const file=document.querySelector('#file')
      file.files=transfer.files
      file.dispatchEvent(new Event('change'))
    },[w,h])
    await page.waitForSelector('#export:enabled')
    if(over) {
      assert.match(await page.locator('#message').textContent(),/16 MP/)
      assert.equal(await page.locator('#label').textContent(),'test-4000-4000.png')
      assert.equal(await page.locator('#colorMix').inputValue(),'60')
      console.log('PASS oversize rejection preserved edits',w,h)
      continue
    }
    await tap('Looks')
    await tap('Roma')
    await tap('Adjust')
    await page.locator('#warmth').fill('15')
    await tap('HSL')
    await tap('Summer')
    await page.locator('#colorMix').fill('60')
    const result=await page.evaluate(async()=>{
      const start=performance.now()
      let url,previous=start,worst=0,beats=0
      const timer=setInterval(()=>{
        const now=performance.now()
        worst=Math.max(worst,now-previous)
        previous=now
        beats++
      },16)
      const click=HTMLAnchorElement.prototype.click
      HTMLAnchorElement.prototype.click=function(){url=this.href}
      await document.querySelector('#exportRun').onclick()
      HTMLAnchorElement.prototype.click=click
      const ms=performance.now()-start
      clearInterval(timer)
      if(!url) throw Error('PNG export failed')
      const bitmap=await createImageBitmap(await (await fetch(url)).blob())
      URL.revokeObjectURL(url)
      const c=document.createElement('canvas')
      const {width,height}=bitmap
      c.width=width
      c.height=height
      const ctx=c.getContext('2d',{willReadFrequently:true})
      ctx.drawImage(bitmap,0,0)
      bitmap.close()
      const data=ctx.getImageData(0,0,width,height).data
      const samples=[]
      for(let y=0;y<height;y++) {
        for(const x of [0,1,99,250,Math.floor(width/2),width-1]) {
          const i=4*(width*y+x)
          samples.push(...data.subarray(i,i+4))
        }
      }
      return {width,height,samples,ms:Math.round(ms),worst:Math.round(worst),beats}
    })
    assert.deepEqual([result.width,result.height],[w,h])
    const source=[]
    for(let y=0;y<h;y++) for(const x of [0,1,99,250,Math.floor(w/2),w-1])
      source.push(x%256,y%256,(x+y)%256,x===0?0:255)
    const expected=colorize(applyTone(grade(source,looks.find(l=>l.name==='Roma'),100),
      {exposure:0,contrast:0,saturation:0,warmth:15,shadows:0,highlights:0}),
      {...season({},'Summer').color,mix:60})
    for(let i=0;i<expected.length;i++) {
      const value=expected[i-i%4+3]===0?0:expected[i]
      assert.equal(result.samples[i],value,'byte '+i)
    }
    console.log('PASS',w,h,'all rows sampled',result.ms,'ms, longest timer gap',result.worst,'ms')
  }
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  server.close()
}
