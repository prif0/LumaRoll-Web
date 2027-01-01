// One timeline per successfully loaded photo. Match the iPhone's 80-step limit.
const maxUndo = 80
const freezeStroke = stroke => { const points = (Array.isArray(stroke) ? stroke : stroke.points || []).map(point => Object.freeze({...point})); return Array.isArray(stroke) ? Object.freeze(points) : Object.freeze({...stroke, points:Object.freeze(points)}) }

function snapshot({ look, amount, smart, base, offsets, color, crop, effects, masks, design }) {
  const state = {look, amount}
  if (design) state.design = Object.freeze({...design})
  if (crop) state.crop = Object.freeze({...crop})
  if (smart) state.smart = Object.freeze({...smart})
  if (base) state.base = Object.freeze({...base})
  if (offsets) state.offsets = Object.freeze({...offsets})
  if (effects) state.effects = Object.freeze({...effects})
  if (masks) state.masks = Object.freeze(masks.map(mask => Object.freeze({
    ...mask,
    strokes: Object.freeze((mask.strokes || []).map(freezeStroke))
  })))
  if (color) {
    const bands = {}
    for (const [name, values] of Object.entries(color.bands)) {
      bands[name] = Object.freeze([...values])
    }
    state.color = Object.freeze({...color, bands:Object.freeze(bands)})
  }
  return Object.freeze(state)
}

export class EditHistory {
  #past = []
  #future = []
  #current

  constructor(initial) {
    this.#current = snapshot(initial)
  }

  get current() { return this.#current }
  get canUndo() { return this.#past.length > 0 }
  get canRedo() { return this.#future.length > 0 }
  get entries() { return [...this.#past, this.#current, ...this.#future.slice().reverse()] }
  get position() { return this.#past.length }
  seek(index) { if (!Number.isInteger(index) || index < 0 || index >= this.entries.length) return; while (this.position > index) this.undo(); while (this.position < index) this.redo() }

  replace(next) {
    const saved = snapshot(next)
    this.#past.length = 0
    this.#future.length = 0
    this.#current = saved
  }

  record(next) {
    const saved = snapshot(next)
    if (JSON.stringify(saved) === JSON.stringify(this.current)) return
    this.#past.push(this.current)
    if (this.#past.length > maxUndo) this.#past.shift()
    this.#current = saved
    this.#future.length = 0
  }

  undo() {
    if (!this.canUndo) return
    this.#future.push(this.current)
    this.#current = this.#past.pop()
  }

  redo() {
    if (!this.canRedo) return
    this.#past.push(this.current)
    this.#current = this.#future.pop()
  }
}
