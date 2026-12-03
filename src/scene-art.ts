// Static world-space painting, evaluated only when a landscape texture is baked.
// The random marks depend on world coordinates so neighbouring strips join cleanly.
type Paint=CanvasRenderingContext2D
type Point=[number,number]
const random=(x:number,y:number,seed=0)=>{
  let n=Math.imul(x+839,0x38b34ae5)^Math.imul(y+942,0x297a2d39)^Math.imul(seed+127,0x1b873593)
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
const polygon=(p:Paint,points:Point[],fill:string)=>{
  p.beginPath()
  p.moveTo(...points[0])
  for(let i=1;i<points.length;i++)p.lineTo(...points[i])
  p.closePath()
  p.fillStyle=fill;p.fill()
}
const stroke=(p:Paint,points:Point[],color:string,width=1)=>{
  p.beginPath()
  p.moveTo(...points[0])
  for(let i=1;i<points.length;i++)p.lineTo(...points[i])
  p.strokeStyle=color;p.lineWidth=width;p.stroke()
}
const oval=(p:Paint,x:number,y:number,rx:number,ry:number,fill:string)=>{
  p.beginPath();p.ellipse(x,y,rx,ry,0,0,Math.PI*2);p.fillStyle=fill;p.fill()
}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const mountain=(x:number,layer:number)=>{
  const spacing=[58,45,37,20][layer]
  const q=x/spacing,a=Math.floor(q),t=q-a
  const angular=mix(random(a,layer,3),random(a+1,layer,3),t)-.5
  return [82,45,25,13][layer]
    +Math.sin(x/[145,110,98,140][layer]+layer*.6)*[21,12,7,4][layer]
    +Math.sin(x/[54,69,60,58][layer]+layer)*[7,9,5,2][layer]
    +angular*[37,23,16,5][layer]
}
const twilightPeaks:Point[]=[
  [225,0],[339,34],[388,22],[438,53],[465,40],[505,51],[553,95],
  [591,111],[613,95],[668,122],[707,100],[741,67],[772,87],[820,48],
  [875,30],[901,64],[931,42],[993,88],[1038,38],[1067,53],[1111,20],
  [1174,43],[1204,9],[1340,0],
]
function conifer(p:Paint,x:number,y:number,h:number,w:number,fill:string,light?:string){
  polygon(p,[[x-1.4,y+1],[x-.6,y-h*.86],[x+1,y-h*.86],[x+1.7,y+1]],fill)
  polygon(p,[[x,y-h],[x+w*.47,y-h*.57],[x+w*.2,y-h*.60],[x+w*.73,y-h*.40],
    [x+w*.41,y-h*.39],[x+w,y-h*.15],[x+w*.44,y-h*.21],[x+w*.76,y-h*.04],
    [x+w*.16,y-h*.12],[x-w*.45,y-h*.06],[x-w*.85,y-h*.13],[x-w*.50,y-h*.28],
    [x-w*.68,y-h*.30],[x-w*.42,y-h*.54],[x-w*.48,y-h*.53]],fill)
  if(light)stroke(p,[[x,y-h*.89],[x-2,y-h*.65],[x-w*.39,y-h*.43],[x-w*.22,y-h*.45],[x-w*.56,y-h*.23]],light,.8)
}
function skyline(p:Paint,left:number,right:number,ground:number,horizon?:CanvasImageSource){
  const sky=p.createLinearGradient(0,36,0,ground)
  sky.addColorStop(0,'#17263c');sky.addColorStop(.36,'#3c485e')
  sky.addColorStop(.72,'#965f67');sky.addColorStop(1,'#e3a076')
  p.fillStyle=sky;p.fillRect(left,0,right-left,ground)
  // A localized wash forms the sunset without brightening the entire pan.
  const sunsetX=885,sunsetY=129
  const glow=p.createRadialGradient(sunsetX,sunsetY,15,sunsetX,sunsetY,420)
  glow.addColorStop(0,'rgba(255,190,116,.83)');glow.addColorStop(.30,'rgba(253,151,109,.39)')
  glow.addColorStop(1,'rgba(209,95,84,0)')
  p.fillStyle=glow;p.fillRect(left,0,right-left,ground)
  for(let i=Math.floor((left-90)/83);i<=Math.ceil((right+90)/83);i++){
    for(let j=0;j<3;j++){
      const x=i*83+random(i,j,12)*65,y=57+j*24+random(i,j,13)*14
      if(random(i,j,38)>.27)continue
      const radius=.5+random(i,j,48)*.75
      oval(p,x,y,radius,radius,'rgba(248,222,192,.48)')
    }
    const x=i*83+random(i,4,44)*70,y=109+random(i,4,11)*55,w=27+random(i,8,15)*56
    polygon(p,[[x-w,y],[x-w*.48,y-3],[x-w*.18,y-3],[x+w*.06,y-6],[x+w*.36,y-4],[x+w*.57,y-5],[x+w,y-1],[x+w*.46,y+1],[x-w*.38,y+2]],
      i%3===0?'rgba(244,174,155,.17)':'rgba(148,91,115,.19)')
  }
  const sun=p.createLinearGradient(0,107,0,149)
  sun.addColorStop(0,'#ffeab9');sun.addColorStop(1,'#e99975')
  p.beginPath();p.arc(sunsetX,sunsetY,20,0,Math.PI*2);p.fillStyle=sun;p.fill()
  polygon(p,[[sunsetX-18,sunsetY+7],[sunsetX+3,sunsetY+7],[sunsetX+18,sunsetY+8],[sunsetX+16,sunsetY+10],[sunsetX-17,sunsetY+9]],'rgba(130,77,96,.33)')

  // Named mountain silhouettes add recognizable landmarks as the player pans.
  const jagged=twilightPeaks.map(([x,y])=>[x,ground-32-y*.68] as Point)
  polygon(p,[[225,ground],...jagged,[1340,ground]],'#6f6573')
  for(let i=1;i<jagged.length-1;i++){
    const [x,y]=jagged[i],prev=jagged[i-1],next=jagged[i+1]
    if(y>prev[1]||y>next[1])continue
    polygon(p,[prev,[x,y],next,[next[0]+17,ground-24],[x+16,ground-48],[x-9,ground-33]],'#6a5568')
    polygon(p,[[x,y],[x-9,y+10],[x-5,y+12],[x-14,y+23],[x-2,y+15],[x+5,y+17],[x+1,y+8],[x+13,y+14]],'#b08082')
  }
  const hills=[
    ['#786678','#605970'],
    ['#646074','#474b64'],
    ['#495765','#3e4659'],
    ['#394858','#29394a'],
  ]
  for(let layer=0;layer<4;layer++){
    const points:Point[]=[]
    for(let x=Math.floor((left-32)/5)*5;x<=right+42;x+=5)points.push([x,ground-mountain(x,layer)])
    const tone=p.createLinearGradient(0,ground-[105,63,40,27][layer],0,ground)
    tone.addColorStop(0,hills[layer][0]);tone.addColorStop(1,hills[layer][1])
    p.beginPath();p.moveTo(...points[0]);for(const v of points.slice(1))p.lineTo(...v)
    p.lineTo(points.at(-1)![0],ground);p.lineTo(points[0][0],ground);p.closePath()
    p.fillStyle=tone;p.fill()
    if(layer<3)stroke(p,points,['rgba(234,165,151,.20)','rgba(195,142,142,.29)','rgba(170,128,126,.20)'][layer],1)
    if(layer!==1&&layer!==3)continue
    const pitch=layer===1?13:21
    for(let i=Math.floor((left-26)/pitch);i<=Math.ceil((right+26)/pitch);i++){
      const x=i*pitch+random(i,layer,18)*10
      const height=(layer===3?14:9)+random(i,layer,21)*(layer===3?26:12)
      const foot=ground-mountain(x,layer)+8
      const fill=layer===1?'#555467':random(i,layer,34)>.58?'#304352':'#2b3b4b'
      conifer(p,x,foot,height,height*.24,fill,layer===3?'rgba(121,135,134,.37)':undefined)
    }
  }
  if(horizon&&left<firstShiftPaintWidth)p.drawImage(horizon,0,0)
  // Near ground stays low-saturation so lit building art remains legible.
  const edge=[]
  for(let x=Math.floor((left-24)/8)*8;x<=right+24;x+=8)edge.push([x,ground-1-random(x,9,49)*2] as Point)
  polygon(p,[[edge[0][0],ground],...edge,[edge.at(-1)![0],ground]],'#b29268')
  stroke(p,edge,'rgba(233,190,129,.48)',.85)
  for(let i=Math.floor((left-18)/11);i<=Math.ceil((right+18)/11);i++){
    const x=i*11+random(i,3,35)*8,h=2+random(i,3,56)*8
    if(random(i,3,24)<.35)continue
    stroke(p,[[x-3,ground],[x-4,ground-h+2],[x,ground-1],[x+2,ground-h],[x+3,ground-2],[x+7,ground-h*.43]],'#5c655e',1)
  }
}

const rockPalettes=[
  {top:'#755044',bottom:'#60404a',rim:'#ac7656',light:'#a37459',mid:'#825849',dark:'#4b3543',seam:'#b68766'},
  {top:'#664a50',bottom:'#513d4c',rim:'#935f5c',light:'#93706b',mid:'#74585e',dark:'#3f3143',seam:'#a17d72'},
  {top:'#5a4858',bottom:'#423747',rim:'#7f5c69',light:'#847483',mid:'#65586d',dark:'#362e41',seam:'#8e7983'},
  {top:'#484459',bottom:'#353344',rim:'#6a657c',light:'#73798a',mid:'#535969',dark:'#292938',seam:'#747688'},
  {top:'#3f4054',bottom:'#303043',rim:'#646780',light:'#707386',mid:'#4d5167',dark:'#27283b',seam:'#6b738b'},
  {top:'#343949',bottom:'#232a3b',rim:'#575970',light:'#627181',mid:'#465269',dark:'#21263a',seam:'#5d6b7b'},
]
const seam=(x:number,y:number,index:number)=>{
  if(!index)return y
  const spacing=41,q=x/spacing,j=Math.floor(q)
  return y+Math.sin(x/93+index*.66)*8+Math.sin(x/41+index*2.5)*4+
    (mix(random(j,index,39),random(j+1,index,39),q-j)-.5)*9
}
function rubble(p:Paint,x:number,y:number,w:number,h:number,k:number,palette:typeof rockPalettes[number]){
  const lift=Math.min(h*.56,10),slope=.32+k*.37
  const points:Point[]=[[x-w*.52,y+h*.17],[x-w*slope,y-h*.32],[x+w*(.36-k*.35),y-h*.60],
    [x+w*.51,y-h*.22],[x+w*.38,y+h*.40],[x-w*.27,y+h*.49]]
  polygon(p,points,palette.dark)
  polygon(p,[[points[0][0],points[0][1]-1],points[1],points[2],points[3],[x+w*.24,y-lift*.05],[x-w*.23,y+h*.14]],palette.mid)
  stroke(p,[points[1],points[2],[x+w*.43,y-h*.28]],palette.light,.6)
  if(w>11)stroke(p,[[x-w*.29,y+h*.18],[x+w*.10,y-lift*.11],[x+w*.36,y+h*.09]],palette.dark,.7)
}
function strata(p:Paint,left:number,right:number,ground:number,bottom:number){
  const lines=[ground,ground+133,ground+276,ground+429,ground+602,ground+785,bottom+35]
  for(let i=0;i<rockPalettes.length;i++){
    const c=rockPalettes[i],top=lines[i],low=lines[i+1]
    p.save()
    p.beginPath()
    const start=Math.floor((left-16)/5)*5,end=Math.ceil((right+16)/5)*5
    p.moveTo(start,seam(start,top,i))
    for(let x=start+5;x<=end;x+=5)p.lineTo(x,seam(x,top,i))
    for(let x=end;x>=start;x-=5)p.lineTo(x,seam(x,low,i+1))
    p.closePath();p.clip()
    const base=p.createLinearGradient(0,top-15,0,low+15)
    base.addColorStop(0,c.top);base.addColorStop(.54,c.top);base.addColorStop(1,c.bottom)
    p.fillStyle=base;p.fillRect(left,top-24,right-left,low-top+48)
    for(let j=Math.floor((left-120)/125);j<=Math.ceil((right+120)/125);j++){
      const x=j*125+random(j,i,52)*87,y=top+random(j,i,22)*(low-top)
      const weathering=p.createRadialGradient(x,y,6,x,y,63)
      weathering.addColorStop(0,'rgba(26,24,40,.18)')
      weathering.addColorStop(1,'rgba(26,24,40,0)')
      p.fillStyle=weathering;p.fillRect(x-63,y-63,126,126)
      const points=[]
      const len=49+random(j,i,57)*107,h=(random(j,i,29)-.5)*25
      for(let n=0;n<=9;n++)points.push([x+n*len/9,y+n*h/9+Math.sin(n*.6+j)*2+(random(j,n,29)-.5)*2] as Point)
      p.globalAlpha=.17
      stroke(p,points,c.seam,2)
      stroke(p,points.map(([x0,y0])=>[x0,y0+2.7]),c.dark,1.2)
      p.globalAlpha=1
    }
    for(let col=Math.floor((left-24)/32);col<=Math.ceil((right+24)/32);col++){
      const x=col*32+random(col,i,32)*22
      // Low contrast fragments run across both seams; rich surface contrast
      // is reserved for actual ore and objects the player can interact with.
      for(let n=0;n<5;n++){
        const y=top+8+random(col,n+i*6,16)*(low-top-10)
        const k=random(col,n+i*6,8),w=3+k*(k>.69?25:10),h=2+k*9
        p.globalAlpha=k>.75?.52:.28
        rubble(p,x+random(col,n,68)*14-7,y,w,h,k,c)
      }
      p.globalAlpha=.33
      for(let q=0;q<7;q++){
        const px=x+random(col,q+i*12,55)*28,py=top+random(col,q+i*11,41)*(low-top)
        p.fillStyle=q%2?c.light:c.dark;p.fillRect(px,py,q%3===1?2:1,1)
      }
      p.globalAlpha=1
    }
    const stratumLine:Point[]=[]
    for(let x=start;x<=end;x+=5)stratumLine.push([x,seam(x,top,i)+2.7])
    p.globalAlpha=i?.47:.6
    stroke(p,stratumLine,c.rim,5)
    stroke(p,stratumLine.map(([x0,y])=>[x0,y+5]),c.dark,1.4)
    p.globalAlpha=1
    p.restore()
  }
  // Clipped branches descend only from the surface. These warmer organic
  // accents establish the scale transition into the layered slate below.
  for(let i=Math.floor((left-50)/78);i<=Math.ceil((right+50)/78);i++){
    if(random(i,2,47)<.29)continue
    const x=i*78+random(i,4,11)*60,y=ground+1,k=random(i,4,27),h=15+38*k
    const dir=i%2?1:-1
    const trunk:Point[]=[[x,y],[x+2*dir,y+8],[x+10*dir,y+h*.49],[x+13*dir,y+h*.76],[x+20*dir,y+h]]
    stroke(p,trunk,'rgba(60,35,38,.62)',2.3)
    stroke(p,trunk.map(([x0,y0])=>[x0+.8,y0]),'rgba(199,142,97,.32)',.8)
    stroke(p,[[x+10*dir,y+h*.46],[x-2*dir,y+h*.56],[x-7*dir,y+h*.78],[x-12*dir,y+h*.84]],'rgba(74,42,42,.62)',1.2)
    stroke(p,[[x+2*dir,y+9],[x+13*dir,y+10],[x+20*dir,y+h*.45]],'rgba(123,70,51,.48)',1)
  }
}

const firstShiftPaintWidth=1512
export function openingPainting(image:HTMLImageElement,height:number,kind:'horizon'|'strata'){
  // Bake smooth horizontal and vertical blends once, not per terrain strip.
  const layer=document.createElement('canvas')
  layer.width=firstShiftPaintWidth;layer.height=height
  const p=layer.getContext('2d')!
  const sky=kind==='horizon'
  p.drawImage(image,0,sky?39:0,image.width,image.height-(sky?46:0),0,0,layer.width,layer.height)
  p.globalCompositeOperation='destination-in'
  const sides=p.createLinearGradient(0,0,layer.width,0)
  sides.addColorStop(0,'transparent');sides.addColorStop(.07,'white')
  sides.addColorStop(.81,'white');sides.addColorStop(1,'transparent')
  p.fillStyle=sides;p.fillRect(0,0,layer.width,height)
  if(!sky){
    const depth=p.createLinearGradient(0,0,0,height)
    depth.addColorStop(0,'rgba(255,255,255,.36)');depth.addColorStop(.035,'rgba(255,255,255,.94)')
    depth.addColorStop(.68,'rgba(255,255,255,.90)');depth.addColorStop(1,'transparent')
    p.fillStyle=depth;p.fillRect(0,0,layer.width,height)
  }
  return layer
}

export function paintFrontier(p:Paint,left:number,width:number,ground:number,bottom:number,horizon?:CanvasImageSource,shallow?:CanvasImageSource){
  const right=left+width
  p.lineCap='round';p.lineJoin='round'
  skyline(p,left,right,ground,horizon)
  strata(p,left,right,ground,bottom)
  if(shallow&&left<firstShiftPaintWidth)p.drawImage(shallow,0,ground)
}
