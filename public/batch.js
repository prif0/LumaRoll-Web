import {validLocal} from './local-adjust.js'
import {validWindow} from './crop.js'
import {validDesign} from './design.js'
import { anchorMaskLayers } from './masks.js'
import { PhotoZip } from './zip.js'

const get = id => document.getElementById(id)
const profileKey = 'lumaroll.edits.v1'
const validMaskPoint = point => point && Number.isFinite(point.x) && point.x >= 0 && point.x <= 1 && Number.isFinite(point.y) && point.y >= 0 && point.y <= 1
const validMaskStrokes = strokes => Array.isArray(strokes) && strokes.every(stroke => {
  if (!stroke || typeof stroke !== 'object') return false
  if (stroke.rasterMode !== undefined && stroke.rasterMode !== 'segments') return false
  const points = Array.isArray(stroke) ? stroke : (stroke.points === undefined ? [] : stroke.points)
  return Array.isArray(points) && points.every(validMaskPoint)
})
export function validEditingProfile(item) {
  if (!item || typeof item.name !== 'string' || !item.name.trim() ||
      item.name.length > 48 || typeof item.edit !== 'object' || item.edit === null) return false
  const edit = item.edit
  if (!Number.isFinite(edit.amount) || edit.amount < 0 || edit.amount > 100) return false
  if (edit.look !== undefined && edit.look !== null && typeof edit.look !== 'string') return false
  if (edit.base && (!edit.base || typeof edit.base !== 'object')) return false
  if (edit.smart && (!Number.isFinite(edit.smart.strength) ||
      edit.smart.strength < 0 || edit.smart.strength > 100)) return false
  if (edit.offsets && !Object.values(edit.offsets).every(value =>
      Number.isFinite(value) && value >= -100 && value <= 100)) return false
  if (edit.crop) {
    const crop = edit.crop
    if (!validWindow(crop) || !['top','left','bottom','right','turns'].every(key =>
        key === 'turns' ? crop[key] === undefined || Number.isInteger(crop[key]) :
        Number.isFinite(crop[key]) && crop[key] >= 0 && crop[key] <= 1)) return false
  }
  if (edit.color) {
    if (!Number.isFinite(edit.color.mix) || edit.color.mix < 0 || edit.color.mix > 100) return false
    if (edit.color.bands && (typeof edit.color.bands !== 'object' ||
        Object.values(edit.color.bands).some(values => !Array.isArray(values) ||
        values.length !== 3 || values.some(value => !Number.isFinite(value) || value < -100 || value > 100)))) return false
  }
  if (edit.design!==undefined&&!validDesign(edit.design)) return false
  if (edit.effects) {
    if (typeof edit.effects !== 'object' ||
        Object.entries(edit.effects).some(([key, value]) => key === 'seed'
          ? !Number.isInteger(value) || value < 0 || value > 4294967295
          : !Number.isFinite(value) || value < 0 || value > 100)) return false
  }
  if (edit.masks !== undefined) {
    if (!Array.isArray(edit.masks) || edit.masks.some(mask =>
      !mask || typeof mask !== 'object' || !validLocal(mask) ||
      !['brush','erase','radial','linear'].includes(mask.kind) ||
      !Number.isFinite(mask.exposure) || mask.exposure < -100 || mask.exposure > 100 ||
      !Number.isFinite(mask.opacity) || mask.opacity < 0 || mask.opacity > 100 ||
      (mask.coordinateSpace !== undefined && mask.coordinateSpace !== 'source') ||
      (mask.gradientMode !== undefined && (mask.gradientMode !== 'endpoints' || !['radial','linear'].includes(mask.kind) || !Array.isArray(mask.strokes) || mask.strokes.length !== 1 || (Array.isArray(mask.strokes[0]) ? mask.strokes[0] : mask.strokes[0]?.points)?.length !== 2)) ||
      (mask.diameter !== undefined && (!Number.isFinite(mask.diameter) || mask.diameter < 0 || mask.diameter > 100)) ||
      (mask.feather !== undefined && (!Number.isFinite(mask.feather) || mask.feather < 0 || mask.feather > 100)) ||
      !validMaskStrokes(mask.strokes))) return false
  }
  return true
}

export function wireBatch({choose, current, commit, refresh, render, autoCrop, deliver}) {
  const dialog = get('batch')
  const status = get('batchStatus')
  const list = get('batchList')
  const profiles = get('batchProfiles')
  const progress = get('batchProgress')
  const cancel = get('batchCancel')
  let records = []
  let copied
  let controller
  const subsets = {
    crop: ['crop'],
    look: ['look', 'amount'],
    both: ['look', 'amount', 'crop']
  }

  function selected() {
    return records.filter(photo => photo.selected)
  }

  function sync() {
    const count = selected().length
    get('batchCount').textContent = count + ' of ' + records.length + ' selected'
    get('batchPaste').disabled = !count || !copied
    get('batchApply').disabled = !count || !profiles.value
    get('batchDelete').disabled = !profiles.value
    get('batchFrame').disabled = get('batchExport').disabled = !count
  }

  function setRecords(next) {
    records = next
    get('openBatch').hidden = records.length < 2
    list.replaceChildren()
    if (!dialog.open) return
    for (const [index, photo] of records.entries()) {
      const row = document.createElement('div')
      row.className = 'batch-photo'
      const label = document.createElement('label')
      const checkbox = document.createElement('input')
      checkbox.type = 'checkbox'
      checkbox.checked = photo.selected
      checkbox.setAttribute('aria-label', 'Select photo ' + (index + 1) + ': ' + photo.name)
      checkbox.onchange = () => {
        photo.selected = checkbox.checked
        sync()
      }
      label.append(checkbox)
      const button = document.createElement('button')
      const name = document.createElement('span')
      name.textContent = photo.name
      button.append(photo.thumb, name)
      button.setAttribute('aria-label', 'Preview photo ' + (index + 1) + ': ' + photo.name)
      button.setAttribute('aria-current', String(photo === current()))
      button.onclick = () => {
        dialog.close()
        choose(photo)
      }
      row.append(label, button)
      list.append(row)
    }
    sync()
  }

  function readProfiles() {
    const saved = JSON.parse(localStorage.getItem(profileKey) || '[]')
    if (!Array.isArray(saved) || saved.some(item => !validEditingProfile(item))) throw new Error('Invalid editing profiles')
    return saved
  }

  function loadProfiles() {
    try {
      const previous = profiles.value
      profiles.replaceChildren(new Option('Saved profiles', ''))
      for (const item of readProfiles()) profiles.add(new Option(item.name))
      if (Array.from(profiles.options).some(option => option.value === previous)) profiles.value = previous
    } catch {
      status.textContent = 'Saved editing profiles are unavailable.'
    }
    sync()
  }

  function apply(edit) {
    commit()
    const fields = subsets[get('batchScope').value]
    for (const photo of selected()) {
      const next = fields ? {...photo.history.current} : edit
      if (fields) {
        for (const field of fields) {
          if (edit[field] === undefined) delete next[field]
          else next[field] = edit[field]
        }
      }
      photo.history.record(next)
    }
    refresh()
    status.textContent = 'Applied edits to ' + selected().length + ' photos.'
  }

  async function process(action) {
    commit()
    const photos = selected()
    controller = new AbortController()
    const {signal} = controller
    get('batchControls').disabled = get('closeBatch').disabled = true
    progress.hidden = cancel.hidden = false
    progress.max = photos.length
    progress.value = 0
    status.textContent = ''
    try {
      await action(photos, signal, (index, fraction = 0) => {
        progress.value = index + fraction
        status.textContent = (index + 1) + ' of ' + photos.length + ' · ' + photos[index].name
      })
      progress.value = photos.length
    } catch (error) {
      status.textContent = signal.aborted ? 'Cancelled.' : error.message
    } finally {
      controller = null
      progress.hidden = cancel.hidden = true
      get('batchControls').disabled = get('closeBatch').disabled = false
    }
  }

  get('openBatch').onclick = () => {
    commit()
    dialog.showModal()
    setRecords(records)
    loadProfiles()
  }
  dialog.onclose = () => list.replaceChildren()
  get('closeBatch').onclick = () => dialog.close()
  dialog.oncancel = event => {
    if (!controller) return
    event.preventDefault()
    controller.abort()
  }
  cancel.onclick = () => controller?.abort()
  for (const [id, value] of [['batchAll', true], ['batchNone', false]]) {
    get(id).onclick = () => {
      for (const photo of records) photo.selected = value
      setRecords(records)
    }
  }
  profiles.onchange = sync
  get('batchCopy').onclick = () => {
    copied = current().history.current
    status.textContent = 'Copied the active edit.'
    sync()
  }
  get('batchPaste').onclick = () => apply(copied)
  get('batchSave').onclick = () => {
    const name = get('batchName').value.trim()
    if (!name) {
      get('batchName').focus()
      return
    }
    try {
      const saved = readProfiles()
      const index = saved.findIndex(item => item.name.toLowerCase() === name.toLowerCase())
      const item = {name, edit: current().history.current}
      if (index < 0) saved.push(item)
      else {
        if (!confirm('Replace the saved editing profile?')) return
        saved[index] = item
      }
      localStorage.setItem(profileKey, JSON.stringify(saved))
      loadProfiles()
      profiles.value = name
      status.textContent = 'Saved ' + name + '.'
      sync()
    } catch {
      status.textContent = 'Could not save this editing profile.'
    }
  }
  get('batchApply').onclick = () => {
    try {
      const item = readProfiles().find(item => item.name === profiles.value)
      if (item) apply(item.edit)
    } catch {
      status.textContent = 'Could not apply this editing profile.'
    }
  }
  get('batchDelete').onclick = () => {
    try {
      localStorage.setItem(profileKey, JSON.stringify(readProfiles().filter(item => item.name !== profiles.value)))
      loadProfiles()
      status.textContent = 'Deleted the editing profile.'
    } catch {
      status.textContent = 'Could not delete this editing profile.'
    }
  }
  window.addEventListener('storage', event => {
    if (event.key === profileKey && dialog.open) loadProfiles()
  })

  get('batchFrame').onclick = () => process(async (photos, signal, update) => {
    const matches = []
    for (const [index, photo] of photos.entries()) {
      signal.throwIfAborted()
      update(index)
      const result = await autoCrop(photo)
      if (result) matches.push({photo, crop: result.crop ?? result, image: result.image})
    }
    signal.throwIfAborted()
    for (const {photo, crop, image} of matches) {
      const previous = photo.history.current; photo.history.record({...previous, crop, masks: anchorMaskLayers(previous.masks || [], image, previous.crop ?? undefined)})
    }
    refresh()
    status.textContent = 'Cropped ' + matches.length + ' of ' + photos.length + ' photos.'
  })
  get('batchExport').onclick = () => process(async (photos, signal, update) => {
    const zip = new PhotoZip()
    for (const [index, photo] of photos.entries()) {
      signal.throwIfAborted()
      update(index)
      const png = await render(photo, signal, fraction => update(index, fraction))
      await zip.add(photo.name, png, signal)
    }
    signal.throwIfAborted()
    deliver(zip.finish(), 'LumaRoll-Photos.zip')
    status.textContent = 'Exported ' + photos.length + ' photos.'
  })

  return setRecords
}




