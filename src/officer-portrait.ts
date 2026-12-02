// Original, compact portraits for the guild records. The ID keeps the same look
// when a recruit becomes an officer; rarity only colors the frame in the UI.
const palettes=[
  ['#e5be90','#925c4a','#8b6746','#f0b95e','#2e5360'],
  ['#c38a67','#754d46','#527075','#aad9b6','#50485c'],
  ['#ae7b5e','#654536','#705881','#dcb5e6','#385261'],
  ['#edc7ac','#a96e5d','#795c49','#f2ce90','#55526d'],
  ['#926347','#594438','#496a65','#a9e4c1','#584653'],
  ['#dfab85','#7b5345','#726145','#e0c678','#466073'],
]
const xml='http://www.w3.org/2000/svg'

export function officerPortrait(id:number){
  const look=(Math.imul(id,0x45d9f3b)^(id>>>3))>>>0
  const [skin,shade,helmet,light,jacket]=palettes[look%palettes.length]
  const svg=document.createElementNS(xml,'svg')
  svg.setAttribute('class','guild-portrait')
  svg.setAttribute('viewBox','0 0 44 48')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('focusable','false')
  const paint=(d:string,fill:string)=>{
    const shape=document.createElementNS(xml,'path')
    shape.setAttribute('d',d);shape.setAttribute('fill',fill)
    svg.append(shape)
  }
  paint('M0 0H44V48H0Z','#19232c')
  paint('M0 18L10 9L17 17L31 5L44 17V48H0Z','#334359')
  paint('M0 25L9 21L15 29L33 16L44 22V48H0Z','#263648')
  paint('M4 8L6 4L8 8L6 12ZM34 13L37 8L39 13L37 18Z',light)
  paint('M0 48V44L10 35L17 33H27L35 35L44 44V48Z',jacket)
  paint('M17 29H27V37L22 40L17 36Z',shade)
  paint('M11 18L14 13L31 13L34 19L32 30L28 35H18L13 30Z',skin)
  paint('M29 18L33 19L32 30L28 35H23L28 29Z',shade)
  paint((look&4)?'M12 16V12L17 7H28L34 13L35 18H10Z':'M10 17L12 12L17 8L25 6L31 9L35 14L36 19H9Z',helmet)
  paint('M9 18H36L34 21H11Z',light)
  paint('M19 13L22 10L25 13V18H19Z','#332a27')
  paint('M20 14L22 12L24 14L22 17Z','#ffefb9')
  paint('M15 23H19V25H16ZM25 23H29L28 25H25Z','#251f2c')
  paint((look&8)?'M16 29H20L22 31L24 29H28L27 33H17Z':'M19 30H25L24 32H20Z',shade)
  paint('M0 44L11 38L16 43L22 40L28 43L33 38L44 44V48H0Z','#28343f')
  paint('M10 40H13V47H10ZM31 40H34V47H31Z',light)
  return svg
}
