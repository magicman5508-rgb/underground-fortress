import {materials,nextTribute,rollPickaxe,spendable,tributeReserve,type Pickaxe} from './expedition.ts'
import {warehouseCapacity,warehouseIngotSpace} from './warehouse.ts'
import {efficiency,ensureFoundryTeam,housingTypes,teamJob} from './organization.ts'
import {cellCenter,cellSize,columns,depot,idAt,origin,soilResource,surface,terrainFor,tributeAltarAnchor,xAt,yAt,type Team,type Worker,type World} from './world.ts'

export const forgeSizes=[
  {name:'소형 제련소',width:2,height:1,crew:1,cost:{soil:8,stone:2},seconds:25},
  {name:'중형 제련소',width:3,height:1,crew:2,cost:{soil:0,stone:7},seconds:42},
  {name:'대형 제련소',width:4,height:2,crew:4,cost:{soil:0,stone:13},seconds:65},
] as const
// The old surface forge counts as a small forge without migrating its queue or progress.
export const forgeWidth=forgeSizes[0].width
export const forgeBuildSeconds=forgeSizes[0].seconds
export const forgeCost=forgeSizes[0].cost
// Stored progress is measured in the original work units, not game seconds.
export const ingotSeconds=15
export const queueLimit=25
export const stoneRecipeType=4,soilPerStone=8
export type ForgeOrder={type:number;count:number;id?:number;pending?:number;pickaxe?:Pickaxe}
export type ForgeCargo={order:number;type:number;count:number}
export type ForgeProduct={type:number;count:number}
export type Forge={output?:Partial<Record<number,number>>;kind?:number;level?:number;anchor:number;progress:number;upgrading?:true;queue:ForgeOrder[];work:number}

export const forgeSize=(forge:Forge)=>forgeSizes[forge.kind??0]??forgeSizes[0]
export const oreForgeKeys=[0,1,2] as const
export type OreForgeKey=typeof oreForgeKeys[number]
export type ForgeKey='general'|'stone'|OreForgeKey
export const forgeKeys=['general',1,2,0,'stone'] as const satisfies readonly ForgeKey[]
export const teamFoundry=(team:Pick<Team,'foundry'>|undefined)=>team&&forgeKeys.some(key=>key===team.foundry)?team.foundry:undefined
export const forgeName=(key:ForgeKey)=>key==='general'?'공용 제련소':key==='stone'?'석재 가공소':['금 제련소','철 제련소','구리 제련소'][key]
export const forgeAt=(world:Pick<World,'forge'|'oreForges'|'stoneForge'>,key:ForgeKey='general')=>key==='general'?world.forge:key==='stone'?world.stoneForge:world.oreForges?.[key]
export const forgeEntries=(world:Pick<World,'forge'|'oreForges'|'stoneForge'>)=>forgeKeys.flatMap(key=>{
  const forge=forgeAt(world,key)
  return forge?[{key,forge}]:[]
})
export const forgeCrewCapacity=(world:Pick<World,'forge'|'oreForges'|'stoneForge'>)=>forgeEntries(world).reduce((n,{forge})=>n+forgeCrewSlots(forge),0)

export function requiresForgeCrew(world:World){
  return Boolean(world.staffedSmelting||world.specializedRoles||world.parts.some(part=>part.role==='smelt'))
}

function smeltingTeams(world:World){
  return new Map(world.teams.filter(team=>teamJob(world,team)==='smelt').map(team=>[team.id,team]))
}

export function smeltingWorkers(world:World,foundry?:ForgeKey,exceptTeam?:number){
  const teams=smeltingTeams(world)
  return world.workers.filter(({team})=>team!==null&&team!==exceptTeam&&teams.has(team)
    &&(foundry===undefined||teamFoundry(teams.get(team))===foundry))
}

type ForgeStation={at:number;worker:Worker|undefined}
export function allocateForgeWorkstations(world:World,terrain=terrainFor(world)){
  const result=new Map<Forge,ForgeStation[]>()
  if(!requiresForgeCrew(world))return result
  const ready=forgeEntries(world).filter(({forge})=>forgeReady(forge))
  if(!ready.length)return result
  const teams=smeltingTeams(world)
  const shared:Worker[]=[]
  const dedicated=new Map<ForgeKey,Worker[]>()
  for(const worker of world.workers){
    const team=worker.team===null?undefined:teams.get(worker.team)
    if(!team||worker.load||worker.forgeCargo||worker.forgeProduct)continue
    const key=teamFoundry(team)
    if(key===undefined){shared.push(worker);continue}
    const group=dedicated.get(key)
    if(group)group.push(worker)
    else dedicated.set(key,[worker])
  }
  const stations=ready.map(({key,forge})=>{
    const type=forgeSize(forge),center=cellCenter(forge.anchor),assigned=dedicated.get(key)??[]
    const count=Math.min(forgeCrewSlots(forge),Math.max(4,assigned.length+shared.length))
    const positions:Array<ForgeStation>=Array.from({length:count},(_,index)=>({
      at:terrain.id({x:center.x-cellSize/2+(index+.5)*type.width*cellSize/count,y:center.y}),worker:assigned[index],
    }))
    result.set(forge,positions)
    const rank=forge.queue[0]?(forgeOrderReady(forge.queue[0])&&!forgeOutputFull(world,forge.queue[0],forge)?2:1):0
    return {positions,rank}
  })
  let picked=0
  // Site-specific crews keep their seats. Flex crews fill uncovered stations,
  // with ready production prioritized and the first seats filled in parallel.
  const maxSeats=Math.max(...stations.map(({positions})=>positions.length))
  for(const rank of [2,1,0])for(let seat=0;seat<maxSeats&&picked<shared.length;seat++){
    for(const {positions,rank:priority} of stations){
      if(priority!==rank||!positions[seat]||positions[seat].worker||picked>=shared.length)continue
      positions[seat].worker=shared[picked++]
    }
  }
  return result
}
export function forgeWorkstations(world:World,terrain=terrainFor(world),forge=world.forge):ForgeStation[]{
  return forge?allocateForgeWorkstations(world,terrain).get(forge)??[]:[]
}

export function surfaceCells(anchor:number,width:number){
  if(!Number.isSafeInteger(anchor)||yAt(anchor)!==surface||xAt(anchor)<1||xAt(anchor)+width>=columns)return []
  return Array.from({length:width},(_,i)=>anchor+i)
}

export function surfaceChoices(width:number){
  // Favor nearby space on either side; the full buildable area remains available.
  return Array.from({length:columns-2},(_,i)=>idAt(i+1,surface))
    .filter(anchor=>surfaceCells(anchor,width).length>0)
    .sort((a,b)=>Math.abs(xAt(a)-xAt(origin))-Math.abs(xAt(b)-xAt(origin))||a-b)
}

export function altarSite(world:World){
  const occupied=(anchor:number)=>world.housing.some(h=>h.surface&&surfaceCells(h.anchor,housingTypes[h.kind].width).includes(anchor))
    ||forgeEntries(world).some(({forge})=>surfaceCells(forge.anchor,forgeSize(forge).width).includes(anchor))
  const fits=(anchor:number,width:number)=>{
    const cells=surfaceCells(anchor,width)
    return cells.length>0&&cells.every(cell=>Math.abs(cell-depot)>1&&Math.abs(cell-origin)>1&&!occupied(cell))
  }
  if(fits(tributeAltarAnchor,4))return {anchor:tributeAltarAnchor,width:4}
  // Keep existing surface buildings in saved rounds; move the altar to the closest clear lot.
  for(const width of [4,3,2,1])for(const anchor of surfaceChoices(width).sort((a,b)=>Math.abs(a-tributeAltarAnchor)-Math.abs(b-tributeAltarAnchor))){
    if(fits(anchor,width))return {anchor,width}
  }
  return {anchor:idAt(0,surface),width:1}
}
export const altarPlot=(world:World)=>altarSite(world).anchor
function surfaceObstacles(world:World){
  const reserved=new Set([depot-1,depot,depot+1,origin-1,origin,origin+1])
  if(world.specializedRoles){
    const {anchor,width}=altarSite(world)
    for(let offset=0;offset<width;offset++)reserved.add(anchor+offset)
  }
  for(const housing of world.housing){
    if(housing.surface)for(const cell of surfaceCells(housing.anchor,housingTypes[housing.kind].width))reserved.add(cell)
  }
  return reserved
}
export const forgeLotWidth=forgeSizes[forgeSizes.length-1].width
export function forgeLot(world:World,obstacles=surfaceObstacles(world),key:ForgeKey='general'){
  if(world.rulesVersion!==2)return undefined
  const blocked=new Set(obstacles)
  for(const entry of forgeEntries(world))if(entry.key!==key){
    for(const cell of surfaceCells(entry.forge.anchor,forgeLotWidth))blocked.add(cell)
  }
  if(key!=='general'){
    const shared=forgeLot(world,obstacles)
    if(shared!==undefined)for(const cell of surfaceCells(shared,forgeLotWidth))blocked.add(cell)
  }
  const preferred=forgeAt(world,key)?.anchor??(key==='general'?depot+2:origin+7+5*(key==='stone'?3:[1,2,0].indexOf(key)))
  const fits=(anchor:number)=>{
    const cells=surfaceCells(anchor,forgeLotWidth)
    return cells.length>0&&cells.every(cell=>!blocked.has(cell))
  }
  if(fits(preferred))return preferred
  // A pre-reservation save may already have lodging next door. Find the
  // nearest clear lot without moving either building until an upgrade starts.
  for(let distance=1;distance<columns;distance++){
    if(xAt(preferred)-distance>=1&&fits(preferred-distance))return preferred-distance
    if(xAt(preferred)+distance<columns&&fits(preferred+distance))return preferred+distance
  }
}
export function surfaceFits(world:World,anchor:number,width:number){
  const cells=surfaceCells(anchor,width)
  if(!cells.length)return false
  const reserved=surfaceObstacles(world)
  const lot=forgeLot(world,reserved)
  if(lot!==undefined)for(const cell of surfaceCells(lot,forgeLotWidth))reserved.add(cell)
  for(const {key,forge} of forgeEntries(world)){
    const expansion=forgeLot(world,undefined,key)??forge.anchor
    for(const cell of surfaceCells(expansion,forgeLotWidth))reserved.add(cell)
    for(const cell of surfaceCells(forge.anchor,forgeSize(forge).width))reserved.add(cell)
  }
  return cells.every(cell=>!reserved.has(cell))
}

export const forgeLevel=(forge:Forge)=>Math.max((forge.kind??0)+1,Number.isSafeInteger(forge.level)?forge.level!:1)
export const forgeCrewSlots=(forge:Forge)=>forgeSize(forge).crew+Math.max(0,forgeLevel(forge)-3)
export const forgeSpeed=(forge:Forge)=>1+Math.max(0,forgeLevel(forge)-3)*.15
export const forgeBuildPace=(world:World)=>world.specializedRoles?0.5:1
const forgeProductionPace=(world:World)=>world.specializedRoles?0.5:1
export function forgeOutputWorkRate(world:World,effort:number,forge=world.forge){
  return forge&&Number.isFinite(effort)&&effort>0?effort*forgeSpeed(forge)*forgeProductionPace(world):0
}
export function forgeUnitSeconds(world:World,effort:number,forge=world.forge){
  const rate=forgeOutputWorkRate(world,effort,forge)
  return rate>0?ingotSeconds/rate:undefined
}
export const forgeConstructionTarget=(forge:Forge)=>forgeLevel(forge)<=3?forgeSize(forge).seconds:35+(forgeLevel(forge)-4)*5
export const forgeReady=(forge:Forge)=>forge.progress>=forgeConstructionTarget(forge)
export const forgeLoad=(forge:Forge)=>forge.queue.reduce((total,order)=>total+order.count,0)
export const forgeOrderReady=(order:ForgeOrder)=>order.count>(order.pending??0)
export const forgeBayCapacity=(forge:Forge)=>5+3*Math.min(1_000_000,forgeLevel(forge)-1)
const recipeInputs=(type:number)=>type===stoneRecipeType?soilPerStone:1
export const forgeProducts=[0,1,2,stoneRecipeType] as const
export const forgeLocalModel=(world:World)=>world.forgeLocalStorage===true&&world.forgeSupply===true
export function forgeStoredOrders(forge:Forge,type:number){
  return forge.queue.reduce((n,order)=>!order.pickaxe&&order.type===type?n+order.count-(order.pending??0):n,0)
}
export function forgeBay(forge:Forge,type:number){
  const cap=forgeBayCapacity(forge)
  return {input:forgeStoredOrders(forge,type)*recipeInputs(type),inputCap:cap*recipeInputs(type),
    output:forge.output?.[type]??0,outputCap:cap}
}
export function forgeDeliveryRoom(world:World,forge:Forge,order:ForgeOrder,claims:ReadonlyMap<number,number>){
  if(!forgeLocalModel(world)||order.pickaxe)return Infinity
  const arriving=forge.queue.reduce((n,entry)=>!entry.pickaxe&&entry.type===order.type?n+(claims.get(entry.id??-1)??0):n,0)
  return Math.max(0,forgeBayCapacity(forge)-forgeStoredOrders(forge,order.type)-arriving)
}
export const forgeWarehouseSpace=(world:World,type:number)=>type===stoneRecipeType?
  Math.max(0,warehouseCapacity(world)[stoneRecipeType]-world.stock[stoneRecipeType]):warehouseIngotSpace(world,type)
export const forgeOutputFull=(world:World,order:ForgeOrder,forge=world.forge)=>order.pickaxe?false:
  forgeLocalModel(world)&&forge?(forge.output?.[order.type]??0)>=forgeBayCapacity(forge):forgeWarehouseSpace(world,order.type)===0
export function stoneRecipeAvailability(world:World,key:'general'|'stone'='general'){
  const due=world.specializedRoles?tributeReserve(world,soilResource):nextTribute(world).soil
  const availableSoil=Math.max(0,world.stock[soilResource]-due)
  const reserved=[world.forge,world.stoneForge].reduce((sum,forge)=>sum+
    (forge?.queue.reduce((count,order)=>count+(!order.pickaxe&&order.type===stoneRecipeType?order.count:0),0)??0),0)
  const forge=forgeAt(world,key)
  const local=forgeLocalModel(world)&&!!forge
  const capacity=local?forgeBayCapacity(forge):warehouseCapacity(world)[stoneRecipeType]
  const stored=local?(forge.output?.[stoneRecipeType]??0):world.stock[stoneRecipeType]
  // Field stock is limited, not the order count. Existing reservations may wait for pickup.
  const stoneSpace=Math.max(0,capacity-stored-(local?0:reserved))
  const queueSpace=forge?Math.max(0,queueLimit-forgeLoad(forge)):0
  return {local,due,availableSoil,stored,capacity,reserved,stoneSpace,queueSpace,max:Math.min(Math.floor(availableSoil/soilPerStone),local&&stoneSpace>0?Infinity:stoneSpace,queueSpace)}
}

// A disabled control still needs a visible explanation on touch devices.
export function stoneReservationIssue(available:ReturnType<typeof stoneRecipeAvailability>,count:number){
  const {stoneSpace,stored,capacity,reserved,availableSoil,queueSpace}=available
  if(stored>=capacity)return (available.local?'가공소':'창고')+' 석재 칸 가득 참 ('+stored+'/'+capacity+')'
  if(!available.local&&stoneSpace<count){
    if(!stoneSpace&&reserved)return '석재 창고 자리 예약됨'
    return '석재 창고 자리 '+stoneSpace+'개 남음'
  }
  const missing=count*soilPerStone-availableSoil
  if(missing>0)return '흙 '+missing+'개 부족'
  if(queueSpace<count)return queueSpace?'대기열 '+queueSpace+'자리 남음':'가공 대기열 가득 참'
  return ''
}

export const forgeProgressPercent=(work:number)=>Math.min(99,Math.max(0,Math.floor(100*work/ingotSeconds)))
type ForgeMapState='working'|'materials'|'crew'|'storage'|'paused'

export function forgeProductionTiming(world:World,paused=false,forge=world.forge){
  const order=forge?.queue[0]
  if(!forge||!order||paused||world.over||!forgeReady(forge)||!forgeOrderReady(order)||forgeOutputFull(world,order,forge))return
  const effort=requiresForgeCrew(world)?forgeWorkstations(world,undefined,forge).reduce((sum,{worker,at})=>
    sum+(worker?.next===null&&worker.at===at?efficiency(world,worker.team,{kind:'smelt'}):0),0):1
  const secondsPerUnit=forgeUnitSeconds(world,effort,forge)
  if(secondsPerUnit===undefined)return
  return {secondsPerUnit,nextSeconds:secondsPerUnit*Math.max(0,1-forge.work/ingotSeconds)}
}

/** Read the head of the actual queue; never infer production from inventory. */
export function forgeMapActivity(world:World,paused=false,forge=world.forge):{type:number;percent:number;state:ForgeMapState;material?:number}|undefined{
  const order=forge?.queue[0]
  if(!forge||!order||world.over||!forgeReady(forge))return
  const percent=forgeProgressPercent(forge.work)
  const state=paused?'paused':forgeOutputFull(world,order,forge)?'storage':!forgeOrderReady(order)?'materials':
    requiresForgeCrew(world)&&!forgeWorkstations(world,undefined,forge).some(({worker,at})=>worker?.next===null&&worker.at===at)?'crew':'working'
  return {type:order.type,percent,state,...(order.pickaxe?{material:order.pickaxe.material}:{})}
}

export function forgeSupplyCounts(world:World,forge=world.forge){
  const pending=forge?.queue.reduce((total,order)=>total+(order.pending??0),0)??0
  const orders=new Set(forge?.queue.map(order=>order.id)??[])
  const inTransit=world.workers.reduce((total,worker)=>total+(worker.forgeCargo&&orders.has(worker.forgeCargo.order)?worker.forgeCargo.count:0),0)
  return {waiting:Math.max(0,pending-inTransit),inTransit,delivered:forge?forgeLoad(forge)-pending:0}
}

export function supplyWorkers(world:World){
  const teamIds=new Set(world.teams.filter(team=>teamJob(world,team)==='forgeSupply').map(team=>team.id))
  return world.workers.filter(worker=>worker.team!==null&&teamIds.has(worker.team))
}
export function availableForgePlots(world:World,kind=0,key:ForgeKey='general'){
  if(!forgeSizes[kind]||forgeAt(world,key))return []
  if(world.rulesVersion!==2)return surfaceChoices(forgeSizes[kind].width).filter(anchor=>surfaceFits(world,anchor,forgeSizes[kind].width))
  const lot=forgeLot(world,undefined,key)
  return lot===undefined?[]:[lot]
}

export function buildForge(world:World,anchor:number,kind=0,key:ForgeKey='general'){
  const type=forgeSizes[kind],lot=forgeLot(world,undefined,key)
  if(world.over||world.rulesVersion!==2||forgeAt(world,key)||!type||lot===undefined||anchor!==lot
    ||spendable(world,soilResource)<type.cost.soil||world.stock[4]<type.cost.stone)return false
  world.stock[soilResource]-=type.cost.soil
  world.stock[4]-=type.cost.stone
  const forge:Forge={...(kind?{kind}:{}),anchor,progress:0,queue:[],work:0}
  if(key==='general')world.forge=forge
  else if(key==='stone')world.stoneForge=forge
  else (world.oreForges??={})[key]=forge
  ensureFoundryTeam(world,key)
  return true
}

export function forgeUpgrade(world:World,key:ForgeKey='general'){
  const forge=forgeAt(world,key)
  if(!forge)return undefined
  const level=forgeLevel(forge)+1,kind=Math.min(level-1,2),next=forgeSizes[kind]
  if(!Number.isSafeInteger(level))return undefined
  const old=forgeSize(forge),anchor=forgeLot(world,undefined,key)
  const cost=level<=3?{soil:0,stone:next.cost.stone-old.cost.stone}:
    {soil:0,stone:15+(level-4)*3}
  return {kind,level,next,anchor,cost,relocates:anchor!==undefined&&anchor!==forge.anchor}
}
export function upgradeForge(world:World,key:ForgeKey='general'){
  const forge=forgeAt(world,key),upgrade=forgeUpgrade(world,key)
  if(world.over||!forge||!forgeReady(forge)||!upgrade||upgrade.anchor===undefined
    ||spendable(world,soilResource)<upgrade.cost.soil||world.stock[4]<upgrade.cost.stone)return false
  world.stock[soilResource]-=upgrade.cost.soil
  world.stock[4]-=upgrade.cost.stone
  forge.progress=upgrade.level<=3?forgeConstructionTarget(forge):0
  forge.kind=upgrade.kind
  if(upgrade.level>3)forge.level=upgrade.level
  forge.anchor=upgrade.anchor
  forge.upgrading=true
  return true
}
export function forgeConstructionWork(forge:Forge){
  const baseline=forge.upgrading&&forgeLevel(forge)<=3?forgeSizes[(forge.kind??0)-1]?.seconds??0:0
  return {progress:forge.progress-baseline,seconds:forgeConstructionTarget(forge)-baseline}
}

export const smeltingCoalCost=(count:number)=>count

export function queueSmelting(world:World,type:number,count:number,key:ForgeKey='general'){
  const forge=forgeAt(world,key)
  if(world.over||(key!=='general'&&key!==type)||!forge||!forgeReady(forge)||!Number.isInteger(type)||type<0||type>2||!Number.isSafeInteger(count)||count<1
    ||spendable(world,type)<count||spendable(world,3)<smeltingCoalCost(count)||forgeLoad(forge)+count>queueLimit)return false
  world.stock[type]-=count
  world.stock[3]-=smeltingCoalCost(count)
  enqueueForgeOrder(world,forge,type,count)
  return true
}
export function queueStone(world:World,count:number,key:'general'|'stone'='general'){
  const forge=forgeAt(world,key)
  if(world.over||!forge||!forgeReady(forge)||!Number.isSafeInteger(count)||count<1||stoneRecipeAvailability(world,key).max<count)return false
  world.stock[soilResource]-=count*soilPerStone
  enqueueForgeOrder(world,forge,stoneRecipeType,count)
  return true
}
export function queuePickaxe(world:World,material:number,random=Math.random){
  const forge=world.forge,recipe=materials[material]
  if(world.over||!forge||!forgeReady(forge)||!recipe||forgeLoad(forge)>=queueLimit)return false
  const stock=recipe.ore<3?world.ingots:world.stock
  if(spendable(world,recipe.ore,recipe.ore<3)<recipe.cost)return false
  const pickaxe=rollPickaxe(world.serial++,material,random)
  stock[recipe.ore]-=recipe.cost
  forge.queue.push({type:recipe.ore,count:1,pickaxe,...(world.forgeSupply?{id:world.serial++,pending:1}:{})})
  return true
}

export function cancelForgeOrder(world:World,order:ForgeOrder){
  const forge=forgeEntries(world).find(({forge})=>forge.queue.includes(order))?.forge
  if(world.over||!forge)return false
  const index=forge.queue.indexOf(order)
  if(index<0)return false
  // Materials were debited on reservation; delivery never debits them again.
  // Refund even to an overfull warehouse rather than deleting reserved materials.
  if(order.pickaxe){
    const recipe=materials[order.pickaxe.material]
    if(!recipe)return false
    const inv=recipe.ore<3?world.ingots:world.stock
    inv[recipe.ore]+=recipe.cost
  }else if(order.type===stoneRecipeType)world.stock[soilResource]+=soilPerStone*order.count
  else {
    world.stock[order.type]+=order.count
    world.stock[3]+=smeltingCoalCost(order.count)
  }
  if(order.id!==undefined)for(const worker of world.workers){
    if(worker.forgeCargo?.order===order.id)delete worker.forgeCargo
  }
  forge.queue.splice(index,1)
  if(index===0)forge.work=0
  return true
}

export function forgeHaulInputs(order:ForgeOrder){
  if(order.pickaxe){
    const recipe=materials[order.pickaxe.material]
    return {resource:recipe.ore,units:recipe.cost}
  }
  return order.type===stoneRecipeType?{resource:soilResource,units:soilPerStone}:{resource:order.type,units:2}
}
function enqueueForgeOrder(world:World,forge:Forge,type:number,count:number){
  const previous=forge.queue.at(-1)
  if(world.forgeSupply){
    if(!previous?.pickaxe&&previous?.type===type&&previous.id!==undefined){
      previous.count+=count
      previous.pending=(previous.pending??0)+count
    }else forge.queue.push({type,count,id:world.serial++,pending:count})
  }else if(!previous?.pickaxe&&previous?.type===type)previous.count+=count
  else forge.queue.push({type,count})
}

export function advanceSmelting(world:World,dt:number,forge=world.forge){
  if(world.over||!forge||!forgeReady(forge)||!forge.queue.length||!forgeOrderReady(forge.queue[0])||forgeOutputFull(world,forge.queue[0],forge)||!Number.isFinite(dt)||dt<=0)return
  forge.work+=forgeOutputWorkRate(world,dt,forge)
  while(forge.queue.length&&forgeOrderReady(forge.queue[0])&&forge.work+1e-8>=ingotSeconds){
    const order=forge.queue[0]
    if(forgeOutputFull(world,order,forge)){
      // Preserve progress on the next item when this tick just consumed
      // the last free slot, but never pre-complete a backlog behind it.
      forge.work=ingotSeconds
      break
    }
    if(order.pickaxe)world.pickaxes.push(order.pickaxe)
    else if(forgeLocalModel(world)){
      const output=forge.output??={}
      output[order.type]=(output[order.type]??0)+1
    }else if(order.type===stoneRecipeType)world.stock[stoneRecipeType]++
    else world.ingots[order.type]++
    forge.work=Math.max(0,forge.work-ingotSeconds)
    if(--order.count===0)forge.queue.shift()
  }
  if(!forge.queue.length||!forgeOrderReady(forge.queue[0]))forge.work=0
}
