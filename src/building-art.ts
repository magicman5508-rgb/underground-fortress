import lodge from './art/guild-lodge.svg?url'
import lodgeHigh from './art/guild-lodge-high.svg?url'
import forge from './art/guild-smithy.svg?url'

export type BuildingPicture='housing'|'forge'|'warehouse'
const make=(body:string)=>{
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 176 104')
  svg.setAttribute('aria-hidden','true')
  svg.classList.add('building-picture')
  svg.innerHTML=body
  return svg
}

// Card art is vector-only and not part of the live map render loop. All three
// tiers keep the same ground line, so their silhouettes compare at a glance.
export function buildingPicture(kind:BuildingPicture,tier=1){
  const t=Math.max(0,Math.min(3,tier))
  const width=[59,82,108,112][t],x=88-width/2
  const shadow='<ellipse cx="87" cy="90" rx="64" ry="8" fill="#10151c" opacity=".83"/><path d="M25 89h126M50 95h72" stroke="#677175" stroke-opacity=".34"/>'
  const scene='<path d="M0 79l33-21 16 12 28-27 29 28 21-20 49 31v22H0z" fill="#707b86" opacity=".13"/><path d="M17 57l12-4m119 7l11 3M38 27l8-3m89-1l9 3" stroke="#a79e8f" opacity=".30"/>'
  if(kind==='housing'||kind==='forge'){
    const source=kind==='housing'?(t===0?lodge:lodgeHigh):forge
    const artWidth=[86,110,132,139][t],artHeight=[51,61,74,78][t]
    return make(scene+shadow+`<path d="M14 82h148v7H14z" fill="#393440" opacity=".7"/>
      <image href="${source}" x="${88-artWidth/2}" y="${88-artHeight}" width="${artWidth}" height="${artHeight}" preserveAspectRatio="none"/>
      <path d="M49 91h78" stroke="#d6aa75" stroke-opacity=".35"/>`)
  }
  const rows=t+1,y=85-(27+rows*7)
  let stores=''
  for(let i=0;i<rows;i++)stores+=`<path d="M${x+7} ${y+9+8*i}h${width-14}" stroke="#efc787" stroke-opacity=".8" stroke-width="3"/>`
  return make(scene+shadow+`<path d="M${x+width} ${y}l12 8v${85-y-8}l-12 5z" fill="#654d46" stroke="#443a3b" stroke-width="2"/>
    <rect x="${x}" y="${y}" width="${width}" height="${85-y}" rx="2" fill="#96744f" stroke="#544445" stroke-width="2"/>
    <path d="M${x-6} ${y+3}L88 ${y-16}l${width/2+10} 20z" fill="#b79c6d" stroke="#5e5553" stroke-width="2"/>
    ${stores}<path d="M${x+8} 66h${width-16}v18H${x+8}z" fill="#3a4143"/>
    <rect x="${x+13}" y="70" width="13" height="12" rx="1" fill="#d6a16a"/><rect x="${x+28}" y="73" width="13" height="9" rx="1" fill="#b1b6ae"/>
    <rect x="${x+43}" y="68" width="9" height="14" rx="1" fill="#d89166"/>`)
}
