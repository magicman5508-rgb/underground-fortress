import {durationText,secondsPerUnit} from './rate-format.ts'
import {pickaxePicture} from './forge-visual.ts'
import {ingotNames,materials} from './expedition.ts'
import {forgeLoad,forgeOrderReady,forgeProgressPercent,queueLimit,stoneRecipeType,type Forge,type ForgeOrder} from './facilities.ts'

type QueueStatus={workers:number;onSite:number;couriers:number;inTransit:number;staffed:boolean;over:boolean;paused?:boolean;storageFull?:boolean;upgrading?:boolean;timing?:{secondsPerUnit:number;nextSeconds:number}}
export function forgeQueueStatus(forge:Forge,status:QueueStatus){
  if(!forge.queue.length)return '예약된 제련이 없어요.'
  if(status.over)return '회차가 종료됐어요.'
  if(status.upgrading)return '증축 중 · 예약과 제작 진행률 보존'
  if(status.paused)return '일시정지'
  if(status.storageFull)return forge.queue[0].type===stoneRecipeType?'석재 보관 칸 가득 참':'주괴 보관 칸 가득 참'
  if(!forgeOrderReady(forge.queue[0]))return status.couriers||status.inTransit?
    '제련 자재 도착 대기':'운반파트의 제련보급팀에 인부를 배치하세요.'
  if(status.staffed&&!status.onSite)return status.workers?'제련팀 도착 대기':'제련팀에 인부를 배치하세요.'
  return '제련 중'
}

export const forgeQueueProgress=forgeProgressPercent
const text=(target:HTMLElement,value:string)=>{
  if(target.textContent!==value)target.textContent=value
}
const make=<K extends keyof HTMLElementTagNameMap>(tag:K,className:string)=>{
  const node=document.createElement(tag)
  if(className)node.className=className
  return node
}

const metalColors=['#f6c96f','#c6d2e6','#e69368']
export function ingotIcon(type:number){
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 32 24')
  svg.setAttribute('aria-hidden','true')
  const add=(shape:string,color:string,opacity?:string)=>{
    const path=document.createElementNS(ns,'path')
    path.setAttribute('d',shape)
    path.setAttribute('fill',color)
    if(opacity)path.setAttribute('opacity',opacity)
    svg.append(path)
  }
  add('M3 17 L8 7 L23 5 L29 13 L26 20 L9 22 Z',metalColors[type]??metalColors[1])
  add('M3 17 L8 7 L23 5 L29 13 L13 16 Z','#fff','.42')
  add('M13 16 L29 13 L26 20 L9 22 Z','#33222e','.24')
  add('M8 8 L21 6 L25 9 L13 11 Z','#fff','.66')
  return svg
}

function stoneQueueIcon(){
  const svg=ingotIcon(0)
  const ns='http://www.w3.org/2000/svg'
  const rock=document.createElementNS(ns,'path')
  rock.setAttribute('fill','#e6bc91')
  rock.setAttribute('d','M3 20 L8 8 L14 4 L23 7 L30 20 Z')
  svg.replaceChildren(rock)
  return svg
}

function tile(order:ForgeOrder,onCancel?:((order:ForgeOrder,label:string)=>void)){
  const node=make('li','forge-queue-tile')
  const stage=make('span','forge-queue-stage')
  const picture=make('div','forge-queue-icon')
  const count=make('strong','forge-queue-quantity')
  picture.append(order.pickaxe?pickaxePicture(order.pickaxe.material):order.type===stoneRecipeType?stoneQueueIcon():ingotIcon(order.type),count)
  const name=make('strong','forge-queue-metal')
  name.textContent=order.pickaxe?materials[order.pickaxe.material].name+' 곡괭이':order.type===stoneRecipeType?'석재':ingotNames[order.type]??'주괴'
  const progress=make('progress','forge-queue-progress')
  progress.max=100
  progress.setAttribute('aria-label',name.textContent+' 다음 한 개 제작 진행률')
  const detail=make('small','forge-queue-detail')
  node.append(stage,picture,name,progress,detail)
  const cancel=make('button','forge-queue-cancel')
  if(onCancel){
    cancel.type='button'
    cancel.textContent='취소'
    cancel.setAttribute('aria-label',name.textContent+' 예약 취소')
    cancel.onclick=()=>onCancel(order,name.textContent??'제련')
    node.append(cancel)
  }
  return {node,stage,count,progress,detail,cancel}
}
type Tile=ReturnType<typeof tile>

export function forgeQueueView(onCancel?:((order:ForgeOrder,label:string)=>void)){
  const section=make('section','forge-queue')
  section.setAttribute('aria-label','제련 대기열')
  const header=make('div','forge-queue-header')
  const heading=make('h3','')
  heading.textContent='제련 대기열'
  const capacity=make('span','forge-queue-capacity')
  const list=make('ol','forge-queue-strip')
  list.setAttribute('aria-label','예약 순서')
  list.tabIndex=0
  const state=make('p','forge-queue-state')
  state.setAttribute('aria-live','polite')
  header.append(heading,state,capacity)
  const timing=make('div','forge-queue-timing')
  const rate=make('strong','forge-output-rate')
  rate.title='현장 작업 인원 기준 · 게임 시간'
  const eta=make('small','forge-output-eta')
  eta.title='다음 완성 예상 · 게임 시간'
  timing.hidden=true
  timing.append(rate,eta)
  section.append(header,timing,list)
  let visible=new Map<ForgeOrder,Tile>()
  function update(forge:Forge,status:QueueStatus){
    const cards=new Map<ForgeOrder,Tile>()
    const keep=new Set(forge.queue)
    const reflectShift=visible.size!==keep.size||forge.queue.some(order=>!visible.has(order))
    const left=reflectShift&&list.scrollLeft>0?list.getBoundingClientRect().left:0
    // Retain the user's current visible queue card if earlier groups complete
    // while they are reading the far end of the strip.
    const anchor=reflectShift&&list.scrollLeft>0?[...visible].find(([order,entry])=>
      keep.has(order)&&entry.node.getBoundingClientRect().right>left):undefined
    const offset=anchor?anchor[1].node.getBoundingClientRect().left-left:0
    let layoutChanged=false
    for(const [order,entry] of visible)if(!keep.has(order)){entry.node.remove();layoutChanged=true}
    for(const [index,order] of forge.queue.entries()){
      const entry=visible.get(order)??tile(order,onCancel)
      if(!visible.has(order)){list.append(entry.node);layoutChanged=true}
      cards.set(order,entry)
      const active=index===0
      const pending=order.pending??0
      const delivered=order.count-pending
      const percent=forgeQueueProgress(forge.work)
      entry.node.classList.toggle('is-current',active)
      if(active)entry.node.setAttribute('aria-current','step')
      else entry.node.removeAttribute('aria-current')
      text(entry.stage,active?'현재':index===1?'다음':String(index+1)+'번째')
      text(entry.count,'×'+order.count)
      entry.cancel.disabled=status.over
      entry.progress.hidden=!active
      if(active&&entry.progress.value!==percent)entry.progress.value=percent
      text(entry.detail,active?(delivered?percent+'% · 다음 1개':'자재 도착 대기'):
        pending?'도착 '+delivered+' / '+order.count:'자재 도착')
    }
    visible=cards
    if(layoutChanged&&anchor)list.scrollLeft+=anchor[1].node.getBoundingClientRect().left-left-offset
    list.hidden=!cards.size
    text(capacity,forgeLoad(forge)+' / '+queueLimit+'개')
    text(state,forgeQueueStatus(forge,status))
    timing.hidden=!status.timing
    if(status.timing){
      text(rate,secondsPerUnit(status.timing.secondsPerUnit))
      text(eta,status.timing.nextSeconds<=.1?'곧 완료':'다음 '+durationText(status.timing.nextSeconds))
    }
  }
  return {section,update}
}
