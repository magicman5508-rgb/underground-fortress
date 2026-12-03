export const apartmentWidths=[2,3,4] as const
const edge='#272b38',trim='#b79a75',warm='#f7c47d',rail='#4a505e'
const rowHeight=26
const variants=new Map<string,string>()

export const apartmentArtKey=(width:number,groundFloor:boolean,roof:boolean)=>'guild-apartment-'+width+(groundFloor?'-entry':'-upper')+(roof?'-roof':'-join')

function apartmentSvg(width:number,groundFloor:boolean,roof:boolean){
  const rows=width===2?1:2,wallWidth=width*29,side=7,x=4,y=roof?10:1
  const floorBottom=y+rows*rowHeight,base=floorBottom+4,totalWidth=wallWidth+side+8
  const colors=[['#b0a08a','#756c6e'],['#9e9c8c','#626c73'],['#a59280','#605b69']][width-2]??['#a79885','#746973']
  const a=(x0:number,y0:number,w:number,h:number,fill:string,r=0)=>`<rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
  const stroke=(d:string,color:string,w=1,o=1)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" opacity="${o}"/>`
  let art=`<defs><linearGradient id="facade" x2="1" y2="1"><stop stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient><linearGradient id="window" x2="0" y2="1"><stop stop-color="#f6d094"/><stop offset="1" stop-color="#b67859"/></linearGradient><linearGradient id="steel" x2="0" y2="1"><stop stop-color="#8b969b"/><stop offset="1" stop-color="#4a5664"/></linearGradient></defs>`
  art+=`<path d="M${x+wallWidth} ${y}l${side} 3v${floorBottom-y-1}l-${side} 2Z" fill="#424655" stroke="${edge}" stroke-width="1"/>`
  art+=a(x,y,wallWidth,floorBottom-y,'url(#facade)',1)
  art+=stroke(`M${x} ${floorBottom}V${y}h${wallWidth}v${floorBottom-y}Z`,edge,1.25)
  for(let floor=0;floor<rows;floor++){
    const top=y+floor*rowHeight
    art+=a(x+1,top+2,wallWidth-2,1,'#a79685')+a(x+1,top+3,wallWidth-2,1,'#676367')
    for(let room=0;room<width;room++){
      const cell=x+room*29,wx=cell+6,wy=top+6
      const lobby=groundFloor&&floor===rows-1&&room===Math.floor(width/2)
      const lit=(floor*11+room*7+width)%5!==1
      art+=a(cell+1,top+1,2,rowHeight-1,'#726e71')
      art+=a(cell+3,top+5,23,16,'#74717a',1)
      if(lobby){
        art+=a(wx-1,wy-1,20,20,edge,2)+a(wx,wy,18,18,'#b78b67',1)
        art+=a(wx+2,wy+2,14,16,'#534f5d',1)+a(wx+4,wy+3,10,8,'url(#window)',1)
        art+=stroke(`M${wx+9} ${wy+3}v15`,'#76737a',1)
        art+=a(wx-2,wy-2,22,3,'url(#steel)',1)+a(wx-4,wy+17,26,2,trim)
      }else{
        art+=a(wx,wy,17,13,edge,1)+a(wx+2,wy+2,13,9,lit?'url(#window)':'#71848c',1)
        art+=stroke(`M${wx+8} ${wy+1}v11m-7-6h14`,'#655455',1)
        art+=a(wx-2,wy+10,21,2,rail)+a(wx-3,wy+15,23,2,'#d0b291',1)
        art+=stroke(`M${wx-2} ${wy+10}v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6`,rail,.8)
      }
      if(room>0)art+=a(cell-1,top+3,1,rowHeight-5,trim)
    }
    art+=a(x-1,top+rowHeight-2,wallWidth+side+2,3,'#4f505d',1)
    art+=a(x-1,top+rowHeight-2,wallWidth+1,1,'#c6a883')
    art+=stroke(`M${x+wallWidth+2} ${top+6}v13`,'#717782',1,.8)
  }
  if(roof){
    art+=`<path d="M1 ${y+1} 8 ${y-3}h${wallWidth-8}l12 4H1Z" fill="#858589" stroke="${edge}"/>`
    art+=a(1,y,wallWidth+side+2,3,'url(#steel)',1)
    art+=a(x+wallWidth-16,y-8,11,6,'#65717e',1)
    art+=a(x+wallWidth-17,y-9,13,2,trim,1)
  }
  art+=a(2,floorBottom+1,wallWidth+side+4,2,groundFloor?'#a58a72':'#5c5a65',1)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth*2}" height="${base*2}" viewBox="0 0 ${totalWidth} ${base}">${art}</svg>`
}

export function apartmentArtUrl(width:number,groundFloor=true,roof=true){
  const key=apartmentArtKey(width,groundFloor,roof)
  let url=variants.get(key)
  if(!url){
    url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(apartmentSvg(width,groundFloor,roof))
    variants.set(key,url)
  }
  return url
}
