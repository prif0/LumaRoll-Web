import {bounds} from './crop.js'
import {developPhoto,filmSettings} from './develop.js'
import {resolved} from './tone.js'
import {applyEffects} from './effects.js'
import {finishPrint} from './design.js'

const get=id=>document.getElementById(id)
const wait=(video,name)=>new Promise((resolve,reject)=>{
  function done(event){
    video.removeEventListener(name,done)
    video.removeEventListener('error',done)
    if(event.type==='error')reject(new Error('This browser cannot decode the clip.'))
    else resolve()
  }
  video.addEventListener(name,done)
  video.addEventListener('error',done)
})

export async function loadClip(file){
  const video=document.createElement('video')
  video.playsInline=true
  video.preload='auto'
  video.src=URL.createObjectURL(file)
  try{
    await wait(video,'loadeddata')
    if(!Number.isFinite(video.duration)||video.duration<=0||!video.videoWidth)throw new Error('Choose a clip with a known duration.')
    video.width=video.videoWidth
    video.height=video.videoHeight
    video.close=()=>{
      video.pause()
      URL.revokeObjectURL(video.src)
      video.removeAttribute('src')
      video.load()
    }
    return video
  }catch(error){URL.revokeObjectURL(video.src);throw error}
}

export function wireMovie({frame,source,current,deliver,status}){
  let video,raf=0,rendering=false,last=-1
  const play=get('playClip'),seek=get('playhead'),speed=get('speed'),mute=get('muteClip'),fps=get('frameRate')
  const start=get('startClip'),end=get('endClip')
  function pause(){
    cancelAnimationFrame(raf)
    video?.pause()
    play.textContent='Play'
  }
  function show(){
    if(!video||rendering)return
    seek.value=video.currentTime
    get('clipTime').textContent=video.currentTime.toFixed(2)+' / '+video.duration.toFixed(2)+' s'
    frame(video)
  }
  function tick(){
    if(!video||rendering)return
    if(video.ended||video.currentTime>=end.valueAsNumber){
      pause();show();return
    }
    const stamp=Math.floor(video.currentTime*(fps.valueAsNumber||Number(fps.value)||60))
    if(last!==stamp){last=stamp;show()}
    raf=requestAnimationFrame(tick)
  }
  play.onclick=async()=>{
    if(!video.paused)return pause()
    if(video.currentTime>=end.valueAsNumber||video.currentTime<start.valueAsNumber)video.currentTime=start.valueAsNumber
    try{await video.play();play.textContent='Pause';tick()}catch{status('Playback unavailable.')}
  }
  seek.oninput=()=>{pause();video.currentTime=seek.valueAsNumber}
  speed.onchange=()=>{video.playbackRate=Number(speed.value)}
  mute.onchange=()=>{video.muted=mute.checked}
  start.onchange=end.onchange=event=>{
    pause()
    const s=Math.max(0,Math.min(video.duration-.01,Number(start.value)||0))
    const e=Math.min(video.duration,Math.max(s+.01,Number(end.value)||video.duration))
    start.value=s
    end.value=e
    video.currentTime=event.target===start?s:Math.max(s,e-.04)
  }
  function attach(image){
    pause()
    if(video)video.onseeked=null
    video=image instanceof HTMLVideoElement?image:null
    const on=!!video
    const tab=document.querySelector('[data-panel=motion]')
    if(!get('motion').hidden||!get('masks').hidden){const home=document.querySelector('[data-panel=library]');home.disabled=false;home.click()}
    tab.hidden=!on
    document.querySelector('[data-panel=masks]').hidden=on
    get('export').querySelector('span').textContent=on?'Export clip':'Save PNG'
    get('export').setAttribute('aria-label',on?'Export clip':'Save PNG')
    document.body.classList.toggle('movie',on)
    if(!on)return
    seek.max=start.max=end.max=video.duration
    start.value=seek.value=0
    end.value=video.duration
    speed.value='1';fps.value='0';mute.checked=false
    video.onseeked=show
    last=-1
    tab.disabled=false
    tab.click()
  }

  async function save(){
    if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw new Error('Clip export needs MediaRecorder and canvas capture support.')
    pause()
    rendering=true
    const originalTime=video.currentTime
    const {edit,recipe,name}=current()
    const first=start.valueAsNumber,stop=end.valueAsNumber
    const canvas=document.createElement('canvas')
    const box=bounds(video,edit.crop)
    const scale=Math.min(1,3840/Math.max(box.width,box.height))
    canvas.width=Math.max(2,2*Math.floor(box.width*scale/2))
    canvas.height=Math.max(2,2*Math.floor(box.height*scale/2))
    const ctx=canvas.getContext('2d')
    const rate=Number(fps.value)||30
    const chunks=[]
    let stream,recorder,audio,player,abort=false
    const dialog=get('recording')
    dialog.oncancel=e=>{e.preventDefault();abort=true}
    get('stopExport').onclick=()=>{abort=true}
    dialog.showModal()
    try{
      player=await loadClip(current().file)
      player.playbackRate=Number(speed.value)
      if(first>0){player.currentTime=first;await wait(player,'seeked')}
      const draw=()=>{
        const {data,width,height}=source(player,canvas.width,canvas.height,edit.crop)
        const pixels=developPhoto({data,width,height},recipe,edit.amount,resolved(edit),edit.color)
        const settings={...filmSettings(edit),time:player.currentTime}
        const film=applyEffects(pixels,width,height,settings,settings.seed)
        ctx.putImageData(new ImageData(film,width,height),0,0)
        finishPrint(ctx,edit)
      }
      draw()
      stream=canvas.captureStream(rate)
      if(!mute.checked){
        audio=new AudioContext()
        const dest=audio.createMediaStreamDestination()
        audio.createMediaElementSource(player).connect(dest)
        await audio.resume()
        stream.addTrack(dest.stream.getAudioTracks()[0])
      }else player.muted=true
      const mimeType=['video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
      recorder=new MediaRecorder(stream,mimeType?{mimeType}:undefined)
      const stopped=new Promise(resolve=>{recorder.onstop=resolve})
      let failed
      recorder.onerror=event=>{failed=event.error||new Error('Recording failed.')}
      recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data)}
      recorder.start(500)
      await player.play()
      let previous=-1
      while(!abort&&!failed&&!player.ended&&player.currentTime<stop){
        if(player.error)throw new Error('Cannot read the complete clip.')
        const timestamp=Math.floor((player.currentTime-first)*rate/player.playbackRate)
        if(timestamp!==previous){draw();previous=timestamp}
        get('movieProgress').value=(player.currentTime-first)/(stop-first)
        await new Promise(resolve=>setTimeout(resolve,8))
      }
      player.pause()
      if(recorder.state!=='inactive')recorder.stop()
      await stopped
      if(failed)throw failed
      if(abort)return
      if(!chunks.length)throw new Error('No video was encoded.')
      const ext=recorder.mimeType.includes('mp4')?'mp4':'webm'
      deliver(new Blob(chunks,{type:recorder.mimeType}),name.replace(/\.[^.]+$/,'')+'-LumaRoll.'+ext)
    }finally{
      if(recorder?.state==='recording')recorder.stop()
      player?.close()
      stream?.getTracks().forEach(t=>t.stop())
      await audio?.close()
      canvas.width=canvas.height=0
      dialog.close()
      rendering=false
      video.currentTime=originalTime
    }
  }
  return {attach,pause,save,get active(){return !!video}}
}

