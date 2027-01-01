// Optional extended check using only the app sample and public sample photographs.
// Run from the repository root with node tests/color.matrix.js.
import { chromium } from 'playwright-core'
import { mkdir,writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { serve } from '../scripts/server.js'
import looks from '../public/looks.json' with {type:'json'}
import { centers, seasons } from '../public/color.js'

const photos={
  Portrait:'reference/fixtures/astronaut.png',
  Cat:'reference/fixtures/chelsea.png',
  Coffee:'reference/fixtures/coffee.png',
  Dusk:'reference/fixtures/rocket.jpg',
  Amalfi:'public/amalfi.png'
}
const server=await serve()
const browser=await chromium.launch()
const dir='test-results/seasons'
const results=[]
try {
  await mkdir(dir,{recursive:true})
  for (const [label,file] of Object.entries(photos)) {
    if (!existsSync(file)) { console.log('Missing optional fixture',label);continue }
    const page=await browser.newPage({viewport:{width:1280,height:860}})
    const issues=[]
    page.on('pageerror',e=>issues.push(e.message))
    await page.goto('http://127.0.0.1:'+server.address().port+'/?desktop')
    await page.waitForSelector('#export:enabled')
    await page.locator('#file').setInputFiles(file)
    await page.getByText(file.split('/').at(-1),{exact:true}).waitFor()
    await page.locator('[data-panel="mixer"]').click()
    const raw=await page.evaluate(async()=>{
      const file=await fetch('/public/looks.json')
      if(!file.ok)throw Error('Catalog missing')
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
      const c=document.querySelector('#preview')
      // Intercept only the final download handoff to inspect the real PNG
      // without putting hundreds of downloads on the user's disk.
      HTMLAnchorElement.prototype.click=function(){
        if(!this.download || !this.href.startsWith('blob:')) throw Error('Unexpected link')
        window.delivery=this.href
      }
      return c.toDataURL('image/jpeg',.94).split(',')[1]
    })
    await writeFile(dir+'/'+label+'-Original.jpg',Buffer.from(raw,'base64'))
    for(const recipe of [null,...looks]){
      const measurements=await page.evaluate(async({recipe,centers,seasons})=>{
        const get=id=>document.getElementById(id)
        const paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
        // Independent scalar reference, with the hue-to-RGB triangle formula.
        const clamp=x=>Math.min(1,Math.max(0,x))
        function expected(r,g,b,bands,amount) {
          const hi=Math.max(r,g,b),lo=Math.min(r,g,b)
          const d=hi-lo
          if (!d || !amount) return [r,g,b]
          const l=(hi+lo)/510
          const s=d/(255-Math.abs(hi+lo-255))
          const signal=clamp((d-2)/20)
          const confidence=Math.min(5*s,3*signal**2-2*signal**3)
          const h=((hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360
          let H=h,S=s,L=l
          for(const [key,[u,v,z]] of Object.entries(bands)) {
            const delta=Math.abs(((h-centers[key]+540)%360)-180)
            const w=clamp(1-delta/(centers[key]<=60?34:55))*confidence*amount/100
            H+=w*u/2
            S+=s*w*v/100
            L+=w*z*.0038
          }
          L=clamp(L)
          const a=clamp(S)*Math.min(L,1-L)
          return [0,8,4].map(offset=>{
            const k=(offset+(H+360)/30)%12
            return Math.round(255*(L-a*Math.max(-1,Math.min(k-3,9-k,1))))
          })
        }
        const preview=get('preview')
        const ctx=preview.getContext('2d',{willReadFrequently:true})
        const read=()=>ctx.getImageData(0,0,preview.width,preview.height).data
        if(!get('clearColor').disabled) get('clearColor').click()
        if(recipe) get(recipe.name).parentElement.click()
        await paint()
        const base=read()
        const rows=[]
        for(const [name,preset] of Object.entries(seasons)) {
          const t=performance.now()
          ;[...get('seasons').children].find(b=>b.textContent===name).click()
          let maxError=0,meanChange=0
          for(const amount of [0,50,100]){
            const mix=get('colorMix')
            mix.value=String(amount)
            mix.dispatchEvent(new Event('input'))
            mix.dispatchEvent(new Event('change'))
            await paint()
            const output=read()
            for(let i=0;i<base.length;i+=4*509) {
              const target=expected(base[i],base[i+1],base[i+2],preset.bands,amount)
              if(output[i+3]!==base[i+3]) throw Error('Alpha changed')
              for(let c=0;c<3;c++) {
                maxError=Math.max(maxError,Math.abs(target[c]-output[i+c]))
                if(amount===100)meanChange+=Math.abs(output[i+c]-base[i+c])
              }
            }
          }
          meanChange/=3*Math.ceil(base.length/(4*509))
          window.delivery=null
          await get('exportRun').onclick()
          if(!window.delivery)throw Error('No PNG returned')
          const blob=await (await fetch(window.delivery)).blob()
          URL.revokeObjectURL(window.delivery)
          const output=await createImageBitmap(blob)
          if(output.width+' × '+output.height!==get('size').textContent) throw Error('Wrong dimensions')
          if(output.width===preview.width && output.height===preview.height){
            const canvas=document.createElement('canvas')
            canvas.width=output.width
            canvas.height=output.height
            const check=canvas.getContext('2d')
            check.drawImage(output,0,0)
            const data=check.getImageData(0,0,output.width,output.height).data
            const current=read()
            if(data.some((v,i)=>v!==current[i])) throw Error('PNG differs from preview')
          }
          output.close()
          rows.push({look:recipe?.name??'Original',name,maxError,meanChange,
            duration:Math.round(performance.now()-t),pngBytes:blob.size,
            sample:recipe?null:preview.toDataURL('image/jpeg',.94).split(',')[1]})
        }
        return rows
      },{recipe,centers,seasons})
      for(const {sample,...m} of measurements){
        if(sample)await writeFile(dir+'/'+label+'-'+m.name+'.jpg',Buffer.from(sample,'base64'))
        assert.ok(m.maxError<=1,JSON.stringify(m))
        results.push({label,...m})
      }
      if(results.length%20===0)console.log(results.length,label,recipe?.name,Math.round(process.uptime())+'s')
    }
    assert.deepEqual(issues,[])
    await page.close()
    await writeFile(dir+'/report.json',JSON.stringify(results,null,2))
  }
  console.log('PASS',results.length,'PNGs,',3*results.length,'preview renders, largest sample error',Math.max(...results.map(x=>x.maxError)))
} finally {
  await browser.close()
  server.close()
}
