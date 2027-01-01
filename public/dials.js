// QuickFix.swift, with ties rounded away from zero as in Swift.
export function whiteBalance(r,g,b){
  const low=Math.min(r,g,b),high=Math.max(r,g,b)
  if(low<=.07||high>=.99||high-low>=.30)return null
  const luma=.213*r+.715*g+.072*b
  const scale=.35+2.6*luma*(1-luma)
  const magenta=(g-(r+b)/2)/1.105
  const temperature=(b-r-.15*magenta)/1.95
  const limit=(x,max)=>Math.sign(x)*Math.min(max,Math.round(Math.abs(x)))||0
  return {warmth:limit(temperature/(.0022*scale),42),tint:limit(magenta/.0018,38)}
}

const sun='M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M20 4l-2 2M6 18l-2 2'
const ring='M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0'
const triangle='M12 3 2 21h20Z'
const symbols={
  exposure:ring+'M6 18 18 6M6 9h5M8.5 6.5v5M13 16h5',
  subject:ring+'M15 9a3 3 0 1 0-6 0 3 3 0 1 0 6 0M5 19q7-10 14 0',
  sky:'M12 8a5 5 0 1 1 8 5M16 2v2m7 5h-2M6 20a4 4 0 1 1 0-8 5 5 0 0 1 10 1 3.5 3.5 0 1 1 0 7Z',
  foreground:'M1 19 9 5l9 14ZM13 10l3-5 7 14h-5M6 10l3 2 2-2',
  brightness:sun,contrast:ring+'M12 2v20A10 10 0 0 1 12 2',
  highlights:sun,shadows:'M20 17A10 10 0 0 1 8 3a10 10 0 1 0 12 14',
  whites:ring,blacks:ring,warmth:'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0M12 10v8m5-12h3m-3 4h2',
  tint:'M14 6l4-4 4 4-4 4M12 5l7 7M5 21l-3 1 1-4L14 7l3 3Z',
  saturation:'M12 2C9 8 5 11 5 15a7 7 0 1 0 14 0C19 11 15 8 12 2Z',
  vibrance:'M22 12a10 10 0 1 0-10 10q4 0 2-4t4-3q4 1 4-3M7 9h1m4-3h1m3 3h1M6 14h1',
  fade:'M2 15h20M4 19h16M7 12a5 5 0 1 1 10 0M12 2v2M3 5l2 2m14 0 2-2',
  clarity:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M10 12h4m-2-2v4',
  sharpen:triangle,vignette:ring+'M6 4l7 5 7-3M2 12l8-3 5-7m7 10-8 3-5 7M6 20l4-8m8 8-4-8',
  blur:'M3 9h18M1 13h22M4 17h16M8 5h8M9 21h6',
  grain:ring,dust:'M11 4Q11 13 3 13Q11 13 11 22Q11 13 19 13Q11 13 11 4M18 2v6m-3-3h6M5 3v4M3 5h4',
  scratches:'M3 21 21 3',halation:sun,leak:'M2 17h20M4 21h16M6 14a6 6 0 0 1 12 0M12 6V1m-2 2 2-2 2 2M3 6l2 2m14 0 2-2',
  paper:'M5 2h9l5 5v15H5ZM14 2v6h5',blinds:'M2 4h20M4 8h16M4 12h16M4 16h16M6 4v14m12-14v17',
  prism:triangle+'M12 3v18H2Z',pixelate:'M3 3h18v18H3ZM9 3v18M15 3v18M3 9h18M3 15h18',
  scanlines:'M2 4h20v14H2ZM8 21h8'
}
export function dialIcon(input){
  const key=input.id.replace('effect-','')
  return '<svg aria-hidden="true" viewBox="0 0 24 24" class="dial-'+key+'"><path d="'+symbols[key]+'"/></svg>'
}

export function fixes({low,mid,high}){
  return {
    'Backlit subject':{subject:Math.max(12,Math.min(54,92*(.60-mid))),shadows:10,highlights:-14},
    'Open shadows':{shadows:Math.min(52,21+45*low),blacks:-6},
    'Tame highlights':{highlights:-Math.max(16,92*(high-.57)),whites:-5},
    'Crisp detail':{clarity:9,sharpen:11,vibrance:6},
    'Gentle portrait':{shadows:14,highlights:-9,sharpen:6,warmth:5,saturation:-4},
    'Reduce haze':{contrast:5,blacks:-9,clarity:12,vibrance:8,brightness:4},
    'Golden light':{warmth:23,tint:3,shadows:7,vibrance:9},
    'Cool daylight':{warmth:-17,tint:2,highlights:-7}
  }
}
