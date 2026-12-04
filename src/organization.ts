import {recordOfficerTutorialDraw} from './tutorial-officer.ts'
import {hasRelic,pickaxeBonus,spendable} from './expedition.ts'
import {coreOption as core,coreOptionIds,recruit,type Profile} from './recruit.ts'
import {forgeAt,forgeCrewCapacity,forgeCrewSlots,forgeEntries,forgeKeys,forgeName,teamFoundry,type ForgeKey,smeltingWorkers,surfaceCells,surfaceChoices,surfaceFits} from './facilities.ts'
import {addWorker,cancelOrder,soilResource,xAt,yAt,idAt,columns,rows,surface,type World,type Worker,type Team,type Part,type Role} from './world.ts'

export const teamLimit=20
export const officerLimit=300
export const organizationCap=1
export const equipmentShare=.25
export const workerCost={stone:1}
export function workerHireCost(world:Pick<World,'workers'|'specializedRoles'>,count:number){
  if(!Number.isSafeInteger(count)||count<0)return Infinity
  if(!world.specializedRoles)return workerCost.stone*count
  const first=world.workers.length,last=first+count
  const through20=Math.max(0,Math.min(last,20)-first)
  const through40=Math.max(0,Math.min(last,40)-Math.max(first,20))
  return through20*2+through40*4+(count-through20-through40)*6
}
export const batchSizes=[1,5,10] as const
export type BatchSize=typeof batchSizes[number]
export type Job='mixed'|'dig'|'mine'|'iron'|'copper'|'gold'|'coal'|'haul'|'build'|'smelt'|'forgeSupply'
export const jobNames:Record<Job,string>={mixed:'굴착·채굴·시공',dig:'흙 굴착',mine:'광석 채굴',iron:'철광석 채굴',copper:'구리광석 채굴',gold:'금광석 채굴',coal:'석탄 채굴',haul:'운반',build:'시설 건설',smelt:'광석 제련',forgeSupply:'제련 자재 보급·완제품 회수'}
export const oreJobs:Partial<Record<Job,number>>={gold:0,iron:1,copper:2,coal:3}
export type Position='leader'|`part:${number}`|`team:${number}`
export type Officer={id:number;name:string;profile:Profile;position:Position|null;locked:boolean;pickaxe:number|null;legacy:boolean}
export type Candidate={id:number;name:string;profile:Profile}
export type StarterExpansion={house?:true;worker?:number;assigned?:true}
export type HousingTutorialStep='housing-build'|'housing-hire'|'housing-assign'
export type Housing={id:number;anchor:number;kind:number;progress:number;surface?:true;level?:number}
export const housingTypes=[
  {name:'소형 숙소',beds:4,width:2,height:1,soil:8,stone:2,iron:0,seconds:25},
  {name:'중형 숙소',beds:8,width:3,height:2,soil:18,stone:5,iron:2,seconds:45},
  {name:'대형 숙소',beds:16,width:4,height:2,soil:32,stone:8,iron:5,seconds:70},
]
const specialistHousingCosts=[
  {soil:12,stone:4,iron:0},
  {soil:0,stone:12,iron:3},
  {soil:0,stone:21,iron:7},
] as const
export function housingBuildCost(world:Pick<World,'specializedRoles'>,kind:number){
  return world.specializedRoles?specialistHousingCosts[kind]:housingTypes[kind]
}
export function canAffordHousing(world:World,kind:number){
  const cost=housingBuildCost(world,kind)
  return !!cost&&!world.over&&spendable(world,soilResource)>=cost.soil&&world.stock[4]>=cost.stone&&spendable(world,1,true)>=cost.iron
}

export function housingTutorialTeam(world:World){
  return world.teams.find(team=>teamCanDig(world,team))
}
export function housingTutorialStep(world:World):HousingTutorialStep|undefined{
  const state=world.starterExpansion
  if(!state||world.over||world.tutorial==='skipped'||state.assigned)return
  if(state.house||world.housing.some(housingReady)){
    if(state.worker!==undefined)return housingTutorialTeam(world)?'housing-assign':undefined
    if(world.workers.length<housingCapacity(world)&&spendable(world,4)>=workerHireCost(world,1))return 'housing-hire'
    return
  }
  if(world.tribute>=2||world.housing.length)return
  const cost=housingBuildCost(world,0)
  if(cost&&canAffordHousing(world,0)&&spendable(world,4)>=cost.stone+workerHireCost(world,1))return 'housing-build'
}

export function founder(id:number):Officer{
  return {id,name:'윤서',position:'leader',locked:false,pickaxe:null,legacy:false,
    profile:{rarity:0,perks:[{id:0,value:5},{id:8,value:8},{id:17,value:8},{id:31,value:5},{id:56,value:5}],traits:[],slot:null,attempts:0,pending:null}}
}
// Historic classic saves keep their original organization system.
export const hasTeamOfficerSlots=(world:Pick<World,'rulesVersion'|'specializedRoles'>)=>!(world.rulesVersion===2&&world.specializedRoles)
export function positions(world:World):{id:Position;name:string}[]{
  return [{id:'leader',name:'사장'},...world.parts.map(p=>({id:`part:${p.id}` as const,name:p.name+' · 파트장'})),
    ...(hasTeamOfficerSlots(world)?world.teams.map(t=>({id:`team:${t.id}` as const,name:t.name+' · 팀장'})):[])]
}
export function releaseFormerTeamOfficers(world:World){
  if(hasTeamOfficerSlots(world))return
  for(const officer of world.officers)if(typeof officer.position==='string'&&officer.position.startsWith('team:')){
    officer.position=null
    officer.pickaxe=null
  }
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
  if(position&&!positions(world).some(slot=>slot.id===position))return false
  const sitting=position?officerAt(world,position):undefined
  if(sitting?.locked)return false
  if(sitting){
    // An assigned officer can swap seats. A reserve officer frees a reserve
    // slot by taking the position, so the displaced incumbent is retained.
    sitting.position=officer.position&&positions(world).some(slot=>slot.id===officer.position)?officer.position:null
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
export const canBulkDismiss=(world:World,officer:Officer)=>!world.over&&!officer.locked&&officer.position===null
export function bulkDismiss(world:World,ids:Iterable<number>){
  const selected=new Set(ids)
  const count=world.officers.length
  world.officers=world.officers.filter(officer=>!selected.has(officer.id)||!canBulkDismiss(world,officer))
  return count-world.officers.length
}
export type RosterSort='assignment'|'rarity'|'newest'|'name'
export function sortOfficers(world:World,sort:RosterSort){
  const order:Position[]=['leader',...world.parts.flatMap(part=>[
    `part:${part.id}` as const,...(hasTeamOfficerSlots(world)?world.teams.filter(team=>team.part===part.id).map(team=>`team:${team.id}` as const):[])
  ])]
  const rank=(position:Position|null)=>{
    const i=position===null?-1:order.indexOf(position)
    return i<0?Infinity:i
  }
  return [...world.officers].sort((a,b)=>{
    if(sort==='newest')return b.id-a.id
    if(sort==='rarity')return b.profile.rarity-a.profile.rarity||b.id-a.id
    if(sort==='name')return a.name.localeCompare(b.name,'ko',{numeric:true})||a.id-b.id
    const first=rank(a.position),second=rank(b.position)
    return first!==second?first-second:b.profile.rarity-a.profile.rarity||b.id-a.id
  })
}
export function cardsMissing(world:World,count:BatchSize){
  return world.ingots.map((_,i)=>Math.max(0,count-spendable(world,i,true)))
}
const cardNames=['서진','태오','하린','민재','예린','지후','수아','도윤','유나','지민','소율','준호']
function rollCards(world:World,count:BatchSize,random:()=>number,compact=false):Candidate[]{
  return Array.from({length:count},()=>{
    const id=world.serial++
    return {id,name:cardNames[id%cardNames.length]+' '+id,profile:recruit(random,compact)}
  })
}
// Kept for compatibility with the pre-roster candidate flow.
export function drawCards(world:World,count:BatchSize,random=Math.random){
  if(world.over||!batchSizes.includes(count)||world.cards.length||cardsMissing(world,count).some(Boolean))return false
  world.cards=rollCards(world,count,random)
  world.ingots=world.ingots.map(amount=>amount-count)
  return true
}
export const officerSlots=(world:World)=>Math.max(0,officerLimit-world.officers.length)
export type RecruitPayment='ingots'|'tickets'
export function recruitToRoster(world:World,count:BatchSize,payment:RecruitPayment,random=Math.random):Officer[]|null{
  if(world.over||!batchSizes.includes(count)||officerSlots(world)<count||world.cards.length)return null
  if(payment==='tickets'?(world.recruitTickets??0)<count:cardsMissing(world,count).some(Boolean))return null
  const batch:Officer[]=rollCards(world,count,random,true).map(card=>({...card,position:null,locked:false,pickaxe:null,legacy:false}))
  if(payment==='tickets')world.recruitTickets=(world.recruitTickets??0)-count
  else world.ingots=world.ingots.map(amount=>amount-count)
  world.officers.push(...batch)
  recordOfficerTutorialDraw(world,batch[0].id,count)
  return batch
}
export function storePendingCards(world:World){
  if(world.over||!world.cards.length||officerSlots(world)<world.cards.length)return false
  for(const card of [...world.cards])keepCard(world,card.id)
  return true
}
export function keepCard(world:World,id:number,position:Position|null=null,replace=false){
  const candidate=world.cards.find(c=>c.id===id)
  if(world.over||!candidate)return false
  if(position&&!positions(world).some(slot=>slot.id===position))return false
  const incumbent=position?officerAt(world,position):undefined
  if(incumbent&&(incumbent.locked||!replace))return false
  if(!incumbent&&!officerSlots(world))return false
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
function numberedTeamName(prefix:string,index:number){
  return prefix+'팀'+(index?' '+(index+1):'')
}

export function normalizeTeamNames(world:Pick<World,'teams'>){
  const presets=new Set([...Object.values(teamPresets),...forgeKeys.map(forgeName)])
  const legacy=world.teams.flatMap(team=>{
    const match=typeof team.name==='string'?team.name.match(/^(.+) ([A-Z]+)팀$/):null
    return match&&presets.has(match[1])?[{team,prefix:match[1],suffix:match[2]}]:[]
  }).sort((a,b)=>a.suffix.length-b.suffix.length||a.suffix.localeCompare(b.suffix)||a.team.id-b.team.id)
  if(!legacy.length)return
  const affected=new Set(legacy.map(({team})=>team))
  const used=new Set(world.teams.filter(t=>!affected.has(t)).map(t=>t.name))
  const counters=new Map<string,number>()
  for(const {team,prefix} of legacy){
    let index=counters.get(prefix)??0
    while(used.has(numberedTeamName(prefix,index)))index++
    team.name=numberedTeamName(prefix,index)
    counters.set(prefix,index+1)
    used.add(team.name)
  }
}

export function nextTeamName(world:World,job:Job,foundry?:ForgeKey,except?:Team){
  const prefix=job==='smelt'&&foundry!==undefined?forgeName(foundry):teamPresets[job]
  return availableName(world.teams.filter(t=>t!==except).map(t=>t.name),index=>numberedTeamName(prefix,index))
}
export function addPart(world:World,role:Role){
  if(world.over||!Object.hasOwn(partPresets,role))return undefined
  const part:Part={id:world.serial++,name:nextPartName(world,role),role}
  world.parts.push(part)
  return part
}
export function addTeam(world:World,partId:number,job:Job,foundry?:ForgeKey){
  const part=world.parts.find(p=>p.id===partId)
  if(world.over||!part||!jobsFor(part.role,world.specializedRoles).includes(job))return undefined
  if(job!=='smelt')foundry=undefined
  const team:Team={id:world.serial++,part:partId,name:nextTeamName(world,job,foundry),job,
    ...(foundry===undefined?{}:{foundry})}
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
export function ensureFoundryTeam(world:World,foundry:ForgeKey){
  if(world.over||world.rulesVersion!==2||!forgeAt(world,foundry)
    ||world.teams.some(t=>teamJob(world,t)==='smelt'&&teamFoundry(t)===foundry))return
  const part=world.parts.find(p=>p.role==='smelt')
  if(part)return addTeam(world,part.id,'smelt',foundry)
}

export function initializeFoundryTeams(world:World){
  if(world.over||world.rulesVersion!==2||world.forgeTeamSetup)return false
  world.forgeTeamSetup=true
  for(const {key} of forgeEntries(world))ensureFoundryTeam(world,key)
  return true
}

export function changeTeamFoundry(world:World,team:Team,foundry?:ForgeKey){
  if(world.over||!world.teams.includes(team)||teamJob(world,team)!=='smelt'||teamFoundry(team)===foundry)return false
  if(foundry!==undefined){
    const forge=forgeAt(world,foundry)
    const available=(forge?forgeCrewSlots(forge):0)-smeltingWorkers(world,foundry,team.id).length
    if(teamSize(world,team.id)>Math.max(0,available))return false
    team.foundry=foundry
  }else delete team.foundry
  team.name=nextTeamName(world,'smelt',foundry,team)
  return true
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
  if(job!=='smelt')delete team.foundry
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
// Dedicated crews share their own building limit; flex crews use unclaimed seats.
export function workerSlotsAvailable(world:World,to:number,from:number|null=null){
  const team=world.teams.find(t=>t.id===to)
  if(!team)return 0
  let room=Math.max(0,teamLimit-teamSize(world,to))
  if(teamJob(world,team)!=='smelt')return room
  const origin=world.teams.find(t=>t.id===from)
  const existingSmith=teamJob(world,origin)==='smelt'
  const foundry=teamFoundry(team)
  if(foundry!==undefined&&(!existingSmith||teamFoundry(origin)!==foundry)){
    const forge=forgeAt(world,foundry)
    room=Math.min(room,(forge?forgeCrewSlots(forge):0)-smeltingWorkers(world,foundry).length)
  }
  if(!existingSmith)room=Math.min(room,forgeCrewCapacity(world)-smeltingWorkers(world).length)
  return Math.max(0,room)
}

export function releaseExcessSmeltingWorkers(world:World){
  if(world.over)return 0
  const smiths=smeltingWorkers(world),capacity=forgeCrewCapacity(world)
  if(smiths.length<=capacity)return 0
  // Keep the workers who can already occupy workstations in roster order.
  // Any worker finishing a delivery keeps their cargo when unassigned.
  const available=(worker:Worker)=>!worker.load&&!worker.forgeCargo&&!worker.forgeProduct
  const keep=new Set([...smiths.filter(available),...smiths.filter(w=>!available(w))].slice(0,capacity))
  for(const worker of smiths)if(!keep.has(worker)){
    worker.team=null
    delete worker.mining
  }
  return smiths.length-capacity
}

export function moveWorkers(world:World,from:number|null,to:number|null,count:number){
  if(world.over||from===to||!Number.isSafeInteger(count)||count<1||to!==null&&count>workerSlotsAvailable(world,to,from))return false
  const workers=world.workers.filter(w=>w.team===from)
  if(workers.length<count)return false
  const lesson=world.starterExpansion
  const digTeam=to===null?undefined:world.teams.find(t=>t.id===to)
  const isDig=teamCanDig(world,digTeam)
  const trainee=isDig&&world.tutorial!=='skipped'&&!lesson?.assigned?workers.find(w=>w.id===lesson?.worker):undefined
  const selected=trainee?[trainee,...workers.filter(w=>w!==trainee)].slice(0,count):workers.slice(0,count)
  for(const worker of selected){
    worker.team=to
    delete worker.mining
    if(lesson&&isDig&&worker.id===lesson.worker)lesson.assigned=true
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
  const cost=housingBuildCost(world,kind)
  if(!cost||!canAffordHousing(world,kind)||!housingFits(world,anchor,kind))return false
  const instant=kind===0&&housingTutorialStep(world)==='housing-build'
  world.stock[soilResource]-=cost.soil
  world.stock[4]-=cost.stone
  world.ingots[1]-=cost.iron
  const level=surface-yAt(anchor)
  if(instant)world.starterExpansion!.house=true
  world.housing.push({id:world.serial++,anchor:level>0?idAt(xAt(anchor),surface):anchor,kind,progress:instant?housingTypes[0].seconds:0,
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
  const cost=workerHireCost(world,count)
  if(world.over||!batchSizes.includes(count)||world.workers.length+count>housingCapacity(world)||world.stock[4]<cost)return false
  world.stock[4]-=cost
  const tutorial=world.starterExpansion
  for(let i=0;i<count;i++){
    const worker=addWorker(world,null)
    if(tutorial&&tutorial.worker===undefined&&(tutorial.house||world.housing.some(housingReady))){
      tutorial.house=true
      tutorial.worker=worker.id
    }
  }
  return true
}
const starterMiningJobs=['iron','coal','copper','gold'] as const
type StarterMiningJob=typeof starterMiningJobs[number]
type StarterRosterPlan={ready:boolean;change:boolean;hire:number;cost:number;reason?:string}

function inspectStarterRoster(world:World){
  const blocked=(reason:string,hire=0,cost=0)=>({report:{ready:false,change:true,hire,cost,reason}} as const)
  if(!world.specializedRoles)return blocked('직무가 분리된 회차에서만 기본 편성을 적용할 수 있어요.')
  if(world.over)return blocked('종료된 회차에서는 편성을 바꿀 수 없어요.')
  const mines=world.parts.filter(p=>p.role==='mine'), digs=world.parts.filter(p=>p.role==='dig')
  if(mines.length!==1||digs.length!==1)return blocked('광산파트와 터널굴착파트가 각각 하나일 때 적용할 수 있어요.')
  const mine=mines[0],dig=digs[0]
  const miners=world.teams.filter(t=>t.part===mine.id),digTeams=world.teams.filter(t=>t.part===dig.id)
  if(miners.some(t=>!jobsFor('mine',true).includes(teamJob(world,t)!))||digTeams.some(t=>!teamCanDig(world,t)))
    return blocked('기본과 다른 팀 직무가 있어요. 조직도에서 먼저 확인하세요.')
  const destinations=new Map<StarterMiningJob,Team>()
  for(const job of starterMiningJobs){
    const matching=miners.filter(t=>teamJob(world,t)===job)
    if(matching.length>1)return blocked('같은 광종의 팀이 두 개 이상 있어요. 유지할 팀을 먼저 정하세요.')
    if(matching.length)destinations.set(job,matching[0])
  }
  const members=(id:number|null)=>world.workers.filter(w=>w.team===id)
  const individualOrders=new Set(world.orders.filter(o=>o.target.startsWith('w')).map(o=>o.target))
  const general=miners.filter(t=>teamJob(world,t)==='mine')
  const generalOrders=(team:Team)=>world.orders.filter(o=>o.target==='t'+team.id||members(team.id).some(w=>o.target==='w'+w.id))
  // Teams with named officers or assigned work keep their IDs. A general team
  // can carry its existing work across only when that work uses one specialty.
  const needsReuse=(team:Team)=>!!officerAt(world,`team:${team.id}`)||generalOrders(team).length>0
  for(const team of general.filter(needsReuse).sort((a,b)=>generalOrders(b).length-generalOrders(a).length)){
    const orders=generalOrders(team)
    const possible=starterMiningJobs.filter(job=>!destinations.has(job)&&orders.every(o=>
      o.kind==='mine'&&world.veins[o.vein]?.ore===oreJobs[job]))
    if(!possible.length)return blocked('일반채굴팀의 직책자나 진행 중인 작업이 있어요. 팀의 작업과 임명을 먼저 정리하세요.')
    destinations.set(possible[0],team)
  }
  for(const team of general.filter(t=>!needsReuse(t))){
    const job=starterMiningJobs.find(j=>!destinations.has(j))
    if(job)destinations.set(job,team)
  }
  for(const order of world.orders){
    if(order.target!=='all'||order.kind!=='mine'&&order.kind!=='bore')continue
    const ores=order.kind==='mine'?[world.veins[order.vein]?.ore]:
      [...new Set(order.approvedVeins?.map(id=>world.veins[id]?.ore)??[])]
    if(ores.some(ore=>ore!==undefined&&!starterMiningJobs.some(job=>oreJobs[job]===ore)))
      return blocked('일반채굴팀이 필요한 작업이 남아 있어요. 그 작업을 먼저 마쳐 주세요.')
    if(order.kind==='mine'){
      const matching=starterMiningJobs.find(job=>oreJobs[job]===ores[0])
      const team=matching?destinations.get(matching):undefined
      if(team&&order.excludedTeams?.includes(team.id))return blocked('편성 후 채굴을 이어갈 팀이 제외된 작업이 있어요. 작업 배정을 먼저 확인하세요.')
    }
  }
  const assignment=new Map<Worker,number|StarterMiningJob|'dig'|null>()
  const pool=members(null).filter(w=>!individualOrders.has('w'+w.id))
  const free=(workers:Worker[],count:number,target:number|StarterMiningJob)=>{
    const bound=workers.filter(w=>individualOrders.has('w'+w.id))
    if(bound.length>count)return false
    const keep=new Set([...bound,...workers.filter(w=>!bound.includes(w))].slice(0,count))
    for(const worker of workers){
      assignment.set(worker,keep.has(worker)?target:null)
      if(!keep.has(worker))pool.push(worker)
    }
    return true
  }
  const digging=world.workers.filter(w=>digTeams.some(t=>t.id===w.team))
  const keepDig=digging.filter(w=>individualOrders.has('w'+w.id))
  for(const team of digTeams.filter(t=>world.orders.some(o=>o.target==='t'+t.id))){
    if(!keepDig.some(w=>w.team===team.id)){
      const worker=digging.find(w=>w.team===team.id)
      if(!worker)return blocked('인원이 없는 터널 팀에 지정된 작업이 있어요. 해당 작업을 먼저 확인하세요.')
      keepDig.push(worker)
    }
  }
  if(keepDig.length>2)return blocked('진행 중인 개별·팀 작업 때문에 터널 인원을 두 명으로 줄일 수 없어요.')
  const keepDigSet=new Set([...keepDig,...digging.filter(w=>!keepDig.includes(w))].slice(0,2))
  for(const w of digging)if(!keepDigSet.has(w)){assignment.set(w,null);pool.push(w)}
  const removed=general.filter(t=>![...destinations.values()].includes(t))
  for(const team of removed)for(const w of members(team.id)){assignment.set(w,null);pool.push(w)}
  const missing:(StarterMiningJob|'dig')[]=[]
  for(const job of starterMiningJobs){
    const team=destinations.get(job), workers=team?members(team.id):[]
    if(!free(workers,1,job))return blocked('개별 채굴 작업이 남아 있어 한 명씩 배치할 수 없어요.')
    if(!workers.length)missing.push(job)
  }
  for(let i=keepDigSet.size;i<2;i++)missing.push('dig')
  for(const [index,job] of missing.entries()){
    const worker=pool[index]
    if(worker)assignment.set(worker,job==='dig'?(digTeams[0]?.id??'dig'):job)
  }
  const hire=Math.max(0,missing.length-pool.length),cost=workerHireCost(world,hire)
  if(hire&&world.workers.length+hire>housingCapacity(world))
    return blocked('인부 '+hire+'명이 더 필요해요. 숙소 빈자리를 확보하세요.',hire,cost)
  if(hire&&world.stock[4]<cost)return blocked('인부 '+hire+'명 고용에 석재 '+cost+'개가 필요해요.',hire,cost)
  const change=hire>0||removed.length>0||!digTeams.length||starterMiningJobs.some(job=>teamJob(world,destinations.get(job))!==job)
    ||[...assignment].some(([worker,target])=>(typeof target==='string'?(target==='dig'?digTeams[0]?.id:destinations.get(target)?.id):target)!==worker.team)
  return {report:{ready:true,change,hire,cost},mine,dig,digTeams,destinations,removed,assignment,toHire:missing.slice(pool.length)} as const
}

export function planStarterRoster(world:World):StarterRosterPlan{
  return inspectStarterRoster(world).report
}

export function applyStarterRoster(world:World){
  const plan=inspectStarterRoster(world)
  if(!('mine' in plan)||!plan.report.change)return false
  const ids=new Map<StarterMiningJob|'dig',number>()
  const digTeam=plan.digTeams[0]??addTeam(world,plan.dig.id,'dig')!
  ids.set('dig',digTeam.id)
  for(const job of starterMiningJobs){
    const prior=plan.destinations.get(job)
    if(prior)changeTeamJob(world,prior,job)
    const team=prior??addTeam(world,plan.mine.id,job)!
    ids.set(job,team.id)
  }
  for(const [worker,assignment] of plan.assignment){
    const team=typeof assignment==='string'?ids.get(assignment)!:assignment
    if(worker.team===team)continue
    worker.team=team
    delete worker.mining
  }
  for(const team of plan.removed)removeTeam(world,team.id)
  world.stock[4]-=plan.report.cost
  for(const job of plan.toHire)addWorker(world,ids.get(job)!)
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
export const optionActive=(id:number)=>active.has(id)||coreOptionIds.includes(id)
const activeTraits=new Set(['지하 개척자','운송의 달인','천재 기술자','천재 지휘관','강인한 걸음','능숙한 손놀림','빈틈없는 적재','침착한 지휘'])
export const traitActive=(name:string)=>activeTraits.has(name)
function optionIds(context:WorkContext){
  const {kind,ore=-1,depth=7,direction='horizontal',loaded=false}=context
  if(kind==='move')return [direction==='vertical'?2:direction==='slope'?1:0,loaded?4:3,depth===5?5:depth<15?6:7,loaded?31:-1,57,56,core.walk,direction!=='horizontal'?core.climb:-1,loaded?core.loadedWalk:-1]
  if(kind==='dig')return [depth<10?8:9,direction==='vertical'?12:direction==='slope'?11:10,58,56,core.dig,depth>=10?core.hardDig:-1,core.strength,core.leadership]
  if(kind==='mine')return [ore>=0&&ore<4?16+ore:-1,20,21,depth>14?22:23,59,56,core.mine,core.strength,core.leadership]
  if(kind==='haul')return [ore>=0&&ore<5?24+ore:-1,60,56,core.strength,core.haul,core.leadership]
  if(kind==='smelt')return [54,56,core.smelt,core.facilities,core.leadership]
  return [33,56,core.build,core.facilities,core.leadership]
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
  return world.officers.filter(o=>o.position==='leader'||team&&(o.position===`part:${team.part}`||hasTeamOfficerSlots(world)&&o.position===`team:${team.id}`))
}


export function officerWorkEffect(world:World,officer:Officer,context:WorkContext){
  const {kind,ore=-1,depth=7}=context
  const gear=kind==='dig'||kind==='mine'
    ?equipmentShare*(pickaxeBonus(world,officer,kind==='dig',ore,depth>9,depth>16)-1):0
  return profileEffect(officer.profile,context)+gear
}

export function efficiency(world:World,team:number|null,context:WorkContext,replace?:{position:Position;officer:Officer}){
  let officers=ancestors(world,{team})
  if(replace){
    officers=officers.filter(o=>o.position!==replace.position)
    officers.push({...replace.officer,position:replace.position})
  }
  const work=officers.reduce((sum,officer)=>sum+positionWeight(officer.position)*officerWorkEffect(world,officer,context),0)
  return 1+Math.min(organizationCap,work)
}

// Shared rounding and base capacity for the simulation, comparisons and visible effects.
export const haulCapacity=(world:World,multiplier=1)=>Math.round((hasRelic(world,0)?9:6)*multiplier)

export function shownTeamEffects(world:World,team:Team){
  const job=teamJob(world,team)
  if(!job)return []
  const best=new Map<WorkContext['kind'],{label:string;kind:WorkContext['kind'];bonus:number;extraLoad?:number;context:WorkContext}>()
  for(const {label,context} of samples){
    const {kind,loaded}=context
    if(!matchDuty(job,context)||kind==='move'&&loaded&&job!=='haul')continue
    const value=efficiency(world,team.id,context)
    const extraLoad=kind==='haul'?haulCapacity(world,value)-haulCapacity(world):undefined
    const bonus=kind==='haul'?extraLoad!/haulCapacity(world):value-1
    if(bonus<.0005||bonus<=(best.get(kind)?.bonus??0))continue
    best.set(kind,{label,kind,bonus,extraLoad,context})
  }
  return [...best.values()]
}

// Preview precisely the same move/swap as the live appointment, without editing the round.
export const coversTeam=(slot:Position|null,team:Team)=>slot==='leader'||slot===`part:${team.part}`||slot===`team:${team.id}`
export function previewAppointment(world:World,officer:Officer,target:Position){
  const preview={...world,officers:world.officers.map(item=>({...item}))}
  const candidate=preview.officers.find(item=>item.id===officer.id)
  return world.officers.includes(officer)&&candidate&&appoint(preview,candidate,target)?preview:null
}
export function appointmentImpact(world:World,officer:Officer,target:Position){
  const preview=previewAppointment(world,officer,target)
  if(!preview)return null
  return world.teams.filter(team=>coversTeam(officer.position,team)||coversTeam(target,team)).flatMap(team=>{
    const job=teamJob(world,team)
    return samples.filter(duty=>matchDuty(job,duty.context)).flatMap<{team:Team;label:string;before:number;after:number;delta:number;unit:'load'|'speed';context:WorkContext}>(({label,context})=>{
      const before=efficiency(world,team.id,context),after=efficiency(preview,team.id,context)
      if(context.kind==='haul'){
        const previous=haulCapacity(world,before),next=haulCapacity(preview,after)
        return previous===next?[]:[{team,label,context,before:previous,after:next,delta:next/previous-1,unit:'load' as const}]
      }
      return Math.abs(after-before)<.0005?[]:[{team,label,context,before,after,delta:after/before-1,unit:'speed' as const}]
    })
  }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))
}

// Prefer effective, available slots from the current chart, not option labels or fictional jobs.
export function recommendPosition(world:World,officer:Officer){
  if(world.over)return undefined
  let answer:{slot:ReturnType<typeof positions>[number];delta:number}|undefined
  for(const slot of positions(world)){
    const current=officerAt(world,slot.id)
    if(current===officer||current?.locked)continue
    const rows=appointmentImpact(world,officer,slot.id)
    const best=rows?.find(row=>row.delta>0&&coversTeam(slot.id,row.team))
    if(best&&(!answer||best.delta>answer.delta))answer={slot,delta:best.delta}
  }
  return answer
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
