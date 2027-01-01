// Extended integration test. The served app receives only app art and public
// fixtures, embedded in realistic portrait and landscape screenshot frames.
import {chromium} from 'playwright-core'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {serve} from '../scripts/server.js'

const photos={Amalfi:'public/amalfi.png',Portrait:'reference/fixtures/astronaut.png',
  Coffee:'reference/fixtures/coffee.png',Cat:'reference/fixtures/chelsea.png',Dusk:'reference/fixtures/rocket.jpg'}
const cases=[
  [1170,2532,375,24,524,12],
  [1290,2796,414,26,579,13],
  [1080,1920,420,0,120,0],
  [2532,1170,0,524,0,375]
]
const server=await serve()
const br=await chromium.launch()
const output='test-results/framed'
const results=[]
try{
  await mkdir(output,{recursive:true})
  const page=await br.newPage({viewport:{width:390,height:844},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.waitForSelector('#export:enabled')
  await page.locator('[data-panel="framed"]').tap()
  await page.evaluate(()=>{
    HTMLAnchorElement.prototype.click=function(){
      if(!this.download || !this.href.startsWith('blob:'))throw Error('Missing download')
      window.delivery=this.href
    }
  })
  for(const [label,path] of Object.entries(photos)){
    if(!existsSync(path))continue
    const bytes=await readFile(path,'base64')
    for(const [w,h,t,r,b,l] of cases){
      const filename=label+'-'+w+'.png'
      await page.evaluate(async ({bytes,filename,w,h,t,r,b,l})=>{
        const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))]))
        const c=document.createElement('canvas')
        c.width=w
        c.height=h
        const ctx=c.getContext('2d')
        ctx.fillStyle='#000'
        ctx.fillRect(0,0,w,h)
        const width=w-l-r,height=h-b-t
        const scale=Math.max(width/bitmap.width,height/bitmap.height)
        const sw=width/scale,sh=height/scale
        ctx.drawImage(bitmap,(bitmap.width-sw)/2,(bitmap.height-sh)/2,sw,sh,l,t,width,height)
        bitmap.close()
        window.subject=ctx.getImageData(l,t,width,height)
        const blob=await new Promise(resolve=>c.toBlob(resolve))
        c.width=0
        const dt=new DataTransfer()
        dt.items.add(new File([blob],filename,{type:'image/png'}))
        const input=document.querySelector('#file')
        input.files=dt.files
        input.dispatchEvent(new Event('change'))
      },{bytes,filename,w,h,t,r,b,l})
      await page.getByText(filename,{exact:true}).waitFor()
      await page.locator('#trim').tap()
      const want=[w-l-r,h-t-b].join(' × ')
      assert.equal(await page.locator('#size').textContent(),want,filename)
      if(w===1170){
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
        await page.screenshot({path:output+'/'+label+'.png'})
      }
      for(let turn=0;turn<4;turn++){
        if(turn)await page.locator('#rotate').tap()
        const rows=await page.evaluate(async turn=>{
          const {grade}=await import('/public/grade.js')
          const {colorize,season,seasons}=await import('/public/color.js')
          const looks=await (await fetch('/public/looks.json')).json()
          const get=id=>document.getElementById(id)
          const tab=name=>document.querySelector('[data-panel="'+name+'"]').click()
          const {width:w,height:h,data}=window.subject
          const out=[]
          for(const name of ['Original',...Object.keys(seasons)]){
            const look=name==='Original'?null:looks[name==='Fall'||name==='Summer'?0:1]
            tab('library')
            if(look)get(look.name).parentElement.click()
            else get('original').click()
            tab('mixer')
            if(look)[...get('seasons').children].find(b=>b.textContent===name).click()
            else get('clearColor').click()
            const start=performance.now()
            window.delivery=null
            await get('exportRun').onclick()
            if(!window.delivery)throw Error('Missing export')
            const blob=await (await fetch(window.delivery)).blob()
            URL.revokeObjectURL(window.delivery)
            const bitmap=await createImageBitmap(blob)
            const expected=look?colorize(grade(data,look,100),season({},name).color):data
            const width=turn%2?h:w,height=turn%2?w:h
            if(bitmap.width!==width||bitmap.height!==height)throw Error('Wrong export dimensions')
            const c=document.createElement('canvas')
            c.width=width
            c.height=height
            const ctx=c.getContext('2d')
            ctx.drawImage(bitmap,0,0)
            bitmap.close()
            const actual=ctx.getImageData(0,0,width,height).data
            c.width=0
            // Reference mapping uses integer pixel coordinates, independent
            // of the canvas transforms used by the application.
            for(let y=0;y<h;y++)for(let x=0;x<w;x++){
              const a=turn===0?x:turn===1?h-y-1:turn===2?w-x-1:y
              const b=turn===0?y:turn===1?x:turn===2?h-y-1:w-x-1
              const p=4*(y*w+x),q=4*(b*width+a)
              for(let k=0;k<4;k++)if(actual[q+k]!==expected[p+k])
                throw Error([name,turn,x,y,k,actual[q+k],expected[p+k]].join(' '))
            }
            out.push({turn,name,look:look?.name??null,width,height,bytes:blob.size,ms:Math.round(performance.now()-start)})
          }
          tab('framed')
          return out
        },turn)
        for(const row of rows)results.push({label,w,h,...row})
      }
      console.log(results.length,label,w,Math.round(process.uptime())+'s')
      assert.deepEqual(errors,[])
      await writeFile(output+'/report.json',JSON.stringify(results,null,2))
    }
  }
  console.log('PASS',results.length,'PNG files,',results.reduce((n,r)=>n+r.width*r.height,0),'pixels verified')
}finally{
  await br.close()
  server.close()
}
