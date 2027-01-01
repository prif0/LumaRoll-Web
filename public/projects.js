import {validLocal} from './local-adjust.js'
import {validWindow} from './crop.js'
import {validDesign} from './design.js'
function validMaskPoint(point){
  return !!point&&typeof point.x==='number'&&typeof point.y==='number'&&Number.isFinite(point.x)&&
    Number.isFinite(point.y)&&point.x>=0&&point.x<=1&&point.y>=0&&point.y<=1
}
function validMaskStroke(stroke){
  if(!stroke||typeof stroke!=='object')return false
  if(Array.isArray(stroke))return stroke.every(validMaskPoint)
    if(stroke.rasterMode!==undefined&&stroke.rasterMode!=='segments')return false
  return stroke.points===undefined||
    (Array.isArray(stroke.points)&&stroke.points.every(validMaskPoint))
}

export function openProjectsDB() {
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in window)){reject(new Error('IndexedDB is unavailable'));return}
    const request=indexedDB.open('lumaroll-projects',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('projects',{keyPath:'id'})
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}

export async function saveProject(db,project) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('projects','readwrite')
    tx.objectStore('projects').put(project)
    tx.oncomplete=()=>resolve()
    tx.onerror=()=>reject(tx.error)
  })
}

export async function listProjects(db) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('projects','readonly')
    const request=tx.objectStore('projects').getAll()
    request.onsuccess=()=>resolve(request.result.sort((a,b)=>b.updated-a.updated))
    request.onerror=()=>reject(request.error)
  })
}

export async function deleteProject(db,id) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('projects','readwrite')
    tx.objectStore('projects').delete(id)
    tx.oncomplete=()=>resolve()
    tx.onerror=()=>reject(tx.error)
  })
}

export function projectSettings(edit) {
  const clean={version:1}
  for(const key of ['look','amount','smart','base','offsets','color','crop','effects','masks','design']){
    if(edit[key]!==undefined)clean[key]=JSON.parse(JSON.stringify(edit[key]))
  }
  return clean
}

export function parseProjectSettings(text) {
  const value=JSON.parse(text)
  if(!value||value.version!==1||typeof value.amount!=='number'||value.amount<0||value.amount>100)throw new Error('Invalid LumaRoll settings file.')
  if(value.design!==undefined&&!validDesign(value.design))throw new Error("Invalid LumaRoll settings file.")
  if(value.look!==undefined&&value.look!==null&&typeof value.look!=='string')throw new Error('Invalid LumaRoll settings file.')
  if(value.smart&&(!Number.isFinite(value.smart.strength)||value.smart.strength<0||value.smart.strength>100))throw new Error('Invalid LumaRoll settings file.')
  if(value.offsets&&(!value.offsets||typeof value.offsets!== 'object'||Object.values(value.offsets).some(value=>!Number.isFinite(value)||value< -100||value>100)))throw new Error('Invalid LumaRoll settings file.')
  if(value.effects&&(!value.effects||typeof value.effects!== 'object'||
    Object.entries(value.effects).some(([key,value])=>key==='seed'?
      !Number.isInteger(value)||value<0||value>4294967295:
      !Number.isFinite(value)||value<(['texture','clarity','dehaze','vignette','vRoundness'].includes(key)?-100:0)||value>100)))throw new Error('Invalid LumaRoll settings file.')
  if(value.crop&&(!validWindow(value.crop)||!Number.isInteger(value.crop.turns??0)||value.crop.turns<0||value.crop.turns>3||
    ['top','left','bottom','right'].some(key=>!Number.isFinite(value.crop[key])||value.crop[key]<0||value.crop[key]>1)))throw new Error('Invalid LumaRoll settings file.')
  if(value.color&&(!value.color||!Number.isFinite(value.color.mix)||value.color.mix<0||value.color.mix>100||
    (value.color.bands&&(!value.color.bands||typeof value.color.bands!== 'object'||
      Object.values(value.color.bands).some(values=>!Array.isArray(values)||values.length!==3||
      values.some(value=>!Number.isFinite(value)||value< -100||value>100))))))throw new Error('Invalid LumaRoll settings file.')
  if(value.masks&&(!Array.isArray(value.masks)||value.masks.some(mask=>!mask||typeof mask!== 'object'||!validLocal(mask)||
    !['brush','erase','radial','linear'].includes(mask.kind)||!Number.isFinite(mask.exposure)||mask.exposure< -100||mask.exposure>100||
    !Number.isFinite(mask.opacity)||mask.opacity<0||mask.opacity>100||!Array.isArray(mask.strokes)||
    (mask.coordinateSpace!==undefined&&mask.coordinateSpace!=='source')||
    (mask.gradientMode!==undefined&&(mask.gradientMode!=='endpoints'||!['radial','linear'].includes(mask.kind)||mask.strokes.length!==1||((Array.isArray(mask.strokes[0])?mask.strokes[0]:mask.strokes[0]?.points)?.length!==2)))||
    (mask.diameter!==undefined&&(!Number.isFinite(mask.diameter)||mask.diameter<0||mask.diameter>100))||
    (mask.feather!==undefined&&(!Number.isFinite(mask.feather)||mask.feather<0||mask.feather>100))||
    mask.strokes.some(stroke=>!validMaskStroke(stroke)))))throw new Error('Invalid LumaRoll settings file.')
  return value
}

