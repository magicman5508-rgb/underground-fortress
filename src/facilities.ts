import {materials,nextTribute,rollPickaxe,spendable,tributeReserve,type Pickaxe} from './expedition.ts'
import {warehouseCapacity,warehouseIngotSpace} from './warehouse.ts'
import {efficiency,housingTypes,teamJob} from './organization.ts'
import {cellCenter,cellSize,columns,depot,idAt,origin,soilResource,surface,terrainFor,tributeAltarAnchor,xAt,yAt,type Worker,type World} from './world.ts'

export const forgeSizes=[
  {name:'소형 제련소',width:2,height:1,crew:1,cost:{soil:8,stone:2},seconds:25},
  {name:'중형 제련소',width:3,height:1,crew:2,cost:{soil:17,stone:5},seconds:42},
  {name:'대형 제련소',width:4,height:2,crew:4,cost:{soil:30,stone:9},seconds:65},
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
export type Forge={kind?:number;level?:number;anchor:number;progress:number;upgrading?:true;queue:ForgeOrder[];work:number}

export const forgeSize=(forge:Forge)=>forgeSizes[forge.kind??0]??forgeSizes[0]
export const forgeCrewCapacity=(world:Pick<World,'forge'>)=>world.forge?forgeSize(world.forge).crew:0

export function requiresForgeCrew(world:World){
  return Boolean(world.staffedSmelting||world.specializedRoles||world.parts.some(part=>part.role==='smelt'))
}

export function smeltingWorkers(world:World){
  const teamIds=new Set(world.teams.filter(team=>teamJob(world,team)==='smelt').map(team=>team.id))
  return world.workers.filter(worker=>worker.team!==null&&teamIds.has(worker.team))
}

export function forgeWorkstations(world:World,terrain=terrainFor(world)):{at:number;worker:Worker|undefined}[]{
  const forge=world.forge
  if(!forge||!forgeReady(forge)||!requiresForgeCrew(world))return []
  const type=forgeSize(forge),center=cellCenter(forge.anchor)
  const workers=smeltingWorkers(world).filter(worker=>worker.load===null&&!worker.forgeCargo)
  return Array.from({length:forgeCrewCapacity(world)},(_,index)=>({
    at:terrain.id({x:center.x-cellSize/2+(index+.5)*type.width*cellSize/type.crew,y:center.y}),
    worker:workers[index],
  }))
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
    ||!!world.forge&&surfaceCells(world.forge.anchor,forgeSize(world.forge).width).includes(anchor)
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
export function forgeLot(world:World,obstacles=surfaceObstacles(world)){
  if(world.rulesVersion!==2)return undefined
  const preferred=world.forge?.anchor??depot+2
  const fits=(anchor:number)=>{
    const cells=surfaceCells(anchor,forgeLotWidth)
    return cells.length>0&&cells.every(cell=>!obstacles.has(cell))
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
  if(world.forge)for(const cell of surfaceCells(world.forge.anchor,forgeSize(world.forge).width))reserved.add(cell)
  return cells.every(cell=>!reserved.has(cell))
}

export const forgeLevel=(forge:Forge)=>Math.max((forge.kind??0)+1,Number.isSafeInteger(forge.level)?forge.level!:1)
export const forgeSpeed=(forge:Forge)=>1+Math.max(0,forgeLevel(forge)-3)*.15
export const forgeBuildPace=(world:World)=>world.specializedRoles?0.5:1
const forgeProductionPace=(world:World)=>world.specializedRoles?0.5:1
export function forgeOutputWorkRate(world:World,effort:number){
  return world.forge&&Number.isFinite(effort)&&effort>0?effort*forgeSpeed(world.forge)*forgeProductionPace(world):0
}
export function forgeUnitSeconds(world:World,effort:number){
  const rate=forgeOutputWorkRate(world,effort)
  return rate>0?ingotSeconds/rate:undefined
}
export const forgeConstructionTarget=(forge:Forge)=>forgeLevel(forge)<=3?forgeSize(forge).seconds:35+(forgeLevel(forge)-4)*5
export const forgeReady=(forge:Forge)=>forge.progress>=forgeConstructionTarget(forge)
export const forgeLoad=(forge:Forge)=>forge.queue.reduce((total,order)=>total+order.count,0)
export const forgeOrderReady=(order:ForgeOrder)=>order.count>(order.pending??0)
export const forgeOutputFull=(world:World,order:ForgeOrder)=>order.pickaxe?false:order.type===stoneRecipeType?
  world.stock[stoneRecipeType]>=warehouseCapacity(world)[stoneRecipeType]:warehouseIngotSpace(world,order.type)===0
export function stoneRecipeAvailability(world:World){
  const due=world.specializedRoles?tributeReserve(world,soilResource):nextTribute(world).soil
  const availableSoil=Math.max(0,world.stock[soilResource]-due)
  const reserved=world.forge?.queue.reduce((sum,order)=>sum+(!order.pickaxe&&order.type===stoneRecipeType?order.count:0),0)??0
  const stoneSpace=Math.max(0,warehouseCapacity(world)[stoneRecipeType]-world.stock[stoneRecipeType]-reserved)
  const queueSpace=world.forge?Math.max(0,queueLimit-forgeLoad(world.forge)):0
  return {due,availableSoil,stoneSpace,queueSpace,max:Math.min(Math.floor(availableSoil/soilPerStone),stoneSpace,queueSpace)}
}

export const forgeProgressPercent=(work:number)=>Math.min(99,Math.max(0,Math.floor(100*work/ingotSeconds)))
type ForgeMapState='working'|'materials'|'crew'|'storage'|'paused'

export function forgeProductionTiming(world:World,paused=false){
  const forge=world.forge,order=forge?.queue[0]
  if(!forge||!order||paused||world.over||!forgeReady(forge)||!forgeOrderReady(order)||forgeOutputFull(world,order))return
  const effort=requiresForgeCrew(world)?forgeWorkstations(world).reduce((sum,{worker,at})=>
    sum+(worker?.next===null&&worker.at===at?efficiency(world,worker.team,{kind:'smelt'}):0),0):1
  const secondsPerUnit=forgeUnitSeconds(world,effort)
  if(secondsPerUnit===undefined)return
  return {secondsPerUnit,nextSeconds:secondsPerUnit*Math.max(0,1-forge.work/ingotSeconds)}
}

/** Read the head of the actual queue; never infer production from inventory. */
export function forgeMapActivity(world:World,paused=false):{type:number;percent:number;state:ForgeMapState;material?:number}|undefined{
  const forge=world.forge,order=forge?.queue[0]
  if(!forge||!order||world.over||!forgeReady(forge))return
  const percent=forgeProgressPercent(forge.work)
  const state=paused?'paused':forgeOutputFull(world,order)?'storage':!forgeOrderReady(order)?'materials':
    requiresForgeCrew(world)&&!forgeWorkstations(world).some(({worker,at})=>worker?.next===null&&worker.at===at)?'crew':'working'
  return {type:order.type,percent,state,...(order.pickaxe?{material:order.pickaxe.material}:{})}
}

export function forgeSupplyCounts(world:World){
  const forge=world.forge
  const pending=forge?.queue.reduce((total,order)=>total+(order.pending??0),0)??0
  const inTransit=world.workers.reduce((total,worker)=>total+(worker.forgeCargo?.count??0),0)
  return {waiting:Math.max(0,pending-inTransit),inTransit,delivered:forge?forgeLoad(forge)-pending:0}
}

export function supplyWorkers(world:World){
  const teamIds=new Set(world.teams.filter(team=>teamJob(world,team)==='forgeSupply').map(team=>team.id))
  return world.workers.filter(worker=>worker.team!==null&&teamIds.has(worker.team))
}
export function availableForgePlots(world:World,kind=0){
  if(!forgeSizes[kind]||world.forge)return []
  if(world.rulesVersion!==2)return surfaceChoices(forgeSizes[kind].width).filter(anchor=>surfaceFits(world,anchor,forgeSizes[kind].width))
  const lot=forgeLot(world)
  return lot===undefined?[]:[lot]
}

export function buildForge(world:World,anchor:number,kind=0){
  const type=forgeSizes[kind],lot=forgeLot(world)
  if(world.over||world.rulesVersion!==2||world.forge||!type||lot===undefined||anchor!==lot
    ||spendable(world,soilResource)<type.cost.soil||world.stock[4]<type.cost.stone)return false
  world.stock[soilResource]-=type.cost.soil
  world.stock[4]-=type.cost.stone
  world.forge={...(kind?{kind}:{}),anchor,progress:0,queue:[],work:0}
  return true
}

export function forgeUpgrade(world:World){
  const forge=world.forge
  if(!forge)return undefined
  const level=forgeLevel(forge)+1,kind=Math.min(level-1,2),next=forgeSizes[kind]
  if(!Number.isSafeInteger(level))return undefined
  const old=forgeSize(forge),anchor=forgeLot(world)
  const cost=level<=3?{soil:next.cost.soil-old.cost.soil,stone:next.cost.stone-old.cost.stone}:
    {soil:32+(level-4)*10,stone:12+(level-4)*3}
  return {kind,level,next,anchor,cost,relocates:anchor!==undefined&&anchor!==forge.anchor}
}
export function upgradeForge(world:World){
  const forge=world.forge,upgrade=forgeUpgrade(world)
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

export function queueSmelting(world:World,type:number,count:number){
  const forge=world.forge
  if(world.over||!forge||!forgeReady(forge)||!Number.isInteger(type)||type<0||type>2||!Number.isSafeInteger(count)||count<1
    ||spendable(world,type)<count||spendable(world,3)<count||forgeLoad(forge)+count>queueLimit)return false
  world.stock[type]-=count
  world.stock[3]-=count
  enqueueForgeOrder(world,forge,type,count)
  return true
}
export function queueStone(world:World,count:number){
  const forge=world.forge
  if(world.over||!forge||!forgeReady(forge)||!Number.isSafeInteger(count)||count<1||stoneRecipeAvailability(world).max<count)return false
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
  const forge=world.forge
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
    world.stock[3]+=order.count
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

export function advanceSmelting(world:World,dt:number){
  const forge=world.forge
  if(world.over||!forge||!forgeReady(forge)||!forge.queue.length||!forgeOrderReady(forge.queue[0])||forgeOutputFull(world,forge.queue[0])||!Number.isFinite(dt)||dt<=0)return
  forge.work+=forgeOutputWorkRate(world,dt)
  while(forge.queue.length&&forgeOrderReady(forge.queue[0])&&forge.work+1e-8>=ingotSeconds){
    const order=forge.queue[0]
    if(forgeOutputFull(world,order)){
      // Preserve progress on the next item when this tick just consumed
      // the last free slot, but never pre-complete a backlog behind it.
      forge.work=ingotSeconds
      break
    }
    if(order.pickaxe)world.pickaxes.push(order.pickaxe)
    else if(order.type===stoneRecipeType)world.stock[stoneRecipeType]++
    else world.ingots[order.type]++
    forge.work=Math.max(0,forge.work-ingotSeconds)
    if(--order.count===0)forge.queue.shift()
  }
  if(!forge.queue.length||!forgeOrderReady(forge.queue[0]))forge.work=0
}
