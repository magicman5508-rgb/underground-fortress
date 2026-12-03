import {housingTypes,teamJob} from './organization.ts'
import {columns,depot,idAt,origin,soilResource,surface,xAt,yAt,type World} from './world.ts'

export const forgeSizes=[
  {name:'소형 제련소',width:2,height:1,crew:1,cost:{soil:8,stone:2},seconds:25},
  {name:'중형 제련소',width:3,height:1,crew:2,cost:{soil:17,stone:5},seconds:42},
  {name:'대형 제련소',width:4,height:2,crew:4,cost:{soil:30,stone:9},seconds:65},
] as const
// The old surface forge counts as a small forge without migrating its queue or progress.
export const forgeWidth=forgeSizes[0].width
export const forgeBuildSeconds=forgeSizes[0].seconds
export const forgeCost=forgeSizes[0].cost
export const ingotSeconds=15
export const queueLimit=25
export type Forge={kind?:number;anchor:number;progress:number;queue:{type:number;count:number}[];work:number}

export const forgeSize=(forge:Forge)=>forgeSizes[forge.kind??0]??forgeSizes[0]

export function requiresForgeCrew(world:World){
  return Boolean(world.staffedSmelting||world.specializedRoles||world.parts.some(part=>part.role==='smelt'))
}

export function smeltingWorkers(world:World){
  const teamIds=new Set(world.teams.filter(team=>teamJob(world,team)==='smelt').map(team=>team.id))
  return world.workers.filter(worker=>worker.team!==null&&teamIds.has(worker.team))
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

export function surfaceFits(world:World,anchor:number,width:number){
  const cells=surfaceCells(anchor,width)
  if(!cells.length)return false
  const reserved=new Set([depot-1,depot,depot+1,origin-1,origin,origin+1])
  for(const housing of world.housing){
    if(housing.surface)for(const cell of surfaceCells(housing.anchor,housingTypes[housing.kind].width))reserved.add(cell)
  }
  if(world.forge)for(const cell of surfaceCells(world.forge.anchor,forgeSize(world.forge).width))reserved.add(cell)
  return cells.every(cell=>!reserved.has(cell))
}

export const forgeReady=(forge:Forge)=>forge.progress>=forgeSize(forge).seconds
export const forgeLoad=(forge:Forge)=>forge.queue.reduce((total,order)=>total+order.count,0)
export function availableForgePlots(world:World,kind=0){
  const type=forgeSizes[kind]
  return type?surfaceChoices(type.width).filter(anchor=>surfaceFits(world,anchor,type.width)):[]
}

export function buildForge(world:World,anchor:number,kind=0){
  const type=forgeSizes[kind]
  if(world.over||world.rulesVersion!==2||world.forge||!type||!surfaceFits(world,anchor,type.width)
    ||world.stock[soilResource]<type.cost.soil||world.stock[4]<type.cost.stone)return false
  world.stock[soilResource]-=type.cost.soil
  world.stock[4]-=type.cost.stone
  world.forge={...(kind?{kind}:{}),anchor,progress:0,queue:[],work:0}
  return true
}

export function queueSmelting(world:World,type:number,count:number){
  const forge=world.forge
  if(world.over||!forge||!forgeReady(forge)||!Number.isInteger(type)||type<0||type>2||!Number.isSafeInteger(count)||count<1
    ||world.stock[type]<count||world.stock[3]<count||forgeLoad(forge)+count>queueLimit)return false
  world.stock[type]-=count
  world.stock[3]-=count
  const previous=forge.queue.at(-1)
  if(previous?.type===type)previous.count+=count
  else forge.queue.push({type,count})
  return true
}

export function advanceSmelting(world:World,dt:number){
  const forge=world.forge
  if(world.over||!forge||!forgeReady(forge)||!forge.queue.length||!Number.isFinite(dt)||dt<=0)return
  forge.work+=dt
  while(forge.queue.length&&forge.work+1e-8>=ingotSeconds){
    const order=forge.queue[0]
    world.ingots[order.type]++
    forge.work=Math.max(0,forge.work-ingotSeconds)
    if(--order.count===0)forge.queue.shift()
  }
  if(!forge.queue.length)forge.work=0
}
