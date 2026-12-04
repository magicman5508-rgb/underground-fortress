import {forgeCrewSlots,forgeOrderReady,forgeOutputFull,forgeWorkstations} from './facilities.ts'
import type {World} from './world.ts'

type CrewState='vacant'|'idle'|'working'|'materials'|'storage'|'paused'
const labels:Record<CrewState,string>={vacant:'빈자리',idle:'대기',working:'작업 중',materials:'자재 대기',storage:'입고 대기',paused:'일시정지'}

export function forgeCrewStatus(world:World,paused=false,forge=world.forge){
  const order=forge?.queue[0]
  const state:CrewState=world.over||paused?'paused':!order?'idle':!forgeOrderReady(order)?'materials':
    forge&&forgeOutputFull(world,order)?'storage':'working'
  return forgeWorkstations(world,undefined,forge).map(({worker,at})=>{
    if(!worker||worker.next!==null||worker.at!==at)return {state:'vacant' as const}
    return {state,worker:{id:worker.id,name:worker.name}}
  })
}

function node<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string,text?:string){
  const element=document.createElement(tag)
  if(cls)element.className=cls
  if(text!==undefined)element.textContent=text
  return element
}

function portrait(id?:number){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 36 34')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('focusable','false')
  const paint=(shape:string,color:string)=>{
    const path=document.createElementNS(svg.namespaceURI,'path')
    path.setAttribute('d',shape);path.setAttribute('fill',color);svg.append(path)
  }
  if(id===undefined){
    paint('M5 8H14L24 12H31V15L24 18H19V23L24 27H11L15 23V18H10L5 13Z','#747789')
    paint('M3 27H31V30H3Z','#55596a')
  }else{
    const tone=['#efc89d','#a86f55','#cb926e','#d7a180'][id%4]
    paint('M5 30V25L10 20H24L29 25V30Z','#a14b44')
    paint('M10 10H25V21L22 25H14L10 21Z',tone)
    paint('M9 13V8L13 4H22L26 8V13Z','#c56658')
    paint('M7 12H28V15H7Z','#ffaca0')
    paint('M13 16H16V19H13ZM21 16H24V19H21Z','#302333')
    paint('M12 16H17V20H12ZM20 16H25V20H20Z','#d49d6b')
    paint('M13 17H16V19H13ZM21 17H24V19H21Z','#302333')
    paint('M13 25H23L25 31H10Z','#584856')
    paint('M26 27L32 21 33 23 28 28 30 28 35 24 36 26 31 32 27 33Z','#ffc28b')
  }
  return svg
}

export function forgeCrewView(){
  const section=node('section','forge-crew')
  section.setAttribute('aria-label','제련소 대장장이')
  const heading=node('div','forge-crew-header')
  const count=node('strong','forge-crew-count')
  const list=node('ul','forge-crew-slots')
  heading.append(node('h3','','대장장이'),count)
  section.append(heading,list)
  let rendered=''
  function update(world:World,paused=false,forge=world.forge){
    const slots=forgeCrewStatus(world,paused,forge)
    const occupied=slots.filter(slot=>slot.worker).length
    const capacity=forge?forgeCrewSlots(forge):0
    const signature=JSON.stringify([capacity,slots])
    if(rendered!==signature){
      rendered=signature
      count.textContent=occupied+' / '+capacity
      count.setAttribute('aria-label','현장 '+occupied+'명, 정원 '+capacity+'명')
      list.replaceChildren(...slots.map(({state,worker},index)=>{
        const item=node('li','forge-crew-slot')
        item.dataset.state=state
        const status=labels[state],name=worker?.name??status
        item.setAttribute('aria-label',(index+1)+'번 작업대 · '+(worker?name+' · '+status:status))
        const description=node('span','forge-crew-description')
        description.append(node('strong','',name))
        if(worker)description.append(node('small','',status))
        item.append(portrait(worker?.id),description)
        return item
      }))
    }
    return occupied
  }
  return {section,update}
}
