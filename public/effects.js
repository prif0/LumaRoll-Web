import {develop} from './film.js'
export const effectNames = ['grain','dust','scratches','halation','leak','paper','blinds','prism','pixelate','scanlines']
export const advancedControls = [['texture','Texture',-100,0],['clarity','Clarity',-100,0],['dehaze','Dehaze',-100,0],['vignette','Vignette',-100,0],['vMidpoint','Midpoint',0,50],['vRoundness','Roundness',-100,0],['vFeather','Feather',0,50],['vHighlights','Highlights',0,0],['sharpAmount','Sharpening Amount',0,0],['sharpRadius','Radius',0,50],['sharpDetail','Sharpening Detail',0,50],['sharpMasking','Masking',0,0],['noiseLuma','Noise Reduction Luminance',0,0],['noiseDetail','Luminance Detail',0,50],['noiseContrast','Luminance Contrast',0,0],['noiseColor','Noise Reduction Color',0,0],['colorDetail','Color Detail',0,50]]

export const effectPresets = {
  'Fine 35': {grain:28,dust:8,halation:6},
  'Pearl bloom': {halation:34,grain:8},
  'Window light': {blinds:42,halation:12,grain:10},
  'Sun flare': {leak:44,grain:16,halation:11},
  'Old print': {paper:46,scratches:22,dust:33,grain:21},
  'Split glass': {prism:23,halation:14,grain:7},
  'Night tape': {scanlines:42,prism:10,grain:29}
}

export function applyEffects(data, width, height, effects = {}, seed = 0, yOffset = 0, fullHeight = height + yOffset) {
  const out = new Uint8ClampedArray(data)
  const finish=()=>develop(out,width,height,effects,seed,yOffset,fullHeight)
  if(!['texture','clarity','sharpAmount','noiseLuma','noiseColor','dehaze','vignette'].some(k=>effects[k]))return finish()
  for (let y = 0; y < height; y++) {
    const globalY = y + yOffset
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      let r = out[i], g = out[i + 1], b = out[i + 2]
      if (effects.texture || effects.clarity || effects.sharpAmount || effects.noiseLuma || effects.noiseColor) {
        const radius = 1 + Math.round((effects.sharpRadius ?? 50) / 50)
        const sample = (xx,yy,c) => data[(Math.max(0,Math.min(height-1,yy))*width + Math.max(0,Math.min(width-1,xx)))*4+c]
        const mean = c => (sample(x-radius,y,c)+sample(x+radius,y,c)+sample(x,y-radius,c)+sample(x,y+radius,c))/4
        const mr=mean(0), mg=mean(1), mb=mean(2), lum=(r+2*g+b)/4, ml=(mr+2*mg+mb)/4, delta=lum-ml
        const edge=Math.min(1,Math.abs(delta)/Math.max(1,(effects.sharpMasking || 0)*.5))
        const boost=(effects.texture || 0)/180+Math.min(0,effects.clarity || 0)/250+(effects.sharpAmount || 0)/100*edge*(.4+(effects.sharpDetail ?? 50)/100)
        const smooth=(effects.noiseLuma || 0)/100 * Math.max(0,1-Math.abs(delta)/(5+(100-(effects.noiseDetail ?? 50))*.5)) * (1-(effects.noiseContrast || 0)/200)
        r += delta*(boost-smooth); g += delta*(boost-smooth); b += delta*(boost-smooth)
        const color=(effects.noiseColor || 0)/100 * Math.max(0,1-Math.abs(delta)/(5+(100-(effects.colorDetail ?? 50))*.5))
        r += ((mr-ml)-(r-lum))*color; g += ((mg-ml)-(g-lum))*color; b += ((mb-ml)-(b-lum))*color
      }
      if (effects.dehaze) { const k = effects.dehaze / 100; r = 128 + (r - 128) * (1 + k * .3); g = 128 + (g - 128) * (1 + k * .3); b = 128 + (b - 128) * (1 + k * .3) }
      if (effects.vignette) {
        const p = 2 + (effects.vRoundness || 0) / 100, nx = Math.abs(2 * (x + .5) / width - 1), ny = Math.abs(2 * (globalY + .5) / fullHeight - 1)
        const d = Math.pow(Math.pow(nx,p) + Math.pow(ny,p), 1/p), mid = .2 + .65 * (effects.vMidpoint ?? 50) / 100, feather = .05 + .8 * (effects.vFeather ?? 50) / 100
        let t = Math.max(0, Math.min(1, (d - mid) / feather)); t = t * t * (3 - 2 * t)
        const v = effects.vignette / 100 * t * (1 - (effects.vHighlights || 0) / 100 * Math.max(r,g,b) / 255)
        if (v < 0) { r *= 1 + v; g *= 1 + v; b *= 1 + v } else { r += (255-r)*v; g += (255-g)*v; b += (255-b)*v }
      }
      out[i] = r; out[i + 1] = g; out[i + 2] = b
    }
  }
  return finish()
}
