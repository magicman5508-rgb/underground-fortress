const svgNS='http://www.w3.org/2000/svg'
const heads=[
  ['#929087','#c3bfb1','#57595a','M10 17 13 11 24 7 35 8 46 14 49 21 44 19 38 15 29 14 21 17 16 23 10 26 13 20Z'],
  ['#a3b9c8','#e6f2f9','#4c6c84','M6 25Q9 15 22 10Q33 4 45 11L55 20 50 20 43 16Q33 11 24 16L13 25 8 29Z'],
  ['#c07c60','#ffd4ad','#803f36','M7 27Q11 17 20 12L31 8 44 10 54 16 55 22 49 21 43 17 31 15 24 20 15 24 9 30Z'],
  ['#e0aa4f','#fff0b0','#805028','M5 28Q13 14 23 11L34 7 47 10 56 17 58 22 52 23 44 17 35 16 27 18 17 25 9 30Z'],
  ['#67c6b6','#cbfff6','#38737d','M7 28 12 18 20 14 23 8 35 5 40 11 47 11 56 19 57 26 51 22 46 24 41 17 32 15 24 19 19 24 14 25 8 32Z'],
] as const
export function pickaxePicture(material:number){
  const [base,light,shade,outline]=heads[material]??heads[0]
  const svg=document.createElementNS(svgNS,'svg')
  svg.setAttribute('viewBox','0 0 62 55')
  svg.setAttribute('aria-hidden','true')
  svg.classList.add('forge-pick-picture')
  const path=(d:string,fill:string,stroke?:string)=>{
    const p=document.createElementNS(svgNS,'path')
    p.setAttribute('d',d);p.setAttribute('fill',fill)
    if(stroke){p.setAttribute('stroke',stroke);p.setAttribute('stroke-width','1.7');p.setAttribute('stroke-linejoin','round')}
    svg.append(p)
  }
  path('M30 11 37 15 19 47Q16 52 11 49L9 47 10 44 27 13Z','#9b6542','#302326')
  path('M30 13 33 15 15 46 12 46Z','#d4a678')
  path('M24 21 29 24 25 30 20 27Z','#71544a')
  path(outline,base,'#272a37')
  path('M14 20Q26 7 42 11L47 14 39 13Q27 12 14 20Z',light)
  path('M8 28Q22 14 32 14Q41 13 54 21L48 19Q38 15 31 17L21 21 13 26Z',shade)
  if(material===4)path('M28 11 34 7 38 11 32 13Z','#e8fffb')
  return svg
}
