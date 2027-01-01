// LumaRoll ColorLab.swift, neutral dials, direct sRGB per-pixel pass.
// Browser color management can differ from the native 32³ lookup table.
const neutral={saturation:1,contrast:1,light:0,lift:0,warmth:0,tint:0,split:0}
export function grade(source, look, amount,dials={}) {
  if (!Number.isFinite(amount)) throw new TypeError('Invalid intensity')
  const mix = look ? Math.min(100, Math.max(0, amount)) / 100 : 0
  const result = new Uint8ClampedArray(source)
  if (!mix && !dials.whites && !dials.blacks && !dials.tint && !dials.fade) return result
  look??=neutral
  const lift = look.lift * mix+(dials.fade||0)*.0024
  const italian = look.family === 'Italia'
  for (let p = 0; p < result.length; p += 4) {
    const r = source[p]/255, g = source[p+1]/255, b = source[p+2]/255
    const y = .2126*r + .7152*g + .0722*b
    const temp = look.warmth * mix * (.35 + 2.6*y*(1-y))
    const split = look.split * mix * (y-.5) * 1.65
    const tint = look.tint * mix+(dials.tint||0)*.0018
    const tone=((dials.whites||0)*y**4+(dials.blacks||0)*(1-y)**4)*.003
    const warm = italian ? Math.max(0,r-b)*mix : 0
    const water = italian ? Math.max(0,b-r)*Math.max(0,g-r)*mix : 0
    for (let c=0; c<3; c++) {
      const channel = source[p+c]/255
      const sat = y + (channel-y)*look.saturation
      const print = (sat-.45)*look.contrast + .45 + look.light
      let value = (channel + mix*(print-channel))*(1-lift)+lift+tone
      if (c===0) value += temp+split+tint*.48-warm*.046
      if (c===1) value += -tint*.7-split*.14+warm*.033+water*look.split*.56
      if (c===2) value += -temp*.95-split*.58+tint*.33+warm*.046-water*.043
      if (italian && (value>.82 || value<.10)) {
        const rolled = value>.82 ? 1-.18/(1+(value-.82)/.18) : .10/(1+(.10-value)/.10)
        value += (rolled-value)*mix*.77
      }
      result[p+c] = 255*value
    }
  }
  return result
}
