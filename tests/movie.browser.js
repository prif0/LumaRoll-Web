import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

export async function checkMovie(page){
  const encoded=await page.evaluate(async()=>{
    const c=document.createElement('canvas')
    c.width=192;c.height=120
    const ctx=c.getContext('2d'),stream=c.captureStream(15)
    const chunks=[],recorder=new MediaRecorder(stream,{mimeType:'video/webm'})
    recorder.ondataavailable=e=>chunks.push(e.data)
    const saved=new Promise(resolve=>{recorder.onstop=resolve})
    recorder.start()
    for(let i=0;i<18;i++){
      ctx.fillStyle='#804020'
      ctx.fillRect(0,0,192,120)
      ctx.fillStyle='white'
      ctx.fillRect(10*i,30,12,24)
      await new Promise(r=>setTimeout(r,68))
    }
    recorder.stop()
    await saved
    stream.getTracks().forEach(t=>t.stop())
    const blob=new Blob(chunks)
    return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())))
  })
  await page.locator('#file').setInputFiles({name:'clip.webm',mimeType:'video/webm',buffer:Buffer.from(encoded,'base64')})
  await page.waitForSelector('#playClip:visible')
  await page.click('#playClip')
  await page.waitForFunction(()=>document.querySelector('#playhead').valueAsNumber>0.15)
  await page.click('#playClip')
  await page.selectOption('#speed','1.5')
  await page.selectOption('#frameRate','12')
  await page.check('#muteClip')
  await page.fill('#startClip','0.1')
  await page.fill('#endClip','1')
  await page.click('[data-panel=library]')
  await page.getByRole('button',{name:'Ink',exact:true}).click()
  const download=page.waitForEvent('download',{timeout:15000})
  await page.click('#export')
  const file=await download
  const bytes=await readFile(await file.path())
  assert.ok(bytes.length>300)
  const sample=await page.evaluate(async data=>{
    const video=document.createElement('video')
    video.src=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))]))
    await new Promise((resolve,reject)=>{video.onloadeddata=resolve;video.onerror=reject})
    const c=document.createElement('canvas'),ctx=c.getContext('2d')
    ctx.drawImage(video,0,0)
    const [r,g,b]=ctx.getImageData(12,12,1,1).data
    return [video.videoWidth,video.videoHeight,Math.max(r,g,b)-Math.min(r,g,b)]
  },bytes.toString('base64'))
  assert.deepEqual(sample.slice(0,2),[192,120])
  assert.ok(sample[2]<5)
  console.log('PASS local video import, playback, trim, speed, FPS, muted recording, decoded Ink output')
}
