import {controls, positive, defaults, resolved} from './tone.js'

const get = id => document.getElementById(id)

export function wirePanels({tweak, smart, commit}) {
  const tools = [...document.querySelectorAll('#tools button')]
  const fields = [get('adjustments'), get('smart')]
  for (const button of tools) {
    button.setAttribute('aria-controls', button.dataset.panel)
    button.onclick = () => {
      commit()
      for (const tab of tools) {
        const active = tab === button
        tab.setAttribute('aria-pressed', String(active))
        get(tab.dataset.panel).hidden = !active
      }
    }
  }

  function range(input, update) {
    input.oninput = () => update(input.valueAsNumber)
    for (const type of ['change','blur','pointercancel']) input.addEventListener(type,commit)
  }

  const rows = controls.map(key => {
    const label = document.createElement('label')
    label.htmlFor = key
    label.textContent = key[0].toUpperCase()+key.slice(1)
    const input = document.createElement('input')
    input.id = key
    input.type = 'range'
    input.min = positive.has(key) ? 0 : -100
    input.max = 100
    input.value = 0
    range(input,value => tweak(key,value))
    const reset = document.createElement('button')
    reset.setAttribute('aria-label','Reset '+key)
    reset.title = 'Reset '+key
    const value = document.createElement('span')
    const icon = get('reset').querySelector('svg').cloneNode(true)
    icon.setAttribute('aria-hidden','true')
    reset.append(value,icon)
    reset.onclick = () => {
      tweak(key,0)
      commit()
    }
    const row = document.createElement('div')
    row.className = 'dial'
    row.append(label,input,reset)
    get('adjustments').append(row)
    return {key,input,value,reset}
  })
  const note=document.createElement('p')
  note.textContent='Tap a value to reset it.'
  get('adjustments').append(note)

  const options=[...get('smart').querySelectorAll('[data-brightness],[data-mood]')]
  for(const option of options) option.onclick = ()=>smart({...option.dataset})
  get('auto').onclick = () => smart({low:false})
  get('low').onclick = () => smart({low:true})
  range(get('strength'),strength=>smart({strength},true))

  return (edit,disabled) => {
    for(const field of fields) field.disabled=disabled
    const values=resolved(edit)
    for (const {key,input,value,reset} of rows) {
      const v=values[key]
      if(input.valueAsNumber!==v) input.value=v
      value.textContent=(v>0?'+':'')+v
      reset.disabled=v===0
    }
    const current=edit.smart??defaults
    for (const button of options) {
      const [key]=Object.keys(button.dataset)
      button.setAttribute('aria-pressed',String(current[key]===button.dataset[key]))
    }
    get('auto').setAttribute('aria-pressed',String(!!edit.smart && !current.low))
    get('low').setAttribute('aria-pressed',String(!!edit.smart && current.low))
    get('strength').value=current.strength
    get('mix').textContent=current.strength+'%'
    return values
  }
}
