// Insets are fractions of the rotated source, measured from the outside in.
// Round only at rasterization so profiles travel between screenshot sizes.
export const edges=['top','right','bottom','left']
export const full=Object.freeze({turns:0,top:0,right:0,bottom:0,left:0})
export function dimensions(image,crop=full){
  const {width,height}=image
  return crop.turns%2 ? {width:height,height:width} : {width,height}
}
export const ratios={'Original':null,'1:1':1,'4:5':.8,'9:16':9/16,'3:4':.75,'4:3':4/3,'16:9':16/9,'3:2':1.5,'2.39:1':2.39}
export function validWindow(crop){
  return (crop.aspect===undefined||Object.hasOwn(ratios,crop.aspect))&&
    (crop.mirrored===undefined||typeof crop.mirrored==='boolean')&&
    [['zoom',1,5],['angle',-25,25],['x',-1,1],['y',-1,1]].every(([key,min,max])=>
      crop[key]===undefined||(Number.isFinite(crop[key])&&crop[key]>=min&&crop[key]<=max))
}
function content(image,crop){
  const {width:w,height:h}=dimensions(image,crop)
  const x=Math.min(w-1,Math.round(w*crop.left))
  const y=Math.min(h-1,Math.round(h*crop.top))
  return {x,y,width:Math.max(1,w-x-Math.round(w*crop.right)),
    height:Math.max(1,h-y-Math.round(h*crop.bottom))}
}
// Swift's window is inscribed in the rotated content. Canvas has downward Y.
function windowFor(image,crop){
  const c=content(image,crop),angle=(crop.angle||0)*Math.PI/180
  const cos=Math.cos(angle),sin=Math.sin(angle),a=Math.abs(cos),b=Math.abs(sin)
  const ratio=ratios[crop.aspect]||c.width/c.height
  const h=Math.min(c.width/(a*ratio+b),c.height/(a+b*ratio))/(crop.zoom||1)
  const w=h*ratio,flip=crop.mirrored?-1:1
  const cx=c.x+c.width/2+flip*(crop.x||0)*Math.max(0,c.width-a*w-b*h)/2
  const cy=c.y+c.height/2+(crop.y||0)*Math.max(0,c.height-a*h-b*w)/2
  return {cx,cy,cos,sin,flip,w,h}
}
export function bounds(image,crop=full){
  if(!crop.aspect&&!crop.angle&&!crop.zoom&&!crop.mirrored)return content(image,crop)
  const {cx,cy,w,h}=windowFor(image,crop)
  return {x:Math.round(cx-w/2),y:Math.round(cy-h/2),width:Math.max(1,Math.round(w)),height:Math.max(1,Math.round(h))}
}
export function sourceToView(point,image,crop=full){
  const {width,height}=image
  let x,y
  switch((crop.turns??0)%4){
    case 1:x=height-point.y*height;y=point.x*width;break
    case 2:x=width-point.x*width;y=height-point.y*height;break
    case 3:x=point.y*height;y=width-point.x*width;break
    default:x=point.x*width;y=point.y*height
  }
  const {cx,cy,cos,sin,flip,w,h}=windowFor(image,crop)
  const dx=(x-cx)*flip,dy=y-cy
  return {x:.5+(dx*cos+dy*sin)/w,y:.5+(-dx*sin+dy*cos)/h}
}
export function viewToSource(point,image,crop=full){
  const {width,height}=image
  const {cx,cy,cos,sin,flip,w,h}=windowFor(image,crop)
  const dx=(point.x-.5)*w,dy=(point.y-.5)*h
  const x=cx+flip*(dx*cos-dy*sin),y=cy+dx*sin+dy*cos
  let sourceX,sourceY
  switch((crop.turns??0)%4){
    case 1:sourceX=y;sourceY=height-x;break
    case 2:sourceX=width-x;sourceY=height-y;break
    case 3:sourceX=width-y;sourceY=x;break
    default:sourceX=x;sourceY=y
  }
  return {x:sourceX/width,y:sourceY/height}
}
export function setInset(crop=full,key,value,image){
  if(!edges.includes(key)||!Number.isFinite(value)) return crop
  const {width,height}=dimensions(image,crop)
  const index=edges.indexOf(key)
  const length=index%2?width:height
  const opposite=crop[edges[(index+2)%4]]
  const max=Math.max(0,1-opposite-Math.max(.01,1/length))
  return {...crop,[key]:Math.min(max,Math.max(0,value))}
}
export function turn(crop=full){
  return {...crop,turns:(crop.turns+1)%4,top:crop.left,right:crop.top,bottom:crop.right,left:crop.bottom}
}
export function rotateInsets(crop,turns){
  while(turns-->0)crop=turn(crop)
  return crop
}
export function validProfile(profile){
  const c=profile?.crop
  return !!c && typeof profile.name==='string' && profile.name.trim().length>0 &&
    profile.name.length<=48 && Number.isFinite(profile.ratio) && profile.ratio>0 &&
    validWindow(c) && Number.isInteger(c.turns) && c.turns>=0 && c.turns<4 &&
    edges.every(k=>Number.isFinite(c[k])&&c[k]>=0) &&
    c.left+c.right<=.99000001 && c.top+c.bottom<=.99000001
}
export function conflict(profile,image){
  return Math.abs(image.width/image.height/profile.ratio-1)>.03
}

export function detectBars({width,height,data}){
  if(Math.min(width,height)<16)return null
  function scan(horizontal,reverse){
    const length=horizontal?height:width
    const across=horizontal?width:height
    const limit=Math.floor(length*.45)
    function line(i){
      const at=reverse?length-i-1:i
      let p=horizontal?4*width*at:4*at
      const step=horizontal?4:4*width
      let sum=0,visible=0,dark=0
      for(let j=0;j<across;j++,p+=step){
        if(data[p+3]<252)continue
        const peak=Math.max(data[p],data[p+1],data[p+2])
        if(peak<=8)dark++
        if(peak>18)visible++
        sum+=peak
      }
      return {black:dark*100>=99*across&&sum<=4*across,content:visible*8>=across}
    }
    let size=0
    while(size<=limit&&line(size).black)size++
    if(size<2||size>limit)return 0
    // Reject gradual shadows and isolated bright lines.
    if(!(line(size).content||line(size+1).content)||!line(size+2).content)return 0
    return size/length
  }
  const top=scan(true,false),bottom=scan(true,true),left=scan(false,false),right=scan(false,true)
  if(!(top+bottom+left+right)||top+bottom>.77||left+right>.77)return null
  return {...full,top,bottom,left,right}
}

// Rotate clockwise, then translate the selected rectangle to the origin.
// Both the preview and export draw directly from the decoded source.
export function drawSource(ctx,image,crop=full){
  const frame=windowFor(image,crop)
  const {width:w,height:h}=dimensions(image,crop)
  ctx.save()
  ctx.translate(ctx.canvas.width/2,ctx.canvas.height/2)
  ctx.scale(ctx.canvas.width/frame.w,ctx.canvas.height/frame.h)
  ctx.rotate(-(crop.angle||0)*Math.PI/180)
  ctx.scale(frame.flip,1)
  ctx.translate(-frame.cx,-frame.cy)
  if(crop.turns===1)ctx.transform(0,1,-1,0,w,0)
  if(crop.turns===2)ctx.transform(-1,0,0,-1,w,h)
  if(crop.turns===3)ctx.transform(0,-1,1,0,0,h)
  ctx.drawImage(image,0,0)
  ctx.restore()
}
