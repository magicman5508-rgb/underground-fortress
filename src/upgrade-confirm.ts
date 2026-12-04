import {spendable} from './expedition.ts'
import {forgeAt,forgeBayCapacity,forgeLocalModel,forgeName,type ForgeKey,forgeLevel,forgeReady,forgeCrewSlots,forgeSpeed,forgeUpgrade,upgradeForge} from './facilities.ts'
import {warehouseCombinedCapacity,warehouseLevel,warehouseUpgradeCost,upgradeWarehouse} from './warehouse.ts'
import {soilResource,type World} from './world.ts'

export type UpgradeKind='forge'|'warehouse'
export type UpgradeQuote={
  kind:UpgradeKind;key:string;foundry?:ForgeKey;label:string;effect:string;note?:string;soil:number;stone:number;
  soilShort:number;stoneShort:number;iron:number;ironShort:number
}

export function upgradeQuote(world:World,kind:UpgradeKind,foundry:ForgeKey='general'):UpgradeQuote|undefined{
  if(world.over)return
  const price=(cost:{soil:number;stone:number;iron?:number})=>({...cost,iron:cost.iron??0,ironShort:Math.max(0,(cost.iron??0)-spendable(world,1,true)),
    soilShort:Math.max(0,cost.soil-spendable(world,soilResource)),stoneShort:Math.max(0,cost.stone-world.stock[4]),
  })
  if(kind==='warehouse'){
    const cost=warehouseUpgradeCost(world)
    if(!cost)return
    const level=warehouseLevel(world),next=level+1
    const before=warehouseCombinedCapacity(world),after=warehouseCombinedCapacity({...world,warehouseLevel:next})
    return {kind,key:[next,cost.soil,cost.stone,cost.iron].join('/'),label:'창고 '+level+'층 → '+next+'층',
      effect:'총 저장 한도 '+before+'개 → '+after+'개',...price(cost)}
  }
  const forge=forgeAt(world,foundry),plan=forgeUpgrade(world,foundry)
  if(!forge||!forgeReady(forge)||!plan||plan.anchor===undefined)return
  const next={...forge,kind:plan.kind,level:plan.level}
  const before=forgeSpeed(forge),after=forgeSpeed(next)
  const effect='최대 작업 인원 '+forgeCrewSlots(forge)+'명 → '+forgeCrewSlots(next)+'명'+
    (after>before?' · 제작 속도 '+before.toFixed(2)+'배 → '+after.toFixed(2)+'배':'')+
    (forgeLocalModel(world)?(foundry==='stone'?' · 가공':' · 제련')+' 보관 '+forgeBayCapacity(forge)+'개 → '+forgeBayCapacity(next)+'개':'')
  return {kind,foundry,key:[foundry,plan.level,forge.anchor,plan.anchor,plan.cost.soil,plan.cost.stone].join('/'),
    label:(foundry==='general'?'제련소':forgeName(foundry))+' Lv.'+forgeLevel(forge)+' → Lv.'+plan.level,effect,
    note:(plan.relocates?'제련소를 전용 부지로 옮겨요. ':'')+'제작 대기열과 진행률은 그대로예요.',
    ...price(plan.cost)}
}

export function applyConfirmedUpgrade(world:World,quote:UpgradeQuote){
  const fresh=upgradeQuote(world,quote.kind,quote.foundry)
  if(!fresh||fresh.key!==quote.key||fresh.soilShort||fresh.stoneShort||fresh.ironShort)return false
  return quote.kind==='forge'?upgradeForge(world,quote.foundry):upgradeWarehouse(world)
}

export function upgradeConfirmation(world:()=>World,resourceIcon:(id:number)=>SVGSVGElement,ingotIcon:(id:number)=>SVGSVGElement){
  const make=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{
    const element=document.createElement(tag)
    if(text!==undefined)element.textContent=text
    return element
  }
  const dialog=make('dialog')
  dialog.id='upgrade-confirm'
  dialog.setAttribute('aria-labelledby','upgrade-confirm-title')
  const heading=make('h2','업그레이드 확인')
  heading.id='upgrade-confirm-title'
  const facility=make('strong'),effect=make('p'),note=make('small')
  const materials=make('div')
  materials.className='upgrade-confirm-materials'
  const chip=(id:number,label:string,ingot=false)=>{
    const item=make('span'),value=make('b')
    item.className='building-material'
    item.append(ingot?ingotIcon(id):resourceIcon(id),make('span',label),value)
    materials.append(item)
    return {item,value}
  }
  const soil=chip(soilResource,'흙'),stone=chip(4,'석재'),iron=chip(1,'철괴',true)
  const status=make('p')
  status.className='upgrade-confirm-status'
  status.setAttribute('role','status')
  const actions=make('div'),cancel=make('button','취소'),apply=make('button','업그레이드 확인')
  cancel.type=apply.type='button'
  cancel.autofocus=true
  apply.className='primary'
  actions.className='upgrade-confirm-actions'
  actions.append(cancel,apply)
  dialog.append(heading,facility,effect,note,materials,status,actions)
  document.body.append(dialog)

  let pending:{quote:UpgradeQuote;world:World;done:()=>void}|undefined
  const close=()=>{
    pending=undefined
    if(dialog.open)dialog.close()
  }
  const set=(element:HTMLElement,text:string)=>{if(element.textContent!==text)element.textContent=text}
  const refresh=()=>{
    if(!dialog.open||!pending)return
    const state=world(),expected=pending.quote,fresh=state===pending.world?upgradeQuote(state,expected.kind,expected.foundry):undefined
    const stale=!fresh||fresh.key!==expected.key
    soil.item.classList.toggle('is-short',!!fresh?.soilShort)
    stone.item.classList.toggle('is-short',!!fresh?.stoneShort)
    iron.item.classList.toggle('is-short',!!fresh?.ironShort)
    set(status,stale?'시설 상태가 바뀌었어요. 다시 선택해 주세요.':[
      fresh.soilShort?'흙 '+fresh.soilShort+'개 부족':'',fresh.stoneShort?'석재 '+fresh.stoneShort+'개 부족':'',fresh.ironShort?'철괴 '+fresh.ironShort+'개 부족':'',
    ].filter(Boolean).join(' · '))
    apply.disabled=stale||!!fresh?.soilShort||!!fresh?.stoneShort||!!fresh?.ironShort
  }
  cancel.onclick=close
  dialog.addEventListener('cancel',event=>{event.preventDefault();close()})
  apply.onclick=()=>{
    const selected=pending
    if(!selected||!dialog.open||selected.world!==world()||!applyConfirmedUpgrade(selected.world,selected.quote)){refresh();return}
    close()
    selected.done()
  }
  return {close,refresh,open(kind:UpgradeKind,done:()=>void,foundry:ForgeKey='general'){
    if(dialog.open)return
    const state=world(),quote=upgradeQuote(state,kind,foundry)
    if(!quote)return
    pending={quote,world:state,done}
    set(facility,quote.label);set(effect,quote.effect);set(note,quote.note??'')
    note.hidden=!quote.note
    set(soil.value,String(quote.soil));set(stone.value,String(quote.stone))
    set(iron.value,String(quote.iron))
    // Inline display is needed because the material class defines its own display.
    soil.item.style.display=quote.soil?'':'none'
    stone.item.style.display=quote.stone?'':'none'
    iron.item.style.display=quote.iron?'':'none'
    dialog.showModal()
    refresh()
  }}
}
