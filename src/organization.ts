import {hasRelic,pickaxeBonus} from './expedition.ts'
import {recruit,type Profile} from './recruit.ts'
import {surfaceCells,surfaceChoices,surfaceFits} from './facilities.ts'
import {addWorker,cancelOrder,soilResource,xAt,yAt,idAt,columns,rows,surface,type World,type Worker,type Team,type Part,type Role} from './world.ts'

export const teamLimit=20
export const reserveLimit=3
export const organizationCap=1
export const equipmentShare=.25
export const workerCost={stone:1}
export const batchSizes=[1,5,10] as const
export type BatchSize=typeof batchSizes[number]
export type Job='mixed'|'dig'|'mine'|'iron'|'copper'|'gold'|'coal'|'haul'|'build'|'smelt'|'forgeSupply'
export const jobNames:Record<Job,string>={mixed:'굴착·채굴·시공',dig:'흙 굴착',mine:'광석 채굴',iron:'철광석 채굴',copper:'구리광석 채굴',gold:'금광석 채굴',coal:'석탄 채굴',haul:'운반',build:'시설 건설',smelt:'광석 제련',forgeSupply:'창고에서 제련소로 광석·석탄 운반'}
export const oreJobs:Partial<Record<Job,number>>={gold:0,iron:1,copper:2,coal:3}
export type Position='leader'|`part:${number}`|`team:${number}`
export type Officer={id:number;name:string;profile:Profile;position:Position|null;locked:boolean;pickaxe:number|null;legacy:boolean}
export type Candidate={id:number;name:string;profile:Profile}
export type Housing={id:number;anchor:number;kind:number;progress:number;surface?:true;level?:number}
export const housingTypes=[
  {name:'소형 숙소',beds:4,width:2,height:1,soil:8,stone:2,iron:0,seconds:25},
  {name:'중형 숙소',beds:8,width:3,height:2,soil:18,stone:5,iron:2,seconds:45},
  {name:'대형 숙소',beds:16,width:4,height:2,soil:32,stone:8,iron:5,seconds:70},
]
export function founder(id:number):Officer{
  return {id,name:'윤서',position:'leader',locked:false,pickaxe:null,legacy:false,
    profile:{rarity:0,perks:[{id:0,value:5},{id:8,value:8},{id:17,value:8},{id:31,value:5},{id:56,value:5}],traits:[],slot:null,attempts:0,pending:null}}
}
export function positions(world:World):{id:Position;name:string}[]{
  return [{id:'leader',name:'총괄 리더'},...world.parts.map(p=>({id:`part:${p.id}` as const,name:p.name+' · 파트장'})),
    ...world.teams.map(t=>({id:`team:${t.id}` as const,name:t.name+' · 팀장'}))]
}
export const officerAt=(world:World,position:Position)=>world.officers.find(o=>o.position===position)
export const positionName=(world:World,position:Position|null)=>positions(world).find(p=>p.id===position)?.name??'미임명'
export const reserveCount=(world:World)=>world.officers.filter(o=>o.position===null).length
export function newOfficer(world:World,name:string,profile:Profile,legacy=false):Officer{
  const officer={id:world.serial++,name,profile,position:null,locked:legacy,pickaxe:null,legacy}
  world.officers.push(officer)
  return officer
}
export function appoint(world:World,officer:Officer,position:Position|null){
  if(world.over||!world.officers.includes(officer)||officer.position===position)return false
  if(!position&&reserveCount(world)>=reserveLimit)return false
  if(position&&!positions(world).some(slot=>slot.id===position))return false
  const sitting=position?officerAt(world,position):undefined
  if(sitting?.locked)return false
  if(sitting){
    // An assigned officer can swap seats. A reserve officer frees a reserve
    // slot by taking the position, so the displaced incumbent is retained.
    sitting.position=officer.position
    sitting.pickaxe=null
  }
  officer.position=position
  if(!position)officer.pickaxe=null
  return true
}
export function dismiss(world:World,officer:Officer){
  if(world.over||officer.locked||!world.officers.includes(officer))return false
  world.officers=world.officers.filter(o=>o!==officer)
  return true
}
export function cardsMissing(world:World,count:BatchSize){
  return world.ingots.map(amount=>Math.max(0,count-amount))
}
const cardNames=['서진','태오','하린','민재','예린','지후','수아','도윤','유나','지민','소율','준호']
export function drawCards(world:World,count:BatchSize,random=Math.random){
  if(world.over||!batchSizes.includes(count)||world.cards.length||cardsMissing(world,count).some(Boolean))return false
  world.cards=Array.from({length:count},()=>{
    const id=world.serial++
    return {id,name:cardNames[id%cardNames.length]+' '+id,profile:recruit(random)}
  })
  world.ingots=world.ingots.map(amount=>amount-count)
  return true
}
export function keepCard(world:World,id:number,position:Position|null=null,replace=false){
  const candidate=world.cards.find(c=>c.id===id)
  if(world.over||!candidate||(!position&&reserveCount(world)>=reserveLimit))return false
  if(position&&!positions(world).some(slot=>slot.id===position))return false
  const incumbent=position?officerAt(world,position):undefined
  if(incumbent&&(incumbent.locked||!replace))return false
  if(incumbent)dismiss(world,incumbent)
  world.officers.push({...candidate,position,locked:false,pickaxe:null,legacy:false})
  world.cards=world.cards.filter(c=>c.id!==id)
  return true
}
export function discardCards(world:World,ids:number[]){
  if(world.over)return false
  const selected=new Set(ids),count=world.cards.length
  world.cards=world.cards.filter(c=>!selected.has(c.id))
  return count!==world.cards.length
}

export const jobsFor=(role:string,specialized=false):Job[]=>role==='haul'?['haul','forgeSupply']:role==='build'?['build']:role==='smelt'?['smelt']:role==='dig'?['dig']:specialized?['mine','iron','copper','gold','coal']:['mixed','dig','mine','iron','copper','gold','coal','build']
export const partPresets:Record<Role,string>={mine:'광산',dig:'터널굴착',haul:'운반',build:'건설',smelt:'제련'}
export const teamPresets:Record<Job,string>={mixed:'종합작업',dig:'터널굴착',mine:'일반채굴',iron:'철광채굴',
  copper:'구리광채굴',gold:'금광채굴',coal:'석탄채굴',haul:'운반',build:'시설건설',smelt:'제련',forgeSupply:'제련보급'}
export const teamCategories:{label:string;jobs:Job[]}[]=[
  {label:'종합',jobs:['mixed']},{label:'터널',jobs:['dig']},
  {label:'채굴',jobs:['mine','gold','iron','copper','coal']},
  {label:'운반',jobs:['haul','forgeSupply']},{label:'건설',jobs:['build']},{label:'제련',jobs:['smelt']},
]
function letter(index:number):string{
  return (index<26?'':letter(Math.floor(index/26)-1))+String.fromCharCode(65+index%26)
}
function availableName(names:Iterable<string>,format:(index:number)=>string){
  const taken=new Set(names)
  let index=0
  while(taken.has(format(index)))index++
  return format(index)
}
export function nextPartName(world:World,role:Role){
  const prefix=partPresets[role]
  return availableName(world.parts.map(p=>p.name),index=>prefix+(index?' '+letter(index):'')+'파트')
}
export function nextTeamName(world:World,job:Job){
  return availableName(world.teams.map(t=>t.name),index=>teamPresets[job]+' '+letter(index)+'팀')
}
export function addPart(world:World,role:Role){
  if(world.over||!Object.hasOwn(partPresets,role))return undefined
  const part:Part={id:world.serial++,name:nextPartName(world,role),role}
  world.parts.push(part)
  return part
}
export function addTeam(world:World,partId:number,job:Job){
  const part=world.parts.find(p=>p.id===partId)
  if(world.over||!part||!jobsFor(part.role,world.specializedRoles).includes(job))return undefined
  const team:Team={id:world.serial++,part:partId,name:nextTeamName(world,job),job}
  world.teams.push(team)
  return team
}
export function ensureSmeltingOrganization(world:World){
  if(world.over||world.rulesVersion!==2||world.staffedSmelting)return
  world.staffedSmelting=true
  if(world.parts.some(part=>part.role==='smelt'))return
  const part=addPart(world,'smelt')
  if(part)addTeam(world,part.id,'smelt')
}
export function ensureForgeSupplyOrganization(world:World){
  if(world.over||world.rulesVersion!==2||world.forgeSupply)return
  world.forgeSupply=true
  if(world.teams.some(team=>teamJob(world,team)==='forgeSupply'))return
  const part=world.parts.find(part=>part.role==='haul')??addPart(world,'haul')
  if(part)addTeam(world,part.id,'forgeSupply')
}
export function changeTeamJob(world:World,team:Team,job:Job){
  const part=world.parts.find(p=>p.id===team.part)
  if(world.over||!world.teams.includes(team)||!part||!jobsFor(part.role,world.specializedRoles).includes(job)||teamJob(world,team)===job)return false
  team.name=nextTeamName(world,job)
  team.job=job
  return true
}
export function teamJob(world:World,team:Team|undefined):Job|undefined{
  const part=world.parts.find(p=>p.id===team?.part)
  return !part?undefined:team?.job??jobsFor(part.role,world.specializedRoles)[0]
}
export function teamCanDig(world:World,team:Team|undefined){
  const job=teamJob(world,team)
  if(world.specializedRoles)return job==='dig'&&world.parts.some(part=>part.id===team?.part&&part.role==='dig')
  return job==='mixed'||job==='dig'
}
export function teamCanMine(world:World,team:Team|undefined,ore?:number){
  if(world.specializedRoles&&!world.parts.some(part=>part.id===team?.part&&part.role==='mine'))return false
  const job=teamJob(world,team)
  if(job==='mixed'||job==='mine')return true
  const specialty=job===undefined?undefined:oreJobs[job]
  return specialty!==undefined&&(ore===undefined||specialty===ore)
}
export function teamSize(world:World,id:number|null){
  return world.workers.filter(w=>w.team===id).length
}
export function moveWorkers(world:World,from:number|null,to:number|null,count:number){
  if(world.over||from===to||!Number.isSafeInteger(count)||count<1||to!==null&&(!world.teams.some(t=>t.id===to)||teamSize(world,to)+count>teamLimit))return false
  const workers=world.workers.filter(w=>w.team===from)
  if(workers.length<count)return false
  for(const worker of workers.slice(0,count)){
    worker.team=to
    delete worker.mining
  }
  return true
}
export function removeTeam(world:World,id:number){
  if(world.over||!world.teams.some(t=>t.id===id))return false
  const members=new Set(world.workers.filter(w=>w.team===id).map(w=>'w'+w.id))
  for(const worker of world.workers)if(worker.team===id){worker.team=null;delete worker.mining}
  for(const order of world.orders.slice())if(order.target==='t'+id||members.has(order.target))cancelOrder(world,order.id)
  const leader=officerAt(world,`team:${id}`)
  if(leader){leader.position=null;leader.pickaxe=null}
  world.teams=world.teams.filter(t=>t.id!==id)
  return true
}
export function removePart(world:World,id:number){
  if(world.over||!world.parts.some(p=>p.id===id))return false
  for(const team of world.teams.filter(t=>t.part===id))removeTeam(world,team.id)
  const leader=officerAt(world,`part:${id}`)
  if(leader){leader.position=null;leader.pickaxe=null}
  world.parts=world.parts.filter(p=>p.id!==id)
  return true
}
export const baseHousingCapacity=(world:World)=>world.specializedRoles?(world.starterBeds===10?10:8):4
export const housingCapacity=(world:World)=>baseHousingCapacity(world)+world.housing.reduce((total,h)=>total+(housingReady(h)?housingTypes[h.kind].beds:0),0)
export const housingReady=(h:Housing)=>h.progress>=housingTypes[h.kind].seconds
export function housingCells(anchor:number,kind:number){
  const type=housingTypes[kind]
  if(!type||!Number.isInteger(anchor)||anchor<0||anchor>=columns*rows||xAt(anchor)+type.width>columns||yAt(anchor)+type.height>rows)return []
  return Array.from({length:type.width*type.height},(_,i)=>idAt(xAt(anchor)+i%type.width,yAt(anchor)+Math.floor(i/type.width)))
}
// A surface building's anchor remains at ground level for pathfinding and
// backwards-compatible saves. A placement encodes its base height in the row.
export const housingPlot=(h:Housing)=>h.anchor-(h.surface?h.level??0:0)*columns
function roofSupports(housing:Housing[],column:number,width:number,level:number,excluded?:number){
  return Array.from({length:width},(_,i)=>column+i).every(x=>housing.some(h=>h.id!==excluded&&h.surface&&housingReady(h)
    &&(h.level??0)+housingTypes[h.kind].height===level&&x>=xAt(h.anchor)&&x<xAt(h.anchor)+housingTypes[h.kind].width))
}
export function housingSurfacePlots(world:World,kind:number){
  const type=housingTypes[kind]
  return type?surfaceChoices(type.width).flatMap(anchor=>
    Array.from({length:surface+2-type.height},(_,level)=>anchor-level*columns).filter(plot=>housingFits(world,plot,kind))):[]
}
export function housingFits(world:World,anchor:number,kind:number){
  const type=housingTypes[kind]
  if(!type||!Number.isSafeInteger(anchor))return false
  const level=surface-yAt(anchor),column=xAt(anchor)
  if(level===0)return surfaceFits(world,anchor,type.width)
  if(level>0){
    if(level+type.height>surface+1||!surfaceCells(idAt(column,surface),type.width).length
      ||!roofSupports(world.housing,column,type.width,level))return false
    return world.housing.every(h=>{
      if(!h.surface)return true
      const base=h.level??0,x=xAt(h.anchor),shape=housingTypes[h.kind]
      return column+type.width<=x||x+shape.width<=column||level+type.height<=base||base+shape.height<=level
    })
  }
  if(world.rulesVersion===2)return false
  const cells=housingCells(anchor,kind)
  if(!cells.length||cells.some(id=>!world.cells[id]?.room))return false
  const used=new Set(world.housing.filter(h=>!h.surface).flatMap(h=>housingCells(h.anchor,h.kind)))
  return cells.every(id=>!used.has(id))
}
export function buildHousing(world:World,anchor:number,kind:number){
  const type=housingTypes[kind]
  if(world.over||!type||!housingFits(world,anchor,kind)||world.stock[soilResource]<type.soil||world.stock[4]<type.stone||world.ingots[1]<type.iron)return false
  world.stock[soilResource]-=type.soil
  world.stock[4]-=type.stone
  world.ingots[1]-=type.iron
  const level=surface-yAt(anchor)
  world.housing.push({id:world.serial++,anchor:level>0?idAt(xAt(anchor),surface):anchor,kind,progress:0,
    ...(level>=0?{surface:true as const}:{}),...(level>0?{level}:{})})
  return true
}
export function canRemoveHousing(world:World,id:number){
  return !world.over&&world.housing.some(h=>h.id===id)&&world.housing.every(h=>!h.surface||!h.level||h.id===id
    ||roofSupports(world.housing,xAt(h.anchor),housingTypes[h.kind].width,h.level,id))
}
export function removeHousing(world:World,id:number){
  if(!canRemoveHousing(world,id))return false
  world.housing=world.housing.filter(h=>h.id!==id)
  return true
}
export function housingOccupancy(world:World,id:number){
  let remaining=Math.max(0,world.workers.length-baseHousingCapacity(world))
  for(const housing of world.housing){
    const taken=housingReady(housing)?Math.min(remaining,housingTypes[housing.kind].beds):0
    if(housing.id===id)return taken
    remaining-=taken
  }
  return 0
}
export function hireWorkers(world:World,count:BatchSize){
  if(world.over||!batchSizes.includes(count)||world.workers.length+count>housingCapacity(world)||world.stock[4]<workerCost.stone*count)return false
  world.stock[4]-=workerCost.stone*count
  for(let i=0;i<count;i++)addWorker(world,null)
  return true
}
export function crowdFactor(rank:number){
  return rank<=9?1:rank<=14?.7:rank<=19?.5:.3
}
export const positionWeight=(position:Position|null)=>position==='leader'?.1:position?.startsWith('part:')?.3:position?.startsWith('team:')?.5:0

export type WorkContext={
  kind:'move'|'dig'|'mine'|'haul'|'build'|'smelt';ore?:number;depth?:number
  direction?:'horizontal'|'slope'|'vertical';loaded?:boolean
}
const active=new Set([0,1,2,3,4,5,6,7,8,9,10,11,12,16,17,18,19,20,21,22,23,24,25,26,27,28,31,33,54,56,57,58,59,60])
export const optionActive=(id:number)=>active.has(id)
const activeTraits=new Set(['지하 개척자','운송의 달인','천재 기술자','천재 지휘관','강인한 걸음','능숙한 손놀림','빈틈없는 적재','침착한 지휘'])
export const traitActive=(name:string)=>activeTraits.has(name)
function optionIds(context:WorkContext){
  const {kind,ore=-1,depth=7,direction='horizontal',loaded=false}=context
  if(kind==='move')return [direction==='vertical'?2:direction==='slope'?1:0,loaded?4:3,depth===5?5:depth<15?6:7,loaded?31:-1,57,56]
  if(kind==='dig')return [depth<10?8:9,direction==='vertical'?12:direction==='slope'?11:10,58,56]
  if(kind==='mine')return [ore>=0&&ore<4?16+ore:-1,20,21,depth>14?22:23,59,56]
  if(kind==='haul')return [ore>=0&&ore<5?24+ore:-1,60,56]
  if(kind==='smelt')return [54,56]
  return [33,56]
}
export function profileEffect(profile:Profile,context:WorkContext){
  const ids=optionIds(context),{kind}=context
  let effect=profile.perks.reduce((sum,perk)=>sum+(ids.includes(perk.id)?perk.value/100:0),0)
  for(const trait of profile.traits){
    if(trait==='지하 개척자'&&(kind==='dig'||kind==='mine'))effect+=.2
    if(trait==='운송의 달인'&&kind==='haul')effect+=.3
    if(trait==='천재 기술자'&&(kind==='build'||kind==='smelt'))effect+=.2
    if(trait==='천재 지휘관')effect+=.15
    if(trait==='강인한 걸음'&&kind==='move')effect+=.12
    if(trait==='능숙한 손놀림'&&(kind==='dig'||kind==='mine'))effect+=.1
    if(trait==='빈틈없는 적재'&&kind==='haul')effect+=.12
    if(trait==='침착한 지휘'&&kind!=='move')effect+=.1
  }
  return effect
}
export const samples:{label:string;context:WorkContext}[]=[
  {label:'얕은 굴착',context:{kind:'dig',depth:8}},{label:'깊은 굴착',context:{kind:'dig',depth:18}},
  ...['금','철','구리','석탄'].map((name,ore)=>({label:name+' 채굴',context:{kind:'mine' as const,ore,depth:14}})),
  ...['금','철','구리','석탄','석재','흙'].map((name,ore)=>({label:name+' 적재',context:{kind:'haul' as const,ore:ore===5?6:ore}})),
  {label:'적재 보행',context:{kind:'move',loaded:true}},{label:'이동',context:{kind:'move',depth:5}},
  {label:'경사 보행',context:{kind:'move',depth:9,direction:'slope'}},{label:'심층 사다리 등반',context:{kind:'move',depth:19,direction:'vertical'}},
  {label:'경사 굴착',context:{kind:'dig',depth:12,direction:'slope'}},{label:'수직 굴착',context:{kind:'dig',depth:14,direction:'vertical'}},
  ...['금','철','구리','석탄'].map((name,ore)=>({label:'심층 '+name+' 채굴',context:{kind:'mine' as const,ore,depth:18}})),
  {label:'숙소 건축',context:{kind:'build'}},{label:'제련',context:{kind:'smelt'}},
]
export function bestDuty(profile:Profile){
  return samples.reduce((best,current)=>profileEffect(profile,current.context)>profileEffect(profile,best.context)?current:best)
}
export function matchDuty(job:Job|undefined,context:WorkContext){
  if(!job)return false
  if(context.kind==='move')return true
  if(job==='haul'||job==='forgeSupply')return context.kind==='haul'
  if(job==='build')return context.kind==='build'
  if(job==='smelt')return context.kind==='smelt'
  if(job==='mixed')return context.kind!=='haul'&&context.kind!=='smelt'
  if(job==='dig')return context.kind==='dig'
  return context.kind==='mine'&&(oreJobs[job]===undefined||oreJobs[job]===context.ore)
}
export function ancestors(world:World,worker:Pick<Worker,'team'>){
  const team=world.teams.find(t=>t.id===worker.team)
  return world.officers.filter(o=>o.position==='leader'||team&&(o.position===`part:${team.part}`||o.position===`team:${team.id}`))
}


export function efficiency(world:World,team:number|null,context:WorkContext,replace?:{position:Position;officer:Officer}){
  let officers=ancestors(world,{team})
  if(replace){
    officers=officers.filter(o=>o.position!==replace.position)
    officers.push({...replace.officer,position:replace.position})
  }
  const {kind,ore=-1,depth=7}=context
  const work=officers.reduce((sum,officer)=>{
    const gear=kind==='dig'||kind==='mine'
      ?equipmentShare*(pickaxeBonus(world,officer,kind==='dig',ore,depth>9,depth>16)-1):0
    return sum+positionWeight(officer.position)*(profileEffect(officer.profile,context)+gear)
  },0)
  return 1+Math.min(organizationCap,work)
}

// Shared rounding and base capacity for the simulation, comparisons and visible effects.
export const haulCapacity=(world:World,multiplier=1)=>Math.round((hasRelic(world,0)?9:6)*multiplier)

export function shownTeamEffects(world:World,team:Team){
  const job=teamJob(world,team)
  if(!job)return []
  const best=new Map<WorkContext['kind'],{label:string;kind:WorkContext['kind'];bonus:number;extraLoad?:number}>()
  for(const {label,context} of samples){
    const {kind,loaded}=context
    if(!matchDuty(job,context)||kind==='move'&&loaded&&job!=='haul')continue
    const value=efficiency(world,team.id,context)
    const extraLoad=kind==='haul'?haulCapacity(world,value)-haulCapacity(world):undefined
    const bonus=kind==='haul'?extraLoad!/haulCapacity(world):value-1
    if(bonus<.0005||bonus<=(best.get(kind)?.bonus??0))continue
    best.set(kind,{label,kind,bonus,extraLoad})
  }
  return [...best.values()]
}

export function comparisons(world:World,candidate:Candidate){
  const officer:Officer={...candidate,position:null,locked:false,legacy:false,pickaxe:null}
  return positions(world).flatMap(slot=>{
    const incumbent=officerAt(world,slot.id)
    const teams=world.teams.filter(t=>slot.id==='leader'||slot.id===`part:${t.part}`||slot.id===`team:${t.id}`)
    const rows=teams.flatMap(team=>samples.filter(duty=>matchDuty(teamJob(world,team),duty.context)).map(duty=>{
      const normalize=(value:number)=>{
        if(duty.context.kind!=='haul')return value
        return haulCapacity(world,value)/haulCapacity(world)
      }
      const before=normalize(efficiency(world,team.id,duty.context))
      const after=normalize(efficiency(world,team.id,duty.context,{position:slot.id,officer}))
      return {team,duty,before,after,delta:after/before-1}
    }))
    const best=rows.sort((a,b)=>b.delta-a.delta)[0]
    return best?[{slot,incumbent,...best}]:[]
  }).sort((a,b)=>b.delta-a.delta)
}
