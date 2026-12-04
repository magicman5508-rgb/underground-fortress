import portraits from './art/officer-painted-atlas.webp?url'

// Appearance is stable for each individual, independent of their rank or where
// their card is shown. Rank affects the outer card treatment, never the face.
export function officerPortrait(id:number){
  const look=(Math.imul(id,0x45d9f3b)^(id>>>3))>>>0
  const index=look%6
  const portrait=document.createElement('span')
  portrait.className='guild-portrait guild-painted-portrait'
  portrait.setAttribute('aria-hidden','true')
  portrait.style.backgroundImage='url("'+portraits+'")'
  portrait.style.backgroundSize='300% 200%'
  portrait.style.backgroundPosition=index%3*50+'% '+Math.floor(index/3)*100+'%'
  return portrait
}
