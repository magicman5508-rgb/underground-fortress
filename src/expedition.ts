import {startOfficerTutorial} from './tutorial-officer.ts'
import {warehouseIngotSpace} from './warehouse.ts'
import {queuePickaxe,queueSmelting} from './facilities.ts'
import type {Profile, Perk} from './recruit.ts'
import {rarities} from './recruit.ts'
import {resources,soilResource,type World} from './world.ts'
import {newOfficer,oreJobs,officerSlots,teamCanDig,teamCanMine,teamJob,type Officer} from './organization.ts'

// This export and the original schedule remain stable for pre-v2 saves.
export const dayLength=60
export const roundDayLength=(world:World)=>world.rulesVersion===2?150:dayLength
type TributeDue={day:number;soil:number;ironOre?:number;ingots:number[]}
export const tributeSchedule:TributeDue[]=[
  {day:5, soil:30, ingots:[0,0,0]},
  {day:8, soil:50, ingots:[0,5,0]},
  {day:11, soil:0, ingots:[0,10,5]},
  {day:14, soil:0, ingots:[0,15,10]},
  {day:17, soil:0, ingots:[3,20,15]},
  {day:20, soil:0, ingots:[5,30,25]},
]
export const ingotNames=['금괴','철괴','구리괴']
export function nextTribute(world:Pick<World,'rulesVersion'|'tribute'>,offset=0):TributeDue{
  const stage=world.tribute+offset
  if(world.rulesVersion===2&&stage===1)return {day:8,soil:50,ironOre:5,ingots:[0,0,0]}
  if(stage<tributeSchedule.length)return tributeSchedule[stage]
  const step=stage-(tributeSchedule.length-1)
  return {day:20+step*3,soil:0,ingots:[5+2*step,30+10*step,25+8*step]}
}
const tributeDeadline=(world:World)=>(nextTribute(world).day-1)*roundDayLength(world)
export const currentDay=(world:World)=>Math.floor(world.time/roundDayLength(world))+1
export const timeRemaining=(world:World)=>Math.max(0,tributeDeadline(world)-world.time)
export const earlyTributeTickets=(world:World)=>world.over?0:Math.floor(timeRemaining(world)/60)
export type TributeStack={index:number;ingot:boolean;count:number}
export type TributeAltar={stage:number;items:TributeStack[]}
export type TributeCollection={at:number;items:TributeStack[]}
type TributeCost={index:number;ingot:boolean;name:string;required:number}
function tributeCosts(due:TributeDue):TributeCost[]{
  return [
    {index:soilResource,ingot:false,name:resources[soilResource],required:due.soil},
    {index:1,ingot:false,name:resources[1],required:due.ironOre??0},
    ...due.ingots.map((required,index)=>({index,ingot:true,name:ingotNames[index],required})),
  ].filter(item=>item.required>0)
}
export function upcomingTributePreview(world:Pick<World,'rulesVersion'|'tribute'>){
  const due=nextTribute(world,1)
  return {day:due.day,resources:tributeCosts(due)}
}
export function altarItems(world:World){
  return world.tributeAltar?.stage===world.tribute?world.tributeAltar.items:[]
}
const staged=(world:World,index:number,ingot:boolean)=>altarItems(world).find(item=>item.index===index&&item.ingot===ingot)?.count??0
export const tributeReserve=(world:World,index:number,ingot=false)=>{
  if(!world.specializedRoles)return 0
  const due=nextTribute(world)
  const needed=ingot?due.ingots[index]??0:index===soilResource?due.soil:index===1?due.ironOre??0:0
  return Math.max(0,needed-staged(world,index,ingot))
}
export function spendable(world:World,index:number,ingot=false){
  return Math.max(0,(ingot?world.ingots:world.stock)[index]-tributeReserve(world,index,ingot))
}
export function altarLoad(world:World,max:number,claimed:ReadonlyMap<number,number>):TributeStack|undefined{
  if(!world.specializedRoles)return
  for(const cost of tributeCosts(nextTribute(world))){
    const {index,ingot}=cost,inventory=ingot?world.ingots:world.stock
    // Reservations reduce what's left to claim, but do not reduce a worker's carrying capacity.
    const remaining=Math.min(inventory[index],tributeReserve(world,index,ingot))-(claimed.get(tributeCargoKey(cost))??0)
    if(remaining>0)return {index,ingot,count:Math.min(max,remaining)}
  }
}
export const tributeCargoKey=(stack:Pick<TributeStack,'index'|'ingot'>)=>stack.index+(stack.ingot?10:0)
export function stageTribute(world:World,item:TributeStack){
  const inventory=item.ingot?world.ingots:world.stock
  const count=Math.min(item.count,inventory[item.index],tributeReserve(world,item.index,item.ingot))
  if(!Number.isSafeInteger(count)||count<=0||world.over)return false
  if(world.tributeAltar?.stage!==world.tribute)world.tributeAltar={stage:world.tribute,items:[]}
  const saved=world.tributeAltar.items.find(entry=>tributeCargoKey(entry)===tributeCargoKey(item))
  inventory[item.index]-=count
  if(saved)saved.count+=count
  else world.tributeAltar.items.push({...item,count})
  return true
}
export function tributeAltarStatus(world:World){
  return tributeCosts(nextTribute(world)).map(cost=>{
    const {index,ingot,required}=cost
    const placed=staged(world,index,ingot)
    const inStorage=(ingot?world.ingots:world.stock)[index]
    const needed=Math.max(0,required-placed)
    const waiting=Math.min(needed,inStorage)
    return {...cost,placed,inStorage,waiting,missing:needed-waiting}
  })
}
export type TributeRequirement={name:string;required:number;available:number;missing:number;staged?:number}
export type TributeReport={day:number;resources:TributeRequirement[]}
export function tributeReport(world:World):TributeReport{
  const due=nextTribute(world)
  const resources=tributeAltarStatus(world).map(({name,required,placed,inStorage,missing})=>(
    {name,required,available:inStorage+placed,missing,...(placed?{staged:placed}:{})}
  ))
  return {day:due.day,resources}
}
export function tributeRequirementText(report:TributeReport){
  return report.resources.map(({name,required})=>name+' '+required).join(' · ')
}
export function tributeWarning(world:World):TributeReport|null{
  if(world.over)return null
  const remaining=timeRemaining(world)
  return remaining>0&&remaining<=roundDayLength(world)+1e-8?tributeReport(world):null
}
export function showTributePopup(world:World,warning:TributeReport|null){
  return warning!==null&&world.tributeNoticeSeen!==world.tribute
}
export function acknowledgeTributePopup(world:World){
  if(!showTributePopup(world,tributeWarning(world)))return false
  world.tributeNoticeSeen=world.tribute
  return true
}
export function advanceClock(world:World,dt:number,simulate?:(elapsed:number)=>void){
  if(world.over)return false
  if(!Number.isFinite(dt)||dt<=0)return true
  let left=dt
  while(left>0){
    const remaining=timeRemaining(world)
    const reached=left+1e-8>=remaining
    const elapsed=Math.min(left,remaining)
    world.time=reached?Math.max(world.time,tributeDeadline(world)):world.time+elapsed
    if(elapsed>0)simulate?.(elapsed)
    if(!reached)return true
    // Deliveries completed in the final simulation interval count at this deadline.
    if(!payTribute(world)){
      world.tributeFailure=tributeReport(world)
      world.over=true
      return false
    }
    left-=elapsed
  }
  return true
}
export function earlyTributeNeedsHousing(world:World){
  return world.tribute===0&&!!world.starterExpansion&&!world.starterExpansion.assigned&&world.tutorial!=='skipped'
}
export function offerEarlyTribute(world:World){
  return !earlyTributeNeedsHousing(world)&&payTribute(world)
}
export function payTribute(world:World){
  const costs=tributeCosts(nextTribute(world)).map(cost=>({...cost,
    inventory:cost.ingot?world.ingots:world.stock,
    balance:Math.max(0,cost.required-staged(world,cost.index,cost.ingot)),
  }))
  if(world.over||costs.some(({inventory,index,balance})=>inventory[index]<balance))return false
  const reward=earlyTributeTickets(world)
  for(const {inventory,index,balance} of costs)inventory[index]-=balance
  if(reward>0)world.recruitTickets=Math.min(Number.MAX_SAFE_INTEGER,(world.recruitTickets??0)+reward)
  if(world.specializedRoles)world.tributeCollected={at:world.time,items:costs.map(({index,ingot,required})=>({index,ingot,count:required}))}
  delete world.tributeAltar
  world.tribute++
  if(world.tribute===1){discoverRelic(world,0);startOfficerTutorial(world)}
  if(world.tribute===2)discoverRelic(world,1)
  return true
}
export function smelt(world:World,type:number,count:number){
  if(world.rulesVersion===2)return queueSmelting(world,type,count)
  if(world.over||!Number.isInteger(type)||type<0||type>2||!Number.isSafeInteger(count)||count<1||spendable(world,type)<count||spendable(world,3)<count||warehouseIngotSpace(world,type)<count)return false
  world.stock[type]-=count
  world.stock[3]-=count
  world.ingots[type]+=count
  return true
}

export type Legacy={name:string;profile:Profile;portraitId?:number}
export const legacyKey='underground-fortress-legacy-v7'
export function snapshot(worker:Officer):Legacy {
  const profile=structuredClone(worker.profile)
  profile.pending=null
  return {name:worker.name,profile,portraitId:worker.id}
}
export function buildAltar(world:World){
  if(world.over||world.altar||world.stock[4]<6||spendable(world,1,true)<2)return false
  world.stock[4]-=6
  world.ingots[1]-=2
  world.altar=true
  return true
}
export function resurrect(world:World,legacy:Legacy|null){
  if(world.over||!world.altar||world.revived||!legacy||spendable(world,2,true)<1||!officerSlots(world))return false
  world.ingots[2]--
  newOfficer(world,legacy.name,structuredClone(legacy.profile),true)
  world.revived=true
  return true
}

export const equipmentOptions=['굴착 속도','표토 굴착','암반 굴착','금 채굴','철 채굴','구리 채굴','석탄 채굴','심층 채굴']
const ranges=[[1,8],[5,15],[10,25],[20,40],[35,60]]
export const materials=[
  {name:'석재',power:1.05,ore:4,cost:4},
  {name:'철',power:1.18,ore:1,cost:2},
  {name:'구리',power:1.28,ore:2,cost:2},
  {name:'금',power:1.4,ore:0,cost:2},
  {name:'꿈의 광물',power:1.65,ore:5,cost:1},
]
export type Pickaxe={id:number;material:number;rarity:number;perks:Perk[]}
export function rollPickaxe(id:number,material:number,random=Math.random):Pickaxe{
  let roll=Math.floor(random()*10000)
  const rolled=rarities.findIndex(level=>(roll-=level.weight)<0)
  const rarity=material===4?4:rolled
  const [min,max]=ranges[rarity]
  const pool=equipmentOptions.map((_,index)=>index)
  const perks=Array.from({length:3},()=>{
    const [id]=pool.splice(Math.floor(random()*pool.length),1)
    return {id,value:min+Math.floor(random()*(max-min+1))}
  })
  return {id,material,rarity,perks}
}
export function craft(world:World,material:number,random=Math.random){
  const recipe=materials[material]
  if(world.over||!recipe)return false
  if(world.forge||world.rulesVersion===2)return queuePickaxe(world,material,random)
  const stock=recipe.ore<3?world.ingots:world.stock
  if(spendable(world,recipe.ore,recipe.ore<3)<recipe.cost)return false
  stock[recipe.ore]-=recipe.cost
  world.pickaxes.push(rollPickaxe(world.serial++,material,random))
  return true
}
export function equip(world:World,worker:Officer,id:number|null){
  if(world.over||!world.officers.includes(worker))return false
  if(id!==null&&(!world.pickaxes.some(p=>p.id===id)||world.officers.some(w=>w!==worker&&w.pickaxe===id)))return false
  worker.pickaxe=id
  return true
}
/** Old officer equipment keeps its original command bonus. Free tools go to ordinary workers. */
export function pickaxeBonus(world:World,worker:Officer,digging:boolean,ore:number,hard:boolean,deep:boolean){
  return toolMultiplier(world.pickaxes.find(p=>p.id===worker.pickaxe),digging,ore,hard,deep)
}
export function toolMultiplier(pickaxe:Pickaxe|undefined,digging:boolean,ore:number,hard:boolean,deep:boolean){
  if(!pickaxe)return 1
  return materials[pickaxe.material].power*(1+pickaxe.perks.reduce((sum,perk)=>{
    const applies=digging?(perk.id===0||perk.id===(hard?2:1)):(ore>=0&&ore<4&&perk.id===ore+3||perk.id===7&&deep)
    return sum+(applies?perk.value/100:0)
  },0))
}

const emptyTools:ReadonlyMap<number,Pickaxe>=new Map()
type EquippedTools={
  picks:Pickaxe[];officers:(number|null)[];roles:[number,World['parts'][number]['role']][];
  teams:[number,number,World['teams'][number]['job']][];workers:[number,number|null][];
  specialists:boolean;assignments:ReadonlyMap<number,Pickaxe>;
}
const workerTools=new WeakMap<World,EquippedTools>()
export function autoWorkerTools(world:World):ReadonlyMap<number,Pickaxe>{
  if(!world.pickaxes.length)return emptyTools
  const cached=workerTools.get(world)
  const specialists=Boolean(world.specializedRoles)
  // Finished gear is immutable. Check exact inputs without serializing all
  // rolls or matching workers to every tool again on each simulation tick.
  if(cached&&cached.specialists===specialists&&
    cached.picks.length===world.pickaxes.length&&world.pickaxes.every((p,i)=>cached.picks[i]===p)&&
    cached.officers.length===world.officers.length&&world.officers.every((o,i)=>cached.officers[i]===o.pickaxe)&&
    cached.roles.length===world.parts.length&&world.parts.every((p,i)=>cached.roles[i][0]===p.id&&cached.roles[i][1]===p.role)&&
    cached.teams.length===world.teams.length&&world.teams.every((t,i)=>cached.teams[i][0]===t.id&&cached.teams[i][1]===t.part&&cached.teams[i][2]===t.job)&&
    cached.workers.length===world.workers.length&&world.workers.every((w,i)=>cached.workers[i][0]===w.id&&cached.workers[i][1]===w.team))return cached.assignments

  const reserved=new Set(world.officers.flatMap(o=>o.pickaxe===null?[]:[o.pickaxe]))
  const available=world.pickaxes.filter(pick=>!reserved.has(pick.id))
  // Score each real item against the work a crew can do. Worker IDs break ties
  // so saving/reloading or opening the organization panel never reshuffles tools.
  const pairs:{worker:number;pick:Pickaxe;score:number}[]=[]
  for(const team of world.teams){
    const digging=teamCanDig(world,team)
    const mining=teamCanMine(world,team)
    const job=teamJob(world,team)
    if(!digging&&!mining||!job)continue
    const workers=world.workers.filter(w=>w.team===team.id)
    const ore=oreJobs[job]
    const ores=ore===undefined?[0,1,2,3,4,5]:[ore]
    for(const pick of available){
      const digScore=digging?(toolMultiplier(pick,true,-1,false,false)+toolMultiplier(pick,true,-1,true,false))/2:0
      const mineScore=mining?ores.reduce((total,type)=>total+(toolMultiplier(pick,false,type,false,false)+toolMultiplier(pick,false,type,true,true))/2,0)/ores.length:0
      const score=Math.max(digScore,mineScore)
      for(const worker of workers)pairs.push({worker:worker.id,pick,score})
    }
  }
  pairs.sort((a,b)=>b.score-a.score||b.pick.rarity-a.pick.rarity||a.pick.id-b.pick.id||a.worker-b.worker)
  const assignments=new Map<number,Pickaxe>(), equipped=new Set<number>()
  for(const {worker,pick} of pairs){
    if(assignments.has(worker)||equipped.has(pick.id))continue
    assignments.set(worker,pick)
    equipped.add(pick.id)
    if(equipped.size===available.length)break
  }
  workerTools.set(world,{
    picks:[...world.pickaxes],officers:world.officers.map(o=>o.pickaxe),
    roles:world.parts.map(p=>[p.id,p.role]),teams:world.teams.map(t=>[t.id,t.part,t.job]),
    workers:world.workers.map(w=>[w.id,w.team]),specialists,assignments,
  })
  return assignments
}

export const relics=[
  {name:'운반자의 인장',description:'운반 용량 +50%'},
  {name:'돌심장',description:'굴착 속도 +20%'},
  {name:'광부의 나침반',description:'심층 광맥의 대략적인 방향 표시'},
  {name:'수정 망치',description:'채굴 속도 +25%'},
]
export const hasRelic=(world:World,id:number)=>world.activeRelics.includes(id)
export function discoverRelic(world:World,id:number){
  if(!world.relics.includes(id))world.relics.push(id)
}
export function setRelic(world:World,id:number,active:boolean){
  if(world.over||!world.relics.includes(id))return false
  if(!active){world.activeRelics=world.activeRelics.filter(value=>value!==id);return true}
  if(!hasRelic(world,id)&&world.activeRelics.length<3){world.activeRelics.push(id);return true}
  return false
}
