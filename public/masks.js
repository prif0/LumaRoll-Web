import {adjustment} from './local-adjust.js'
import {bounds,full,sourceToView,viewToSource} from './crop.js'

function mapStrokes(strokes,transform){
  return (strokes||[]).map(stroke=>{
    if(Array.isArray(stroke))return stroke.map(transform)
    if(!Array.isArray(stroke?.points))return {...stroke}
    return {...stroke,points:stroke.points.map(transform)}
  })
}

export function anchorMaskLayers(layers,image,crop=full){
  if(!image)return layers
  const sourceMax=Math.max(image.width,image.height)
  const view=bounds(image,crop)
  const viewMax=Math.max(view.width,view.height)
  return (layers||[]).map(layer=>{
    if(layer.coordinateSpace==='source')return layer
    // Legacy edits lack draw-time crop metadata, so earlier anchoring cannot be recovered.
    return {
      ...layer,
      coordinateSpace:'source',
      diameter:(layer.diameter??9)*viewMax/sourceMax,
      strokes:mapStrokes(layer.strokes,point=>viewToSource(point,image,crop))
    }
  })
}

export function maskMask(width, height, strokes = [], kind = 'brush', options = {}) {
  const mask = new Float32Array(width * height)
  const feather = Math.max(.001, (options.feather ?? 2) / 100)
  const fullHeight = options.fullHeight || height
  const radius = Math.max(1, (options.diameter ?? 9) / 100 * Math.max(width, fullHeight))
  const yOffset = options.yOffset || 0
// Array-form legacy gradients previously rendered as dabs.  
  const gradientPoints = options.gradientMode === 'endpoints' && Array.isArray(strokes[0]) ? strokes[0] : strokes[0]?.points
  const hasGradient = gradientPoints?.length > 1 && (gradientPoints[0].x !== gradientPoints[1].x || gradientPoints[0].y !== gradientPoints[1].y)
if ((kind !== 'radial' && kind !== 'linear') || options.gradientMode !== 'endpoints' || !hasGradient) for (const stroke of strokes) {
    const points = Array.isArray(stroke.points) ? stroke.points : stroke
    for (let p = 0; p < points.length; p++) {
      const a = (kind === 'brush' || kind === 'erase') && stroke.rasterMode === 'segments' && p ? points[p - 1] : points[p]
      const ax = a.x * width, ay = a.y * fullHeight - yOffset
      const bx = points[p].x * width, by = points[p].y * fullHeight - yOffset
      const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy
      for (let y = Math.max(0, Math.floor(Math.min(ay, by) - radius)); y <= Math.min(height - 1, Math.ceil(Math.max(ay, by) + radius)); y++) {
        const t0 = dy ? Math.max(0, Math.min(1, (y - radius - ay) / dy)) : 0
        const t1 = dy ? Math.max(0, Math.min(1, (y + radius - ay) / dy)) : 1
        const x0 = ax + t0 * dx, x1 = ax + t1 * dx
        for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - radius)); x <= Math.min(width - 1, Math.ceil(Math.max(x0, x1) + radius)); x++) {
          const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0
          const distance = Math.hypot(x - ax - t * dx, y - ay - t * dy)
          const edge = Math.min(1, Math.max(0, (radius - distance) / Math.max(1, radius * feather)))
          const index = y * width + x
          if (kind === 'erase') mask[index] = 0
          else mask[index] = Math.max(mask[index], edge)
        }
      }
    }
  }
  if (kind === 'radial' && gradientPoints?.length > 1) {
    const [a, b] = gradientPoints
    const cx = a.x * width, cy = a.y * fullHeight - yOffset
    const outer = Math.hypot((b.x - a.x) * width, (b.y - a.y) * fullHeight)
    if (outer > 0) {
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const index = y * width + x
        const d = Math.hypot(x - cx, y - cy)
        mask[index] = Math.max(mask[index], d < outer ? Math.min(1,(1-d/outer)/Math.max(.02,(options.feather??100)/100)) : 0)
      }
    }
  }
  if (kind === 'linear' && gradientPoints?.length > 1) {
    const [a, b] = gradientPoints
    const ax = a.x * width, ay = a.y * fullHeight - yOffset
    const bx = b.x * width, by = b.y * fullHeight - yOffset
    const dx = bx - ax, dy = by - ay
    const length = dx * dx + dy * dy
    if (length > 0) {
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length))
        const index = y * width + x
        mask[index] = Math.max(mask[index], Math.min(1,Math.max(0,.5+(t-.5)/Math.max(.03,(options.feather??100)/100))))
      }
    }
  }
  return mask
}

export function applyMasks(data, width, height, masks = [], yOffset = 0, fullHeight = height, geometry = null) {
  const out = new Uint8ClampedArray(data)
  const raster = (layer, kind = layer.kind) => {
    const sourceAnchored = layer.coordinateSpace === 'source' && geometry?.image
    const view = sourceAnchored ? bounds(geometry.image, geometry.crop || full) : null
    const strokes = sourceAnchored ? mapStrokes(layer.strokes, point => sourceToView(point, geometry.image, geometry.crop || full)) : layer.strokes || []
    const diameter = sourceAnchored ? (layer.diameter ?? 9) * Math.max(geometry.image.width, geometry.image.height) / Math.max(view.width, view.height) : layer.diameter
    return maskMask(width, height, strokes, kind, {...layer, diameter, yOffset, fullHeight})
  }
  for (let index = 0; index < masks.length; index++) {
    const layer = masks[index]
    if (layer.kind === 'erase' || !layer.visible) continue
    const mask = raster(layer)
    let remaining = null
    for (let next = index + 1; next < masks.length && masks[next].kind === 'erase'; next++) {
      const erase = masks[next]
      if (!erase.visible) continue
      const erasure = raster(erase, 'brush')
      if (!remaining) remaining = new Float32Array(mask.length).fill(1)
        const strength = (erase.opacity ?? 100) / 100
      for (let i = 0; i < remaining.length; i++) remaining[i] *= 1 - erasure[i] * strength
    }
    const local=adjustment(layer,out,width,height,fullHeight)
    const exposure = (layer.exposure || 0) / 100
    const opacity = (layer.opacity ?? 100) / 100
    for (let i = 0; i < mask.length; i++) {
      let weight = mask[i] * opacity
      if (layer.inverted) weight = (1 - mask[i]) * opacity
      if (remaining) weight *= remaining[i]
      const p = i * 4
      if(local){local(p,weight);continue}
      const lift = exposure * 70
      out[p] = out[p] + lift * weight
      out[p + 1] = out[p + 1] + lift * weight
      out[p + 2] = out[p + 2] + lift * weight
    }
  }
  return out
}