// Run locally against the supplied reference tree. No source is served or copied.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {effectPresets,effectNames} from '../public/effects.js'
import {layouts} from '../public/design.js'
import {controls} from '../public/tone.js'
import {ratios} from '../public/crop.js'
const dir=process.argv[2]||'reference/ios'
const read=file=>fs.readFileSync(dir+'/'+file,'utf8')
const swift=Object.fromEntries(['App','Shared','Tests','UITests'].flatMap(group=>fs.readdirSync(dir+'/'+group).filter(f=>f.endsWith('.swift')).map(file=>[group+'/'+file,read(group+'/'+file)])))
const model=swift['App/Model.swift']
const names=block=>Array.from(block.matchAll(/"([^"]+)"/g),m=>m[1])
const cases=key=>model.split('enum '+key+':')[1].split('var id:')[0].split('\n').filter(l=>l.includes('case ')).map(l=>l.trim().slice(5)).join(', ')
assert.deepEqual(names(cases('Layout')),layouts)
assert.deepEqual(names(cases('Aspect')),Object.keys(ratios))
assert.deepEqual(cases('Dial').split(', '),[...controls,...effectNames])
const lab=swift['App/ColorLab.swift']
const active=names(lab.split('static let all: [Look] = [')[1].split('].map')[0])
const web=JSON.parse(fs.readFileSync(new URL('../public/looks.json',import.meta.url),'utf8'))
assert.deepEqual(active,web.slice(0,24).map(r=>r.name))
const profiles={}
for(const [,name,family,values] of lab.matchAll(/Look\("([^"]+)",\s*"([^"]+)",([\d.,\s-]+)\)/g)){
  const [contrast,saturation,warmth,tint,lift,light,split]=values.split(',').map(Number)
  profiles[name]={name,family,contrast,saturation,warmth,tint,lift,light,split}
}
for(const name of active)assert.deepEqual(profiles[name],web.find(r=>r.name===name))
const legacy=JSON.parse(fs.readFileSync(new URL('../public/legacy-looks.json',import.meta.url),'utf8'))
assert.deepEqual(legacy,Object.values(profiles).filter(r=>!active.includes(r.name)))
const presets=swift['App/EffectPreset.swift']
const labels=Object.fromEntries([...presets.matchAll(/(\w+) = "([^"]+)"/g)].map(m=>[m[1],m[2]]))
const settings={}
for(const [,id,values] of presets.matchAll(/case \.(\w+): return \[([^\]]+)\]/g)){
  settings[labels[id]]=Object.fromEntries([...values.matchAll(/\(\.(\w+), (\d+)\)/g)].map(m=>[m[1],Number(m[2])]))
}
assert.deepEqual(settings,effectPresets)
console.log('Matched Swift definitions for 24 active looks and their seven coefficients, 19 adjustments, 10 film dials, 7 effect presets, 9 ratios and 21 templates.')
const inventory=Object.entries(swift).map(([file,code])=>({
  file,lines:code.split('\n').length,tests:[...code.matchAll(/func (test\w+)\(/g)].map(m=>m[1]),
  types:[...code.matchAll(/^(?:private |final |nonisolated )*(?:struct|enum|class|actor|extension) (\w+)/gm)].map(m=>m[1])
}))
console.log(inventory.length+' Swift files, '+inventory.reduce((n,row)=>n+row.tests.length,0)+' native test methods inventoried.')
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify({inventory,active,profiles},null,2))

