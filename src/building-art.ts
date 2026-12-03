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
  if(kind==='housing'){
    const h=[33,45,57,62][t],y=85-h
    let windows=''
    for(let level=0;level<(t===0?1:2);level++)for(let col=0;col<t+2;col++){
      const wx=x+8+col*(width-16)/(t+2),wy=y+9+level*15
      windows+=`<rect x="${wx}" y="${wy}" width="9" height="8" rx="1" fill="#f6c880" stroke="#2c4542" stroke-width="2"/><path d="M${wx+4.5} ${wy}v8" stroke="#705b43"/>`
    }
    return make(scene+shadow+`<path d="M${x+width} ${y}l12 7v${h-7}l-12 5z" fill="#314d50" stroke="#263a42" stroke-width="2"/>
      <rect x="${x}" y="${y}" width="${width}" height="${h}" rx="2" fill="#50746c" stroke="#263a42" stroke-width="2"/>
      <path d="M${x-6} ${y+4}L88 ${y-15}l${width/2+11} 20z" fill="#92a89e" stroke="#394d51" stroke-width="2"/>
      <path d="M${x+4} ${y+1}h${width-4}M${x+2} 74h${width-4}" stroke="#c5d2ac" opacity=".33"/>
      ${windows}<rect x="81" y="70" width="13" height="15" rx="2" fill="#32434a" stroke="#28353b" stroke-width="2"/>
      <circle cx="91" cy="78" r="1.3" fill="#ffd081"/><path d="M${x-3} 85h${width+17}" stroke="#aac3b6" opacity=".52"/>`)
  }
  if(kind==='forge'){
    const h=[26,35,47,54][t],y=85-h,chim=x+width-16
    const heat='<path d="M79 77c0-5 6-8 6-13 5 3 3 6 6 9 2-2 2-4 3-5 6 9 2 14-5 14-6 0-10-2-10-5z" fill="#f8a65d"/><path d="M86 79c-2-2 3-4 4-7 4 5 4 9 0 9z" fill="#ffe29d"/>'
    return make(scene+shadow+`<path d="M${chim} ${y+2}V${y-17}h12v22" fill="#96776a" stroke="#523c3e" stroke-width="2"/>
      <path d="M${chim-2} ${y-17}h16" stroke="#c89d83" stroke-width="4"/><path d="M${chim+6} ${y-23}q-10-6 0-10" stroke="#b5a397" stroke-opacity=".62" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M${x+width} ${y}l12 9v${h-9}l-12 5z" fill="#604548" stroke="#472f36" stroke-width="2"/>
      <rect x="${x}" y="${y}" width="${width}" height="${h}" rx="3" fill="#9c6556" stroke="#503840" stroke-width="2"/>
      <path d="M${x-5} ${y+3}l9-10h${width-8}l12 10z" fill="#c4866d" stroke="#634447" stroke-width="2"/>
      <path d="M72 85V72a16 16 0 0 1 32 0v13z" fill="#392b37" stroke="#57343b" stroke-width="3"/>
      <path d="M${x+4} ${y+10}h11M${x+width-18} ${y+10}h12" stroke="#f6bd77" stroke-width="3" opacity=".54"/>
      ${heat}<path d="M109 66l3-4m-48-2l-2-4" stroke="#ffca80" stroke-width="2" stroke-linecap="round"/>`)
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
