import {organizationArt} from './organization-art.ts'

const custom={
  pan:'<path d="m5 13 17-5 17 6 17-5v34l-17 5-17-6-17 5z" fill="#8bb7ac" stroke="#293844" stroke-width="2.5" stroke-linejoin="round"/><path d="m22 8 17 6v34l-17-6z" fill="#789ca0"/><path d="m8 30 10-8 11 3 6 10 13-11 6 3" fill="none" stroke="#d6ede0" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="3 4"/><path d="m37 21 5-11 5 11-5 9z" fill="#ffe1a1" stroke="#61453e" stroke-width="1.8"/><path d="M22 10v30m17-24v30" stroke="#4d7477" stroke-width="1.5" opacity=".6"/>',
  work:'<rect x="12" y="8" width="36" height="41" rx="4" fill="#53657d" stroke="#2b3243" stroke-width="2"/><path d="M17 13h26v31H17Z" fill="#dcc9a4"/><rect x="23" y="5" width="15" height="9" rx="3" fill="#a6cdd3" stroke="#435e6c" stroke-width="2"/><path d="m21 22 2 2 4-5m-6 13 2 2 4-5" fill="none" stroke="#376c65" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 22h8m-8 10h8M21 40h17" stroke="#8b7661" stroke-width="2" stroke-linecap="round"/><circle cx="47" cy="39" r="9" fill="#8bb8ad" stroke="#344957" stroke-width="2"/><path d="M47 34v5l3 2" fill="none" stroke="#273b49" stroke-width="2" stroke-linecap="round"/>',
  org:'<path d="M31 15v9m-18 7v-7h36v7m-18-7v7" fill="none" stroke="#c4aaeb" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="21" y="5" width="20" height="13" rx="3" fill="#d2b66e" stroke="#4f3c48" stroke-width="2"/><rect x="5" y="30" width="16" height="15" rx="3" fill="#849cba" stroke="#384352" stroke-width="2"/><rect x="23" y="30" width="16" height="15" rx="3" fill="#a593c6" stroke="#493d66" stroke-width="2"/><rect x="41" y="30" width="16" height="15" rx="3" fill="#82b8a7" stroke="#375d59" stroke-width="2"/><path d="M11 35h4m14 0h4m14 0h4M27 10h8" stroke="#eee4d2" stroke-width="2" stroke-linecap="round"/>',
  market:'<path d="M7 23 31 7l24 16v24H7z" fill="#9f7762" stroke="#3b3039" stroke-width="2.5" stroke-linejoin="round"/><path d="M5 25 31 7l26 18M9 44h44" fill="none" stroke="#ecc18b" stroke-width="3.4" stroke-linejoin="round"/><path d="M16 26h30v19H16z" fill="#4e4250" stroke="#664b4a" stroke-width="2"/><path d="M17 38h12v8H17Zm13 0h15v8H30Zm-7-9h14v8H23z" fill="#e0a66c" stroke="#6a4b44" stroke-width="1.6"/><path d="M22 42h3m11 0h3m-10-9h3" stroke="#fae4a9" stroke-width="1.7" stroke-linecap="round"/>',
  recruit:'<path d="M5 21h51v23H5z" fill="#7a507d" stroke="#322842" stroke-width="2"/><path d="M5 21h51v8H5z" fill="#b184c3" stroke="#463452" stroke-width="2"/><path d="m23 21 14 0v23H23z" fill="#deae6e" stroke="#76503e" stroke-width="2"/><path d="m30 21-11-7q-6-7 1-9 8 1 10 16zm0 0 11-7q6-7-1-9-8 1-10 16z" fill="#f1d396" stroke="#8b6347" stroke-width="2" stroke-linejoin="round"/><path d="m47 12 3-5 2 5 5 2-5 2-2 5-3-5-4-2Z" fill="#ffeab6"/>',
  saveMenu:'<path d="M13 7h30l8 8v30H13z" fill="#72909e" stroke="#283846" stroke-width="2.5" stroke-linejoin="round"/><path d="M20 7h20v14H20z" fill="#bbcbd1" stroke="#4f6875" stroke-width="2"/><path d="M33 8h4v9h-4z" fill="#536771"/><rect x="19" y="27" width="26" height="18" rx="2" fill="#ddc598" stroke="#756656" stroke-width="2"/><path d="M24 33h16m-16 6h11" stroke="#8d7762" stroke-width="2" stroke-linecap="round"/>',
} as const
const art={dig:'dig','ore-mine':'gold',construction:'build',forge:'smelt',roster:'officer'} as const

export function paintToolbar(element:HTMLElement){
  for(const button of element.querySelectorAll<HTMLButtonElement>('button')){
    const name=button.id
    let picture:SVGSVGElement
    if(Object.hasOwn(art,name))picture=organizationArt(art[name as keyof typeof art])
    else if(Object.hasOwn(custom,name)){
      picture=document.createElementNS('http://www.w3.org/2000/svg','svg')
      picture.setAttribute('viewBox','0 0 62 55')
      picture.innerHTML='<ellipse cx="31" cy="48" rx="24" ry="4" fill="#161c2b" opacity=".68"/>'+custom[name as keyof typeof custom]
    }else continue
    picture.setAttribute('aria-hidden','true')
    picture.setAttribute('focusable','false')
    picture.classList.add('toolbar-picture')
    button.replaceChildren(picture)
  }
}
