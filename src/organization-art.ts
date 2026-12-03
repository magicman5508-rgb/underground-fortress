import {pickaxePicture} from './forge-visual.ts'
import type {Job} from './organization.ts'
import type {Role} from './world.ts'

const palette={iron:['#a2b9cf','#e1eeff','#506d86'],coal:['#6e678b','#aaa1c8','#38354b'],
  copper:['#c77a59','#ffc4a3','#81483e'],gold:['#e8b154','#fff1a5','#99612d']} as const
const ore=(job:keyof typeof palette)=>{
  const [base,light,shade]=palette[job]
  return `<path d="M6 36l7-13 14-3 8 6 10-2 11 10-3 12H11Z" fill="${base}" stroke="#292734" stroke-width="2"/>
    <path d="m13 23 14-3-3 9-12 6-6 1zm22 3 10-2 7 6-12 4z" fill="${light}"/>
    <path d="m11 43 14-8 12 5 16-6 2 9-3 3H11z" fill="${shade}"/>
    <path d="m24 26 6 3m11 3 7-2" stroke="#fdf6dc" stroke-opacity=".56" stroke-width="2"/>`
}
const art={
  dig:'<path d="M7 45V27C7 13 17 6 31 6s24 10 24 23v16H43V29c0-7-4-11-12-11s-12 4-12 11v16Z" fill="#a16c58" stroke="#2c2734" stroke-width="2"/><path d="M12 26C14 15 21 11 31 11s18 6 20 17M30 12v6m-14 3 6 3m23-3-6 3" fill="none" stroke="#e6aa78" stroke-width="3"/><path d="m24 37 17-9 3 4-17 9z" fill="#bc8861"/><path d="m29 36-3-5-10 5-1 4 5 3z" fill="#aed0dd" stroke="#485465" stroke-width="2"/>',
  haul:'<path d="M6 40h48v5H6Z" fill="#5f9e91" stroke="#273739" stroke-width="2"/><path d="m11 20 40 3-3 16H16Z" fill="#a47856" stroke="#3a302f" stroke-width="2"/><path d="m12 20 8-10h26l6 13zm8-10 6 12m20-12-7 12" fill="#dbb580" stroke="#645040" stroke-width="2"/><path d="M18 29h31m-30 5h29" stroke="#ecc393" stroke-width="2"/><circle cx="20" cy="43" r="5" fill="#5b6f79" stroke="#222732" stroke-width="2"/><circle cx="43" cy="43" r="5" fill="#5b6f79" stroke="#222732" stroke-width="2"/>',
  forgeSupply:'<path d="M8 23h40v20H8Z" fill="#a27451" stroke="#393137" stroke-width="2"/><path d="m8 23 8-7h32l7 7-7 20V23z" fill="#d5a472" stroke="#715244" stroke-width="2"/><path d="M18 24v18m20-18v18M10 33h37" stroke="#efbf81" stroke-width="2.6"/><path d="m37 15 14-10 7 10h-5v9h-5v-9z" fill="#95dfcc" stroke="#477470" stroke-width="2" stroke-linejoin="round"/>',
  build:'<path d="m11 47 25-38 6 4-24 38Z" fill="#a77557" stroke="#312938" stroke-width="2"/><path d="M11 45l23-34" stroke="#e4b283" stroke-width="2"/><path d="m23 12 11-9 15 5 8 10-7 8-15-6-7 4z" fill="#a8a8dc" stroke="#353149" stroke-width="2"/><path d="m26 12 10-6 13 4 5 6-8-1-10-4z" fill="#e5ddff"/><path d="M31 43h24v7H31z" fill="#987178" stroke="#372d40" stroke-width="2"/>',
  smelt:'<path d="M10 30V20C10 11 20 7 30 7s19 6 19 16v19H10Z" fill="#9a655a" stroke="#3b2c3b" stroke-width="2"/><path d="M18 41V26a12 12 0 0 1 24 0v15Z" fill="#392939" stroke="#e2a179" stroke-width="2"/><path d="M23 39q-7-9 6-17-2 7 3 7 5-4 3-8 10 11 2 18z" fill="#ff9e65"/><path d="M28 38q-1-4 5-9 4 5 1 9z" fill="#ffdf92"/><path d="M8 42h44v5H8z" fill="#bc8170" stroke="#473138" stroke-width="2"/>',
  worker:'<path d="M8 45q1-14 13-17h20q13 3 14 17l-8 6H15Z" fill="#66869e" stroke="#2e303d" stroke-width="2"/><path d="M20 27h23q1 11-12 14-11-3-11-14z" fill="#dca781" stroke="#52434b" stroke-width="2"/><path d="M15 25v-4C15 10 21 6 31 6s16 4 16 15v4h5v5H10v-5z" fill="#e0b76f" stroke="#443746" stroke-width="2"/><path d="M20 20Q20 9 31 9l4 3-2 8Z" fill="#ffe1a3"/><path d="M19 44h24" stroke="#b8d5df" stroke-width="3"/>',
  officer:'<path d="m14 6 33-3 5 43-33 5z" fill="#71648b" stroke="#3d3555" stroke-width="2"/><rect x="10" y="9" width="33" height="42" rx="4" fill="#38465d" stroke="#e4b977" stroke-width="2"/><path d="m18 31 8-13 8 13-8 8z" fill="#f1d391" stroke="#b98851" stroke-width="2"/><path d="m21 28 5-8 4 7-4 3zM48 16l1 4 4 1-4 2-1 4-2-4-4-2 4-1z" fill="#fff2c6"/>',
  stone:'<path d="m7 44 9-19 17-7 9 7 12 18-6 5H12z" fill="#bb9b7f" stroke="#42373b" stroke-width="2"/><path d="m16 25 17-7 9 7-10 6-20 6z" fill="#eed1aa"/><path d="m12 42 35-5 7 6-6 5H12z" fill="#8d6b62"/>',
  beds:'<path d="M5 31h50v10H5Z" fill="#a87956" stroke="#332735" stroke-width="2"/><path d="M9 18h7v17H9zM47 32h6v15h-6zM7 36h6v11H7z" fill="#d4a87d" stroke="#584338" stroke-width="2"/><path d="M15 30q3-10 13-6l7 6z" fill="#e7d5aa"/><path d="M29 25h14q9 0 10 9H27z" fill="#8bb8ab" stroke="#486c6a" stroke-width="2"/>',
}
export function organizationArt(kind:Role|Job|'worker'|'officer'|'stone'|'beds'){
  if(kind==='mine'||kind==='mixed'){
    const pick=pickaxePicture(1)
    pick.classList.add('organization-art')
    return pick
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 62 55')
  svg.setAttribute('aria-hidden','true')
  svg.classList.add('organization-art')
  const shape=kind==='iron'||kind==='coal'||kind==='copper'||kind==='gold'?ore(kind):art[kind]
  svg.innerHTML='<ellipse cx="31" cy="48" rx="26" ry="4" fill="#121722" opacity=".6"/>'+shape
  return svg
}
