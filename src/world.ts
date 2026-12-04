import type {OfficerTutorialState} from './tutorial-officer.ts'
import type {TutorialState} from './first-shift.ts'
import {completeMiningTutorial,recordTutorialDiscovery,type MiningTutorialProgress} from './tutorial-mining.ts'
import {reserveAutoSmelting} from './auto-smelting.ts'
import {undergroundWarehouseReady,undergroundWarehouseSeconds,warehouseCapacity,warehouseTarget,warehouseTotal,type UndergroundWarehouse} from './warehouse.ts'
import {advanceSmelting,allocateForgeWorkstations,altarPlot,forgeAt,forgeBuildPace,forgeEntries,forgeName,forgeConstructionTarget,forgeOrderReady,forgeOutputFull,forgeReady,forgeSize,requiresForgeCrew,stoneRecipeType,forgeHaulInputs,forgeDeliveryRoom,forgeLocalModel,forgeProducts,forgeWarehouseSpace,teamFoundry,type Forge,type ForgeKey,type OreForgeKey,type ForgeCargo,type ForgeProduct} from './facilities.ts'
import {crowdFactor,efficiency,ensureForgeSupplyOrganization,ensureSmeltingOrganization,haulCapacity,founder,teamPresets,housingReady,housingTypes,hireWorkers,oreJobs,teamCanDig,teamCanMine,teamJob,type Candidate,type Housing,type Job,type Officer,type WorkContext,type StarterExpansion} from './organization.ts'
import {generateVeins,type OreDensity,type Vein} from './geology.ts'
import {balanceOreReserves,oreAhead,oreGround,oreUnits,solidOre} from './ore-ground.ts'
import {Terrain,gridStep} from './terrain.ts'
import {distance,pointOn,portion,supportFactor,trace,tunnelRadius,type Point,type Tunnel} from './tunnel.ts'
import {advanceClock,altarItems,altarLoad,autoWorkerTools,discoverRelic,hasRelic,nextTribute,stageTribute,tributeCargoKey,toolMultiplier,type Pickaxe,type TributeAltar,type TributeCollection,type TributeReport,type TributeStack} from './expedition.ts'

export const columns=86, rows=33, cellSize=36, surface=5
export const idAt=(x:number,y:number)=>y*columns+x
export const xAt=(id:number)=>id%columns
export const yAt=(id:number)=>Math.floor(id/columns)
export const depot=idAt(12,surface)
export const origin=idAt(19,surface)
export const tributeAltarAnchor=idAt(21,surface)
export const resources=['금광석','철광석','구리광석','석탄','석재','꿈의 광물','흙']
export const oreColors=[0xffc967,0xaab9cc,0xe58a60,0x8f8dba,0xbf9d82,0x94f4dd,0xc39166]
export {storageCaps,stockLimit} from './warehouse.ts'
export const soilResource=6
export const soilUnitsPerLoad=3
export const stoneUnitsPerLoad=12
export type Role='mine'|'dig'|'haul'|'build'|'smelt'
export type Cell={room:boolean;vein:number|null;site:number|null;pile:number[];roomProgress:number}
export type Part={id:number;name:string;role:Role}
export type Team={id:number;name:string;part:number;job?:Job;haulPriority?:number;foundry?:ForgeKey}
export type Worker={id:number;name:string;team:number|null;at:number;next:number|null;step:number;load:{type:number;count:number}|null;status:string;forgeCargo?:ForgeCargo;forgeProduct?:ForgeProduct;crowd?:{vein:number;serial:number};mining?:{order:number;nav:number;work:number}}
type Work={id:number;target:string;paused?:boolean}
export type DigOrder=Work&{kind:'room'|'tunnel';cells:number[];waiting?:boolean;blockedBy?:number[];blockedRoom?:number}
export type MineOrder=Work&{kind:'mine';vein:number;excludedTeams?:number[]}
export type BoreOrder=Work&{kind:'bore';digId:number;approvedVeins?:number[]}
export type Order=DigOrder|MineOrder|BoreOrder
export const isDigOrder=(order:Order):order is DigOrder=>order.kind==='tunnel'||order.kind==='room'
export function digPlanState(order:DigOrder,bore:undefined|Work){
  // A stopped excavation is still available in Work, but its unapproved
  // extension is not an active map plan. Canceling a bore removes that plan.
  if(order.waiting&&!bore)return undefined
  return order.paused||bore?.paused?'paused':order.waiting?'boring':'digging'
}
export const oreProductionSeconds=25
export const orePileCapacity=8
export type World={
  version:7;starterExpansion?:StarterExpansion;officerTutorial?:OfficerTutorialState;tutorial?:TutorialState;miningTutorial?:MiningTutorialProgress;tutorialIntro?:true;starterBeds?:10;digProfile?:'strata';warehouseLevel?:number;undergroundWarehouses?:UndergroundWarehouse[];rulesVersion?:2;specializedRoles?:true;staffedSmelting?:true;forgeSupply?:true;forgeLocalStorage?:true;forgeTeamSetup?:true;autoStone?:true;autoSmelt?:true;autoSmeltNext?:OreForgeKey;forge?:Forge;stoneForge?:Forge;oreForges?:Partial<Record<OreForgeKey,Forge>>;officers:Officer[];cards:Candidate[];housing:Housing[];oreMined:Record<number,number>;oreExcluded:number[];oreBaseline?:number[];oreRichness?:'lean';soilRemainder:number;stoneRemainder:number;cells:Cell[];veins:Vein[];workers:Worker[];parts:Part[];teams:Team[];orders:Order[];tunnels:Tunnel[]
  stock:number[];ingots:number[];recruitTickets?:number;serial:number;time:number;tribute:number;tributeNoticeSeen?:number;tributeAltar?:TributeAltar;tributeCollected?:TributeCollection;over:boolean;tributeFailure?:TributeReport
  altar:boolean;revived:boolean;pickaxes:Pickaxe[];relics:number[];activeRelics:number[]
}
const emptyPile=()=>resources.map(()=>0)
export function createCampaignWorld(random=Math.random):World{
  const world=createWorld(random,2,true,'scarce',true,'lean')
  ensureSmeltingOrganization(world)
  ensureForgeSupplyOrganization(world)
  return world
}
export function createWorld(random=Math.random,rulesVersion?:2,specializedRoles?:true,sparseOre:OreDensity=false,oreTeams=false,oreRichness?:World['oreRichness']):World {
  const oreSpecialists=!!specializedRoles&&oreTeams
  const {membership,veins}=generateVeins(random,sparseOre)
  const cells=Array.from({length:columns*rows},(_,id)=>({
    room:false,site:null,
    vein:membership.get(id)??null,pile:emptyPile(),roomProgress:0,
  }))
  const world:World={
    version:7,...(oreRichness?{oreRichness}:{}),...(oreSpecialists?{starterBeds:10 as const}:{}),...(sparseOre==='scarce'?{digProfile:'strata' as const}:{}),...(rulesVersion===2?{rulesVersion}:{}),...(specializedRoles?{specializedRoles}:{}),officers:[],cards:[],housing:[],oreMined:{},oreExcluded:[],soilRemainder:0,stoneRemainder:0,cells,veins,workers:[],tunnels:[],
    parts:specializedRoles?[
      {id:1,name:'광산파트',role:'mine'},{id:2,name:'터널굴착파트',role:'dig'},
      {id:3,name:'운반파트',role:'haul'},{id:4,name:'건설파트',role:'build'},
    ]:[{id:1,name:'광산파트',role:'mine'},{id:2,name:'운반파트',role:'haul'}],
    teams:specializedRoles?[
      {id:5,name:teamPresets[oreSpecialists?'iron':'mine']+'팀',part:1,job:oreSpecialists?'iron':'mine'},{id:6,name:'터널굴착팀',part:2,job:'dig'},
      {id:7,name:'운반팀',part:3,job:'haul'},{id:8,name:'시설건설팀',part:4,job:'build'},
      ...(oreSpecialists?(['coal','copper','gold'] as const).map((job,index)=>({id:9+index,name:teamPresets[job]+'팀',part:1,job})):[]),
    ]:[{id:3,name:'굴착팀',part:1,job:'mixed'},{id:4,name:'제1운반팀',part:2,job:'haul'}],
    orders:[],stock:[0,0,0,5,0,0,0],ingots:[0,0,0],serial:oreSpecialists?12:specializedRoles?9:5,time:0,tribute:0,over:false,
    altar:false,revived:false,pickaxes:[],relics:[],activeRelics:[],
  }
  balanceOreReserves(world,terrainFor(world))
  const lineup=oreSpecialists?[5,9,6,6,7,7,8,8,10,11]:specializedRoles?[5,5,6,6,7,7,8,8]:[3,3,4,null]
  for(const [index,team] of lineup.entries()){
    const worker=addWorker(world,team)
    if(specializedRoles){
      // Start on separate, navigable surface cells so the crews can be
      // distinguished at a glance rather than overlaid at the warehouse.
      const entrance=cellCenter(origin)
      const position={x:entrance.x+22+index*26,y:entrance.y}
      const terrain=terrainFor(world)
      worker.at=terrain.nearest(position,8)??worker.at
    }
  }
  world.officers.push(founder(world.serial++))
  return world
}
export function addWorker(world:World,team:number|null){
  const id=world.serial++
  const worker:Worker={id,name:'인부 '+id,team,at:terrainFor(world).id(cellCenter(depot)),next:null,step:0,load:null,status:'대기'}
  world.workers.push(worker)
  return worker
}
export function veinAt(world:World,id:number){
  const vein=world.cells[id].vein
  return vein===null?undefined:world.veins[vein]
}
export const hire=(world:World)=>hireWorkers(world,1)
export function neighbors(id:number) {
  const x=xAt(id),y=yAt(id)
  const result:number[]=[]
  for(const dy of [0,-1,1]) for(const dx of [0,-1,1]) {
    if((dx||dy)&&x+dx>=0&&x+dx<columns&&y+dy>=surface&&y+dy<rows) result.push(idAt(x+dx,y+dy))
  }
  return result
}
export const ground=(surface+1)*cellSize
export const cellCenter=(id:number):Point=>({x:(xAt(id)+.5)*cellSize,y:(yAt(id)+.5)*cellSize})
export const starterPassage=[cellCenter(origin),cellCenter(idAt(xAt(origin),surface+1))] as const
// Surface jobs still use the continuous road. Only the original gate can
// carve through the intact layer below it, even when loading old geometry.
export const gateX=starterPassage[0].x
export const gateHalfWidth=tunnelRadius-5
export const sealedSurfaceY=ground+gridStep
export const singleGate=(world:World)=>Boolean(world.rulesVersion===2&&world.specializedRoles)
const insideGate=(point:Point)=>Math.abs(point.x-gateX)<=gateHalfWidth
const openUnderGate=(point:Point)=>point.y>=sealedSurfaceY||insideGate(point)
const legalGatePath=(point:Point)=>point.y>=sealedSurfaceY||insideGate(point)
export const soilAt=(point:Point)=>idAt(Math.floor(point.x/cellSize),Math.floor(point.y/cellSize))
const terrains=new WeakMap<World,Terrain>()
export function buildTerrain(world:World,physical=true){
  const terrain=new Terrain(columns*cellSize,rows*cellSize,cellCenter(origin).y,singleGate(world)?openUnderGate:undefined)
  const ore=physical?oreGround(world,terrain):undefined
  const free=(nav:number)=>!ore||!solidOre(world,ore,nav)
  terrain.passage(...starterPassage,free)
  for(const tunnel of world.tunnels){
    if(!tunnel.opened)continue
    const points=portion(tunnel.path,0,tunnel.opened)
    points.forEach((point,i)=>{if(i)terrain.passage(points[i-1],point,free)})
  }
  world.cells.forEach((cell,id)=>{
    if(cell.room)terrain.room(xAt(id)*cellSize,yAt(id)*cellSize,cellSize,free)
  })
  if(ore){
    terrain.openNodes(Object.keys(world.oreMined).map(Number).filter(nav=>ore.tiles.has(nav)&&free(nav)))
  }
  return terrain
}
export function terrainFor(world:World){
  const previous=terrains.get(world)
  if(previous)return previous
  const terrain=buildTerrain(world)
  terrains.set(world,terrain)
  return terrain
}
export function recoverSealedEntranceWorkers(world:World){
  if(world.over||!singleGate(world)||!world.tunnels.some(tunnel=>tunnel.opened>0&&
    portion(tunnel.path,0,tunnel.opened).some(p=>!insideGate(p)&&p.y<sealedSurfaceY+tunnelRadius)))return 0
  const terrain=terrainFor(world),gate=terrain.id(starterPassage[0])
  const connected=terrain.routes(gate)
  let returned=0
  for(const worker of world.workers){
    if(!connected.has(worker.at)){
      worker.at=gate
      worker.next=null;worker.step=0
      delete worker.mining
      worker.status='입구로 복귀'
      returned++
    }else if(worker.next!==null&&!connected.has(worker.next)){
      worker.next=null;worker.step=0
    }
  }
  return returned
}
export function tunnelAllowed(world:World,points:Point[]){
  if(world.over||!points.length)return false
  if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>=columns*cellSize||p.y<cellCenter(origin).y||p.y>=rows*cellSize))return false
  return (!singleGate(world)||trace(points).every(legalGatePath))&&terrainFor(world).nearest(points[0],8)!==undefined
}
export function addTunnel(world:World,points:Point[],target:string){
  if(!tunnelAllowed(world,points)||world.specializedRoles&&!orderTargetAllowed(world,target,'tunnel'))return false
  const path=trace(points)
  if((path.at(-1)?.distance??0)<6)return false
  const id=world.serial++
  world.tunnels.push({id,path,opened:0})
  world.orders.push({id,cells:[],target,kind:'tunnel'})
  return true
}
function roomStand(terrain:Terrain,id:number){
  const x0=xAt(id)*cellSize,y0=yAt(id)*cellSize
  const adjacent:number[]=[]
  for(let y=y0-gridStep;y<=y0+cellSize;y+=gridStep){
    for(let x=x0-gridStep;x<=x0+cellSize;x+=gridStep){
      const outsideX=x<x0||x>=x0+cellSize,outsideY=y<y0||y>=y0+cellSize
      if(outsideX&&outsideY)continue
      const at=terrain.id({x,y})
      if(terrain.open[at])adjacent.push(at)
    }
  }
  return adjacent
}
export function roomAllowed(world:World,cells:number[]){
  return !world.over&&cells.length>0&&cells.every(id=>yAt(id)>surface&&id<world.cells.length&&Number.isInteger(id))
    &&cells.some(id=>roomStand(terrainFor(world),id).length>0)
}
export function addRoom(world:World,cells:number[],target:string){
  if(!roomAllowed(world,cells)||world.specializedRoles&&!orderTargetAllowed(world,target,'room'))return false
  const work=[...new Set(cells)].filter(id=>!world.cells[id].room)
  if(!work.length)return false
  world.orders.push({id:world.serial++,cells:work,target,kind:'room'})
  return true
}
export function roleOf(world:World,w:Worker) {
  const team=world.teams.find(t=>t.id===w.team)
  const job=teamJob(world,team)
  if(job==='forgeSupply')return 'haul'
  return job==='haul'||job==='build'||job==='smelt'||!job?job:'mine'
}
export function digRate(depth:number,profile?:World['digProfile']){
  const base=cellSize/(5*(depth<10?4.8:depth<17?7:9.5))
  // Preserve the first layer and progressively harden lower rock. The saved
  // profile means older campaigns keep the pace their original plans assumed.
  return profile==='strata'?base/(1+Math.max(0,depth-10)*.065):base
}
export function oreAtCell(world:World,terrain:Terrain,id:number){
  const ore=oreGround(world,terrain)
  return (ore.cells.get(id)??[]).filter(nav=>solidOre(world,ore,nav))
}
export function addMineOrder(world:World,veinId:number,target='all',replaceTeam=true){
  const vein=world.veins[veinId]
  if(world.over||!vein?.discovered||vein.remaining<=0||world.orders.some(o=>o.kind==='mine'&&o.vein===veinId)
    ||!orderTargetAllowed(world,target,'mine',vein.ore))return false
  const order:MineOrder={kind:'mine',id:world.serial++,vein:veinId,target}
  if(replaceTeam)switchMiningTeam(world,order)
  world.orders.push(order)
  return true
}

function switchMiningTeam(world:World,order:MineOrder){
  const team=world.teams.find(t=>'t'+t.id===order.target)
  if(!team)return
  const members=world.workers.filter(worker=>worker.team===team.id)
  const individualTargets=new Set(members.map(worker=>'w'+worker.id))
  const replaced=new Set<number>()
  for(const previous of [...world.orders]){
    if(previous.kind!=='mine'||previous.id===order.id)continue
    if(previous.target===order.target||individualTargets.has(previous.target)){
      replaced.add(previous.id)
      cancelOrder(world,previous.id)
    }else if(previous.target==='all'&&teamCanMine(world,team,world.veins[previous.vein]?.ore)){
      replaced.add(previous.id)
      if(!previous.excludedTeams?.includes(team.id))(previous.excludedTeams??=[]).push(team.id)
      const ore=world.veins[previous.vein]?.ore
      if(!teamsForOrder(world,'mine',ore).some(other=>!previous.excludedTeams?.includes(other.id)))cancelOrder(world,previous.id)
    }
  }
  for(const worker of members){
    const work=workerToolWork(worker)
    if(work?.kind==='mine'&&replaced.has(work.order))activeToolWork.delete(worker)
    if(worker.mining&&replaced.has(worker.mining.order))delete worker.mining
  }
}

export function addBoreOrder(world:World,digId:number){
  const dig=world.orders.find(o=>o.id===digId)
  if(world.over||!dig||!isDigOrder(dig)||!dig.waiting||world.orders.some(o=>o.kind==='bore'&&o.digId===digId))return false
  world.orders.push({kind:'bore',id:world.serial++,digId,target:world.specializedRoles?'all':dig.target,
    ...(world.rulesVersion===2?{approvedVeins:[...(dig.blockedBy??[])]}:{})})
  return true
}

export function teamsForOrder(world:World,kind:Order['kind'],ore?:number){
  return world.teams.filter(team=>kind==='tunnel'||kind==='room'?teamCanDig(world,team):teamCanMine(world,team,ore))
}
function orderTargetAllowed(world:World,target:string,kind:Order['kind'],ore?:number){
  if(target==='all')return true
  const team=target.startsWith('w')?world.workers.find(w=>'w'+w.id===target)?.team:
    world.teams.find(t=>'t'+t.id===target)?.id
  return team!=null&&teamsForOrder(world,kind,ore).some(t=>t.id===team)
}
export function setOrderTarget(world:World,id:number,target:string){
  const order=world.orders.find(o=>o.id===id)
  if(world.over||!order||order.kind==='bore')return false
  if(world.specializedRoles||order.kind==='mine'){
    if(!orderTargetAllowed(world,target,order.kind,order.kind==='mine'?world.veins[order.vein]?.ore:undefined))return false
  }else if(target!=='all'&&!world.teams.some(team=>'t'+team.id===target))return false
  if(order.target===target)return true
  order.target=target
  if(order.kind==='mine'){
    delete order.excludedTeams
    switchMiningTeam(world,order)
  }
  const affected:Order[]=[order]
  if(!world.specializedRoles)for(const item of world.orders)if(item.kind==='bore'&&item.digId===id){item.target=target;affected.push(item)}
  for(const worker of world.workers){
    const activity=workerToolWork(worker)
    if(activity&&'order' in activity&&affected.some(item=>item.id===activity.order&&!eligibleFor(item,worker)))activeToolWork.delete(worker)
  }
  return true
}

export function setOrderPaused(world:World,id:number,paused:boolean){
  const order=world.orders.find(o=>o.id===id)
  if(world.over||!order)return false
  order.paused=paused
  if(paused){
    const affected=new Set(world.orders.filter(o=>o.id===id||o.kind==='bore'&&o.digId===id).map(o=>o.id))
    clearToolOrders(world,affected)
  }
  return true
}

export function cancelOrder(world:World,id:number){
  if(world.over||!world.orders.some(o=>o.id===id))return false
  const removed=new Set(world.orders.filter(o=>o.id===id||(o.kind==='bore'&&o.digId===id)).map(o=>o.id))
  world.orders=world.orders.filter(o=>!removed.has(o.id))
  clearToolOrders(world,removed)
  for(const worker of world.workers){
    if(!worker.mining||!removed.has(worker.mining.order))continue
    delete worker.mining
  }
  return true
}
function expose(world:World,terrain:Terrain,ids:number[],worker:Worker,earth:boolean){
  for(const nav of ids){
    const point=terrain.point(nav)
    if(point.y<ground)continue
    const id=soilAt(point),cell=world.cells[id]
    if(earth&&++world.soilRemainder>=soilUnitsPerLoad){
      world.soilRemainder-=soilUnitsPerLoad
      cell.pile[soilResource]++
    }
    if(earth&&++world.stoneRemainder>=stoneUnitsPerLoad){
      world.stoneRemainder-=stoneUnitsPerLoad
      cell.pile[4]++
    }
    if(cell.site!==null)continue
    cell.site=nav
    const depth=yAt(id)
    if(depth>=17)discoverRelic(world,2)
    if(depth>=23)discoverRelic(world,3)
  }
}
export type OreDiscovery={orderId:number;veinId:number}
const oreDiscoveries=new WeakMap<World,OreDiscovery[]>()
export function takeOreDiscoveries(world:World):OreDiscovery[]{
  const discoveries=oreDiscoveries.get(world)??[]
  oreDiscoveries.delete(world)
  return discoveries
}

function scout(world:World,terrain:Terrain,navs:number[],order:DigOrder){
  if(!navs.length)return
  order.waiting=true
  const ore=oreGround(world,terrain)
  const ids=[...new Set(navs.flatMap(nav=>{
    const tile=ore.tiles.get(nav)
    return tile?[tile.vein]:[]
  }))]
  order.blockedBy=ids
  const manual=world.rulesVersion===2
  if(manual){
    // A bore only authorizes the ore at the current obstacle, not later discoveries.
    const bore=world.orders.find(o=>o.kind==='bore'&&o.digId===order.id
      &&o.approvedVeins&&ids.some(id=>!o.approvedVeins!.includes(id)))
    if(bore)cancelOrder(world,bore.id)
  }
  for(const id of ids){
    const vein=world.veins[id]
    if(vein.discovered)continue
    vein.discovered=true
    if(manual){
      recordTutorialDiscovery(world,id)
      const discovered=oreDiscoveries.get(world)??[]
      discovered.push({orderId:order.id,veinId:id})
      oreDiscoveries.set(world,discovered)
      continue
    }
    const teamId=order.target.startsWith('w')?world.workers.find(w=>'w'+w.id===order.target)?.team:Number(order.target.slice(1))
    const job=teamJob(world,world.teams.find(t=>t.id===teamId))
    const canProduce=job==='mixed'||job==='mine'||job!==undefined&&oreJobs[job]===vein.ore
    addMineOrder(world,vein.id,canProduce?'t'+teamId:'all',false)
  }
}
export function tunnelBlockers(world:World,tunnel:Tunnel,lookahead=1.25){
  const terrain=terrainFor(world),ore=oreGround(world,terrain)
  if(tunnel.opened>=tunnel.path.at(-1)!.distance)return []
  const to=Math.min(tunnel.path.at(-1)!.distance,tunnel.opened+lookahead)
  const points=portion(tunnel.path,tunnel.opened,to)
  return [...new Set(points.slice(1).flatMap((point,i)=>oreAhead(world,terrain,ore,points[i],point)))]
}
function move(w:Worker,target:number,routes:Map<number,number>,status:string){
  w.status=status
  if(target===w.at||!routes.has(target))return
  let next=target
  while(routes.get(next)!==w.at)next=routes.get(next)!
  w.next=next
  w.step=0
}
function skillContext(at:Point,work:Point,mining:boolean,ore:number):WorkContext{
  const depth=Math.floor(work.y/cellSize)
  const dx=Math.abs(at.x-work.x),dy=Math.abs(at.y-work.y)
  const direction=dy>dx*1.5?'vertical':dx>dy*1.5?'horizontal':'slope'
  return {kind:mining?'mine':'dig',ore,depth,direction}
}
function skill(world:World,w:Worker,at:Point,work:Point,mining:boolean,ore:number){
  const context=skillContext(at,work,mining,ore),depth=context.depth!
  return effective(world,w.team,context)
    *toolMultiplier(activeWorkerTools.get(world)?.get(w.id),!mining,ore,depth>9,depth>16)
    *(hasRelic(world,mining?3:1)?mining?1.25:1.2:1)
}

const activeWorkerTools=new WeakMap<World,ReadonlyMap<number,Pickaxe>>()
const workEffects=new WeakMap<World,Map<string,number>>()
function effective(world:World,team:number|null,context:WorkContext){
  const values=workEffects.get(world)!
  const key=[team,context.kind,context.ore,context.depth,context.direction,context.loaded].join('/')
  const previous=values.get(key)
  if(previous!==undefined)return previous
  const value=efficiency(world,team,context)
  values.set(key,value)
  return value
}
function storageSpace(world:World,type:number){
  const space=warehouseTotal(world)-world.stock.reduce((a,b)=>a+b,0)
  return Math.min(space,warehouseCapacity(world)[type]-world.stock[type])
}
const haulRotation=new WeakMap<Worker,number>()
const routeLengths=new WeakMap<Map<number,number>,Map<number,number>>()
function routeLength(terrain:Terrain,routes:Map<number,number>,target:number){
  let lengths=routeLengths.get(routes)
  if(!lengths){lengths=new Map();routeLengths.set(routes,lengths)}
  const cached=lengths.get(target)
  if(cached!==undefined)return cached
  const trail:number[]=[]
  let cursor=target
  while(!lengths.has(cursor)){
    const previous=routes.get(cursor)!
    if(previous===cursor){lengths.set(cursor,0);break}
    trail.push(cursor)
    cursor=previous
  }
  let length=lengths.get(cursor)!
  // Integer weights are proportional to the normal/diagonal path segments.
  // Equal path lengths stay equal regardless of the order of those segments.
  for(let i=trail.length-1;i>=0;i--){
    const node=trail[i]
    const diagonal=Math.abs(node-cursor)!==1&&Math.abs(node-cursor)!==terrain.columns
    length+=diagonal?1414:1000
    lengths.set(node,length)
    cursor=node
  }
  return length
}

function tributeHaulTargets(world:World){
  const due=nextTribute(world),targets=resources.map(()=>0)
  targets[soilResource]=due.soil
  targets[1]=due.ironOre??0
  const queued=[0,0,0]
  for(const {forge} of forgeEntries(world))for(const order of forge.queue){
    if(!order.pickaxe&&order.type>=0&&order.type<3)queued[order.type]+=order.count
  }
  due.ingots.forEach((required,type)=>{
    // The inputs for already queued ingots left the warehouse on reservation.
    const missing=Math.max(0,required-world.ingots[type]-queued[type])
    targets[type]+=missing
    targets[3]+=missing
  })
  for(const item of altarItems(world))if(!item.ingot)targets[item.index]=Math.max(0,targets[item.index]-item.count)
  return targets
}

type AltarTrip={stage:number;cargo:TributeStack;picked:boolean}
const altarTrips=new WeakMap<Worker,AltarTrip>()
function carryTribute(world:World,terrain:Terrain,worker:Worker,routes:Map<number,number>,claims:Map<number,number>,altar:number){
  if(!world.specializedRoles)return false
  const from=terrain.id(cellCenter(depot)),to=altar
  if(!routes.has(from)||!routes.has(to))return false
  let trip=altarTrips.get(worker)
  if(trip?.stage!==world.tribute){
    const cargo=altarLoad(world,haulCapacity(world,effective(world,worker.team,{kind:'haul'})),claims)
    if(!cargo)return false
    trip={stage:world.tribute,cargo,picked:false}
    altarTrips.set(worker,trip)
    const key=tributeCargoKey(cargo)
    claims.set(key,(claims.get(key)??0)+cargo.count)
  }
  if(!trip.picked){
    if(worker.at!==from){move(worker,from,routes,'공물을 받으러 이동');return true}
    trip.picked=true
  }
  if(worker.at!==to){move(worker,to,routes,'제단으로 공물 운반');return true}
  stageTribute(world,trip.cargo)
  altarTrips.delete(worker)
  const key=tributeCargoKey(trip.cargo)
  claims.set(key,Math.max(0,(claims.get(key)??0)-trip.cargo.count))
  worker.status='공물 제단 하차 완료'
  return true
}
export function carriedTribute(world:World,worker:Worker){
  const trip=altarTrips.get(worker)
  return trip?.picked&&trip.stage===world.tribute?trip.cargo:undefined
}

type WarehouseDrop={anchor:number;at:number}
// Claims guide trip assignment only. The pile is not debited until pickup; saved
// games can safely reconstruct assignments as workers finish their current step.
type PickupClaim={team:number|null;site:number;cell:Cell;type:number;count:number;stage:number;preference:number|undefined;revision:number}
const pickupClaims=new WeakMap<Worker,PickupClaim>()
type PickupLedger={piles:Map<Cell,number[]>;incoming:number[]}
function updatePickupLedger(ledger:PickupLedger,claim:PickupClaim,sign:1|-1){
  let held=ledger.piles.get(claim.cell)
  if(!held){held=resources.map(()=>0);ledger.piles.set(claim.cell,held)}
  held[claim.type]+=sign*claim.count
  ledger.incoming[claim.type]+=sign*claim.count
}
function releasePickup(w:Worker,ledger:PickupLedger){
  const claim=pickupClaims.get(w)
  if(claim){updatePickupLedger(ledger,claim,-1);pickupClaims.delete(w)}
}
function cartSpace(world:World,type:number,incoming:number[]){
  const total=world.stock.reduce((sum,count,index)=>sum+count+incoming[index],0)
  return Math.max(0,Math.min(warehouseTotal(world)-total,warehouseCapacity(world)[type]-world.stock[type]-incoming[type]))
}
function collectPickupClaims(world:World,terrain:Terrain,drops:WarehouseDrop[],incoming:number[]){
  const ledger:PickupLedger={piles:new Map(),incoming}
  for(const worker of world.workers){
    const claim=pickupClaims.get(worker)
    if(!claim)continue
    const team=world.teams.find(team=>team.id===worker.team)
    if(worker.team!==claim.team||worker.load||worker.forgeCargo||teamJob(world,team)!=='haul'
      ||team?.haulPriority!==claim.preference||world.tribute!==claim.stage||claim.cell.site!==claim.site){
      pickupClaims.delete(worker);continue
    }
    if(claim.revision!==terrain.revision){
      const routes=routesFor(terrain,worker.at)
      if(!routes.has(claim.site)||!drops.some(drop=>routes.has(drop.at))){pickupClaims.delete(worker);continue}
      claim.revision=terrain.revision
    }
    const remaining=claim.cell.pile[claim.type]-(ledger.piles.get(claim.cell)?.[claim.type]??0)
    claim.count=Math.min(claim.count,remaining,cartSpace(world,claim.type,incoming))
    if(claim.count<=0){pickupClaims.delete(worker);continue}
    updatePickupLedger(ledger,claim,1)
  }
  return ledger
}
function haul(world:World,terrain:Terrain,w:Worker,routes:Map<number,number>,piles:Cell[],ledger:PickupLedger,tributeTargets:number[],drops:WarehouseDrop[]){
  const {incoming}=ledger
  let destination:WarehouseDrop|undefined,shortest=Infinity
  for(const drop of drops){
    if(!routes.has(drop.at))continue
    const length=drops.length===1?0:routeLength(terrain,routes,drop.at)
    if(length<shortest){destination=drop;shortest=length}
  }
  if(!destination){releasePickup(w,ledger);w.status='창고로 가는 경로 없음';return}
  if(w.load){
    if(w.at!==destination.at){move(w,destination.at,routes,'창고로 운반');return}
    const {type,count}=w.load
    incoming[type]-=count
    const amount=Math.min(Math.max(0,storageSpace(world,type)),count)
    world.stock[type]+=amount
    if(amount<count){
      world.cells[destination.anchor].site=destination.at
      world.cells[destination.anchor].pile[type]+=count-amount
    }
    w.load=null
    w.status=amount>0?'하차 완료':'창고 부족 · 입고 대기'
    return
  }
  const held=pickupClaims.get(w)
  if(held){
    if(held.cell.site===held.site&&routes.has(held.site)){
      if(w.at!==held.site){move(w,held.site,routes,'적치장으로 이동');return}
      releasePickup(w,ledger)
      const amount=Math.min(held.count,held.cell.pile[held.type],cartSpace(world,held.type,incoming),
        haulCapacity(world,effective(world,w.team,{kind:'haul',ore:held.type})))
      if(amount>0){
        held.cell.pile[held.type]-=amount
        incoming[held.type]+=amount
        w.load={type:held.type,count:amount}
        haulRotation.set(w,(held.type+1)%resources.length)
        w.status='상차 완료'
        return
      }
    }else releasePickup(w,ledger)
  }
  const first=haulRotation.get(w)??soilResource
  const preference=world.teams.find(team=>team.id===w.team)?.haulPriority
  const stocked=world.stock.map((count,type)=>count+incoming[type])
  const totalFree=warehouseTotal(world)-stocked.reduce((sum,count)=>sum+count,0)
  const caps=warehouseCapacity(world)
  const space=caps.map((cap,type)=>Math.max(0,Math.min(totalFree,cap-stocked[type])))
  const shortages=caps.map((cap,type)=>Math.max(0,1-stocked[type]/warehouseTarget(cap)))
  // Tribute shortfalls beat even a team's chosen material. Manual preference
  // still applies outside tribute; automatic crews then fill the emptier bays.
  const priority=(type:number)=>stocked[type]<tributeTargets[type]?2:type===preference?1:0
  let blocked=false,reserved=false
  let pickup:{cell:Cell;site:number;type:number;priority:number;shortage:number;distance:number;rotation:number}|undefined
  for(const cell of piles){
    const site=cell.site
    if(site===null||!routes.has(site))continue
    let span:number|undefined
    const claimed=ledger.piles.get(cell)
    cell.pile.forEach((count,type)=>{
      if(!count)return
      if(count<=(claimed?.[type]??0)){reserved=true;return}
      if(space[type]<=0){blocked=true;return}
      const rank=priority(type),shortage=shortages[type]
      if(pickup&&(rank<pickup.priority||rank===pickup.priority&&shortage<pickup.shortage))return
      const candidateDistance=span??=routeLength(terrain,routes,site)
      const rotation=(type+resources.length-first)%resources.length
      if(!pickup||rank>pickup.priority||shortage>pickup.shortage
        ||candidateDistance<pickup.distance
        ||candidateDistance===pickup.distance&&(rotation<pickup.rotation||rotation===pickup.rotation&&site<pickup.site)){
        pickup={cell,site,type,priority:rank,shortage,distance:candidateDistance,rotation}
      }
    })
  }
  if(!pickup){w.status=blocked?'창고 부족 · 입고 대기':reserved?'수거 예약 대기':'수거할 적치물 없음';return}
  const {cell,site,type}=pickup
  const amount=Math.min(space[type],cell.pile[type]-(ledger.piles.get(cell)?.[type]??0),haulCapacity(world,effective(world,w.team,{kind:'haul',ore:type})))
  if(site!==w.at){
    const claim={team:w.team,site,cell,type,count:amount,stage:world.tribute,preference,revision:terrain.revision}
    pickupClaims.set(w,claim)
    updatePickupLedger(ledger,claim,1)
    move(w,site,routes,'적치장으로 이동')
    return
  }
  cell.pile[type]-=amount
  incoming[type]+=amount
  w.load={type,count:amount}
  haulRotation.set(w,(type+1)%resources.length)
  w.status='상차 완료'
}
function deliverForgeSupplies(world:World,terrain:Terrain,worker:Worker,routes:Map<number,number>,claims:Map<number,number>){
  const entries=forgeEntries(world)
  const cargo=worker.forgeCargo
  if(cargo){
    const target=entries.find(({forge})=>forge.queue.some(order=>order.id===cargo.order))?.forge
    if(!target){delete worker.forgeCargo;return}
    if(!forgeReady(target)){worker.status='제련소 건설 대기';return}
    const destination=terrain.id(cellCenter(target.anchor))
    if(!routes.has(destination)){worker.status='제련소 경로 대기';return}
    if(worker.at!==destination){move(worker,destination,routes,'제련소로 자재 운반');return}
    const order=target.queue.find(order=>order.id===cargo.order)!
    order.pending=Math.max(0,(order.pending??0)-cargo.count)
    claims.set(cargo.order,Math.max(0,(claims.get(cargo.order)??0)-cargo.count))
    delete worker.forgeCargo
    worker.status='제련 자재 하차 완료'
    return
  }
  const ready=entries.filter(({forge})=>forgeReady(forge))
  const target=ready.flatMap(({forge})=>{
    const order=forge.queue.find(order=>order.id!==undefined&&(order.pending??0)>(claims.get(order.id)??0)
      &&forgeDeliveryRoom(world,forge,order,claims)>0)
    return order&&routes.has(terrain.id(cellCenter(forge.anchor)))?[{forge,order}]:[]
  }).sort((a,b)=>a.order.id!-b.order.id!)[0]
  if(!target){worker.status=ready.length?'제련 보급 대기':'제련소 건설 대기';return}
  const {order,forge}=target
  if(order.id===undefined)return
  const destination=terrain.id(cellCenter(forge.anchor))
  const source=terrain.id(cellCenter(depot))
  if(!routes.has(source)){worker.status='창고로 가는 경로 없음';return}
  if(worker.at!==source){move(worker,source,routes,'제련 자재를 받으러 창고로 이동');return}
  if(!routes.has(destination)){worker.status='제련소 경로 대기';return}
  // A bundle contains the inputs for one output, already reserved in the warehouse.
  const id=order.id
  const alreadyClaimed=claims.get(id)??0
  const inputs=forgeHaulInputs(order)
  const capacity=haulCapacity(world,effective(world,worker.team,{kind:'haul',ore:inputs.resource}))
  const count=Math.min((order.pending??0)-alreadyClaimed,forgeDeliveryRoom(world,forge,order,claims),Math.max(1,Math.floor(capacity/inputs.units)))
  worker.forgeCargo={order:id,type:order.type,count}
  claims.set(id,alreadyClaimed+count)
  worker.status='제련 자재 상차 완료'
}

// Finished products live in the building until a courier physically picks them up.
// Only free warehouse space is booked, and the worker retains goods if it fills en route.
function returnForgeProducts(world:World,terrain:Terrain,worker:Worker,routes:Map<number,number>,outgoing:Map<number,number>){
  const destination=terrain.id(cellCenter(depot))
  const cargo=worker.forgeProduct
  if(cargo){
    if(worker.at!==destination){
      if(routes.has(destination))move(worker,destination,routes,'제련품을 창고로 운반')
      else worker.status='창고 경로 대기'
      return true
    }
    const count=Math.min(cargo.count,forgeWarehouseSpace(world,cargo.type))
    const inventory=cargo.type===stoneRecipeType?world.stock:world.ingots
    inventory[cargo.type]+=count
    outgoing.set(cargo.type,Math.max(0,(outgoing.get(cargo.type)??0)-count))
    cargo.count-=count
    if(!cargo.count){delete worker.forgeProduct;worker.status='제련품 하차 완료'}
    else worker.status='창고 가득 참 · 제련품 하차 대기'
    return true
  }
  if(!routes.has(destination))return false
  const free=(type:number)=>forgeWarehouseSpace(world,type)-(outgoing.get(type)??0)
  const stops=forgeEntries(world).flatMap(({forge})=>{
    if(!forge.output)return []
    const at=terrain.id(cellCenter(forge.anchor))
    const type=forgeProducts.find(type=>(forge.output?.[type]??0)>0&&free(type)>0)
    return type===undefined||!routes.has(at)?[]:[{forge,type,at}]
  })
  const pickup=stops.sort((a,b)=>routeLength(terrain,routes,a.at)-routeLength(terrain,routes,b.at))[0]
  if(!pickup)return false
  const {forge,type,at}=pickup
  if(worker.at!==at){move(worker,at,routes,'제련품 수거하러 이동');return true}
  const capacity=haulCapacity(world,effective(world,worker.team,{kind:'haul',ore:type}))
  const count=Math.min(forge.output![type]!,free(type),capacity)
  forge.output![type]!-=count
  worker.forgeProduct={type,count}
  outgoing.set(type,(outgoing.get(type)??0)+count)
  worker.status='제련품 상차 완료'
  return true
}

type Front={order:DigOrder;tunnel:Tunnel;lead:Worker;ready:boolean;helpers:number}
type ToolWork=
  | {kind:'mine';cell:number;target:number;order:number;aim:Point}
  | {kind:'dig';order:number;aim:Point}
  | {kind:'build';aim?:Point}
  | {kind:'smelt';aim:Point;recipe:'metal'|'hammer'}
const activeToolWork=new WeakMap<Worker,ToolWork&{team:number|null}>()
function markToolWork(worker:Worker,work:ToolWork){
  activeToolWork.set(worker,{...work,team:worker.team})
}
// Render only the work that progressed in simulation. Saved status captions
// and paused, blocked or unreachable commands are not animation signals.
export function workerToolWork(worker:Worker){
  const work=activeToolWork.get(worker)
  return work?.team===worker.team&&worker.next===null?work:undefined
}
export function miningSite(worker:Worker){
  const work=workerToolWork(worker)
  return work?.kind==='mine'?work.cell:undefined
}
export function miningTarget(worker:Worker){
  const work=workerToolWork(worker)
  return work?.kind==='mine'?work.target:undefined
}
function clearToolOrders(world:World,ids:Set<number>){
  for(const worker of world.workers){
    const work=activeToolWork.get(worker)
    if(work&&'order' in work&&ids.has(work.order))activeToolWork.delete(worker)
  }
}
type RouteCache={revision:number;entries:number;maps:Map<number,ReturnType<Terrain['routes']>>}
const routeCaches=new WeakMap<Terrain,RouteCache>()
const maxRouteMaps=160,maxRouteEntries=300_000
function routesFor(terrain:Terrain,id:number){
  let cache=routeCaches.get(terrain)
  if(!cache||cache.revision!==terrain.revision){
    cache={revision:terrain.revision,entries:0,maps:new Map()}
    routeCaches.set(terrain,cache)
  }
  const existing=cache.maps.get(id)
  if(existing){
    cache.maps.delete(id)
    cache.maps.set(id,existing)
    return existing
  }
  const routes=terrain.routes(id)
  if(routes.size>maxRouteEntries)return routes
  // Busy maps benefit from keeping more starting points without keeping
  // unbounded BFS trees on large, connected maps.
  while(cache.maps.size>=maxRouteMaps||cache.entries+routes.size>maxRouteEntries){
    const oldest=cache.maps.keys().next().value!
    cache.entries-=cache.maps.get(oldest)!.size
    cache.maps.delete(oldest)
  }
  cache.maps.set(id,routes)
  cache.entries+=routes.size
  return routes
}
export const walkRate=(direction:WorkContext['direction'])=>direction==='vertical'?74:direction==='slope'?97:130
function walkContext(a:Point,b:Point,w:Worker):WorkContext{
  const ladder=Math.abs(b.y-a.y)>Math.abs(b.x-a.x)*1.5
  const slope=a.x!==b.x&&a.y!==b.y
  return {kind:'move',direction:ladder?'vertical':slope?'slope':'horizontal',depth:Math.floor(b.y/cellSize),loaded:!!(w.load||w.forgeCargo||w.forgeProduct)}
}
export function walkingSpeed(world:World,w:Worker){
  if(world.over||w.next===null)return undefined
  const terrain=terrainFor(world)
  const context=walkContext(terrain.point(w.at),terrain.point(w.next),w)
  return walkRate(context.direction)*efficiency(world,w.team,context)
}
function advanceWorker(world:World,terrain:Terrain,w:Worker,dt:number){
  if(w.next===null)return false
  const a=terrain.point(w.at),b=terrain.point(w.next),context=walkContext(a,b,w)
  w.step+=dt*walkRate(context.direction)*effective(world,w.team,context)/distance(a,b)
  if(w.step<1)return true
  w.at=w.next;w.next=null;w.step=0
  return false
}
const standCaches=new WeakMap<Terrain,{revision:number;stands:Map<number,number[]>;faces:Map<number,number[]>}>()
function miningStands(world:World,terrain:Terrain,nav:number){
  let cache=standCaches.get(terrain)
  if(!cache||cache.revision!==terrain.revision){
    cache={revision:terrain.revision,stands:new Map(),faces:new Map()}
    standCaches.set(terrain,cache)
  }
  const saved=cache.stands.get(nav)
  if(saved)return saved
  const ore=oreGround(world,terrain),at=terrain.point(nav)
  const stands=terrain.footprint(at,at,gridStep*3.05).filter(candidate=>{
    if(!terrain.open[candidate])return false
    const p=terrain.point(candidate),length=distance(at,p)
    for(let step=4;step<length-2;step+=4){
      const mid=terrain.id({x:p.x+(at.x-p.x)*step/length,y:p.y+(at.y-p.y)*step/length})
      if(mid!==nav&&solidOre(world,ore,mid))return false
    }
    return true
  })
  cache.stands.set(nav,stands)
  return stands
}

function workingFaces(world:World,terrain:Terrain,vein:number){
  const ore=oreGround(world,terrain)
  if(standCaches.get(terrain)?.revision!==terrain.revision){
    standCaches.set(terrain,{revision:terrain.revision,stands:new Map(),faces:new Map()})
  }
  const cache=standCaches.get(terrain)!
  let faces=cache.faces.get(vein)
  if(!faces){
    faces=ore.veins[vein].filter(nav=>solidOre(world,ore,nav)&&miningStands(world,terrain,nav).length>0)
    cache.faces.set(vein,faces)
  }
  return faces
}
export function miningAccess(world:World,veinId:number,target='all',excludedTeams:readonly number[]=[]){
  const vein=world.veins[veinId]
  if(!vein?.discovered||vein.remaining<=0)return 'no-face'
  const eligible=new Set(teamsForOrder(world,'mine',vein.ore).filter(t=>!excludedTeams.includes(t.id)).map(t=>t.id))
  const workers=world.workers.filter(w=>w.team!==null&&eligible.has(w.team)
    &&(target==='all'||target==='t'+w.team||target==='w'+w.id))
  if(!workers.length)return 'no-worker'
  const terrain=terrainFor(world),faces=workingFaces(world,terrain,veinId)
  if(!faces.length)return 'no-face'
  let reachable=false
  const components:ReturnType<typeof routesFor>[]=[]
  for(const worker of workers){
    if(components.some(routes=>routes.has(worker.at)))continue
    const routes=routesFor(terrain,worker.at)
    components.push(routes)
    for(const nav of faces){
      if(!miningStands(world,terrain,nav).some(stand=>routes.has(stand)))continue
      if(world.cells[soilAt(terrain.point(nav))].pile[vein.ore]<orePileCapacity)return 'ready'
      reachable=true
    }
  }
  return reachable?'full':'no-route'
}
export function assignMineOrder(world:World,veinId:number,target:string){
  const access=miningAccess(world,veinId,target)
  const queued=(access==='ready'||access==='full')&&addMineOrder(world,veinId,target)
  if(queued)completeMiningTutorial(world)
  return queued
}

type MiningAction={worker:Worker;nav:number;vein:number}
function mine(world:World,terrain:Terrain,w:Worker,order:MineOrder|BoreOrder,targets:number[],routes:Map<number,number>,assigned:Set<number>,claims:Map<number,Worker>,actions:MiningAction[]){
  const ore=oreGround(world,terrain),position=terrain.point(w.at)
  const boring=order.kind==='bore'
  let choice:{nav:number;stand:number;score:number}|undefined
  let full=false
  const previous=w.mining?.order===order.id?w.mining.nav:undefined
  const candidates=previous!==undefined&&targets.includes(previous)?[previous,...targets]:targets
  for(const nav of candidates){
    const owner=claims.get(nav)
    if(assigned.has(nav)||!solidOre(world,ore,nav)||(!boring&&owner&&owner!==w))continue
    const at=terrain.point(nav),id=soilAt(at)
    const vein=world.veins[ore.tiles.get(nav)!.vein]
    const reachable=miningStands(world,terrain,nav).filter(at=>routes.has(at))
    if(!reachable.length)continue
    if(world.cells[id].pile[vein.ore]>=orePileCapacity){full=true;continue}
    const stand=reachable.reduce((best,at)=>distance(position,terrain.point(at))<distance(position,terrain.point(best))?at:best)
    const held=w.mining?.order===order.id&&w.mining.nav===nav
    const score=held?-1:distance(position,terrain.point(stand))
    if(!choice||score<choice.score)choice={nav,stand,score}
    if(held||score===0)break
  }
  if(!choice)return full?'full':'none'
  const {nav,stand}=choice
  assigned.add(nav)
  if(w.mining?.order!==order.id||w.mining.nav!==nav){
    if(w.mining&&claims.get(w.mining.nav)===w)claims.delete(w.mining.nav)
    w.mining={order:order.id,nav,work:0}
  }
  claims.set(nav,w)
  const tile=ore.tiles.get(nav)!,vein=world.veins[tile.vein]
  const label=boring?'관통 채굴':'지속 채굴'
  if(w.at!==stand){move(w,stand,routes,label+' · 광맥으로 이동');return 'working'}
  w.status=label+' 중'
  actions.push({worker:w,nav,vein:vein.id})
  return 'working'
}

export type MiningRate={worker:Worker;team:number|null;vein:number;order:number;context:WorkContext;physicalFactor:number;perSecond:number}
const miningRateSnapshot=new WeakMap<World,MiningRate[]>()
// Read the last productive simulation step, not assigned headcount or a guessed base rate.
export function activeMiningRates(world:World){
  if(world.over)return []
  const rates=miningRateSnapshot.get(world)
  if(!rates?.length)return []
  const liveOrders=new Set(world.orders.filter(order=>!order.paused).map(order=>order.id))
  return rates.filter(row=>row.worker.team===row.team&&row.worker.next===null&&liveOrders.has(row.order)
    &&workerToolWork(row.worker)?.kind==='mine')
}
export function miningToolRate(pick:Pickaxe|undefined,context:WorkContext){
  const depth=context.depth??7
  return toolMultiplier(pick,false,context.ore??-1,depth>9,depth>16)
}
function produceOre(world:World,terrain:Terrain,actions:MiningAction[],dt:number){
  const ore=oreGround(world,terrain)
  const readings:MiningRate[]=[]
  miningRateSnapshot.set(world,readings)
  const active=new Set(actions.map(a=>a.worker.id))
  for(const worker of world.workers)if(!active.has(worker.id))delete worker.crowd
  for(const {worker,vein} of actions){
    if(worker.crowd?.vein!==vein)worker.crowd={vein,serial:world.serial++}
  }
  const ranks=new Map<number,number>()
  actions.sort((a,b)=>a.worker.crowd!.serial-b.worker.crowd!.serial)
  for(const {worker,nav,vein:id} of actions){
    const rank=(ranks.get(id)??0)+1
    ranks.set(id,rank)
    const point=terrain.point(nav),cell=world.cells[soilAt(point)]
    const vein=world.veins[id],tile=ore.tiles.get(nav)!
    if(cell.pile[vein.ore]>=orePileCapacity)continue
    const order=worker.mining!.order
    const context=skillContext(terrain.point(worker.at),point,true,vein.ore)
    const physicalFactor=crowdFactor(rank)*(hasRelic(world,3)?1.25:1)
    const workPerSecond=effective(world,worker.team,context)*miningToolRate(activeWorkerTools.get(world)?.get(worker.id),context)*physicalFactor
    readings.push({worker,team:worker.team,vein:id,order,context,physicalFactor,perSecond:workPerSecond/oreProductionSeconds})
    worker.mining!.work+=dt*workPerSecond
    if(worker.mining!.work+1e-8<oreProductionSeconds){
      markToolWork(worker,{kind:'mine',cell:soilAt(point),target:nav,aim:point,order})
      continue
    }
    worker.mining!.work=0
    world.oreMined[nav]=(world.oreMined[nav]??0)+1
    vein.remaining--
    cell.site??=worker.at
    cell.pile[vein.ore]++
    if(!oreUnits(world,nav,tile)){
      delete worker.mining
      expose(world,terrain,terrain.openNodes([nav]),worker,false)
    }else if(cell.pile[vein.ore]<orePileCapacity){
      markToolWork(worker,{kind:'mine',cell:soilAt(point),target:nav,aim:point,order})
    }
  }
}

const eligibleFor=(order:Order,w:Worker)=>order.target==='all'?
  order.kind!=='mine'||w.team===null||!order.excludedTeams?.includes(w.team):
  order.target==='w'+w.id||order.target==='t'+w.team

type Building=Forge|Housing|UndergroundWarehouse
type BuildSite={building:Building;name:string;seconds:number;pace:number;stands:number[];assigned:number;working:Worker[]}
export type BuildRate={name:string;remaining:number;perSecond:number;workers:number;teams:Map<number|null,number>}
export type DigRate={order:number;team:number|null;speed:number;depth:number;depthRate:number;leadFactor:number;helpers:number;crewFactor:number}
const buildRates=new WeakMap<World,BuildRate[]>()
const digRates=new WeakMap<World,DigRate[]>()
export const activeBuildRates=(world:World)=>world.over?[]:buildRates.get(world)??[]
export function activeTunnelRate(world:World,id:number){
  if(world.over||!world.orders.some(o=>o.kind==='tunnel'&&o.id===id&&!o.paused&&!o.waiting))return
  return digRates.get(world)?.find(rate=>rate.order===id)
}
export const activeDigRates=(world:World)=>{
  const rates=world.over?[]:digRates.get(world)??[]
  if(!rates.length)return rates
  const active=new Set(world.orders.filter(o=>o.kind==='tunnel'&&!o.paused&&!o.waiting).map(o=>o.id))
  return rates.filter(rate=>active.has(rate.order))
}
const buildAssignments=new WeakMap<Worker,{building:Building;at:number}>()

function buildSites(world:World,terrain:Terrain){
  const sites=new Map<Building,BuildSite>()
  const add=(building:Building,name:string,type:{width:number;seconds:number},surfaceSite:boolean,pace=1)=>{
    if(building.progress>=type.seconds)return
    const center=cellCenter(building.anchor)
    const stands=surfaceSite?Array.from({length:type.width*2},(_,i)=>
      terrain.id({x:center.x-cellSize/2+(i+.5)*cellSize/2,y:center.y})):
      [terrain.id(center)]
    sites.set(building,{building,name,seconds:type.seconds,pace,stands:stands.filter(at=>terrain.open[at]),assigned:0,working:[]})
  }
  for(const {key,forge} of forgeEntries(world))add(forge,key==='general'?'제련소':forgeName(key),{width:forgeSize(forge).width,seconds:forgeConstructionTarget(forge)},true,forgeBuildPace(world))
  for(const housing of world.housing)add(housing,'숙소',housingTypes[housing.kind],!!housing.surface,housingWorkPace(world))
  for(const building of world.undergroundWarehouses??[]){
    if(undergroundWarehouseReady(building))continue
    const center=cellCenter(building.anchor)
    const stands=[-6,6].map(dx=>terrain.id({x:center.x+dx,y:center.y})).filter(at=>terrain.open[at])
    sites.set(building,{building,name:'지하 창고',seconds:undergroundWarehouseSeconds,pace:1,stands,assigned:0,working:[]})
  }
  return sites
}
export const housingWorkPace=(world:World)=>world.specializedRoles?0.4:1
const canConstruct=(world:World,job:Job|undefined)=>job==='build'||!world.specializedRoles&&job==='mixed'

export function tick(world:World,dt:number){
  advanceClock(world,dt,elapsed=>simulateWork(world,elapsed))
}
function simulateWork(world:World,dt:number){
  if((world.autoSmelt||world.autoStone)&&Math.floor(world.time+1e-8)>Math.floor(world.time-dt+1e-8))reserveAutoSmelting(world)
  const crewRequired=requiresForgeCrew(world),forges=forgeEntries(world).map(e=>e.forge)
  if(!crewRequired)for(const forge of forges)advanceSmelting(world,dt,forge)
  const terrain=terrainFor(world),ore=oreGround(world,terrain)
  const forgeOperational=forges.some(forgeReady)
  const forgeSlots=new Map<number,{at:number;forge:Forge}>()
  const workingSmelters=new Map<Forge,{effort:number;workers:Worker[]}>()
  const supplyClaims=new Map<number,number>()
  const productClaims=new Map<number,number>()
  const localForges=forgeLocalModel(world)
  if(localForges)for(const {forgeProduct} of world.workers)if(forgeProduct)
    productClaims.set(forgeProduct.type,(productClaims.get(forgeProduct.type)??0)+forgeProduct.count)
  if(forges.length)for(const {forgeCargo} of world.workers)if(forgeCargo){
    supplyClaims.set(forgeCargo.order,(supplyClaims.get(forgeCargo.order)??0)+forgeCargo.count)
  }
  if(crewRequired)for(const [forge,stations] of allocateForgeWorkstations(world,terrain))
    for(const {worker,at} of stations)if(worker)forgeSlots.set(worker.id,{at,forge})
  workEffects.set(world,new Map())
  activeWorkerTools.set(world,autoWorkerTools(world))
  const actions:MiningAction[]=[]
  const piles=world.cells.filter(cell=>cell.site!==null&&cell.pile.some(Boolean))
  const drops=[depot,...(world.undergroundWarehouses??[]).filter(undergroundWarehouseReady).map(site=>site.anchor)]
    .map(anchor=>({anchor,at:terrain.id(cellCenter(anchor))}))
  const tributeTargets=piles.length?tributeHaulTargets(world):[]
  const incoming=resources.map(()=>0)
  for(const {load} of world.workers)if(load)incoming[load.type]+=load.count
  const pickupLedger=collectPickupClaims(world,terrain,drops,incoming)
  const construction=buildSites(world,terrain)
  const reservedStands=new Set<number>()
  // Hold a worker's spot during the walk. Releasing it every tick would make
  // workers trade destinations while approaching simultaneous projects.
  for(const w of world.workers){
    const assignment=buildAssignments.get(w)
    if(!assignment)continue
    const site=construction.get(assignment.building)
    if(!site||w.load||w.forgeCargo||!canConstruct(world,teamJob(world,world.teams.find(t=>t.id===w.team)))
      ||!site.stands.includes(assignment.at)||reservedStands.has(assignment.at)){
      buildAssignments.delete(w)
      continue
    }
    reservedStands.add(assignment.at)
    site.assigned++
  }
  const markedRooms=new Set<number>(),markedOre=new Set<number>()
  const fronts=new Map<number,Front>()
  const tunnels=new Map(world.tunnels.map(t=>[t.id,t]))
  const digOrders=world.orders.filter(isDigOrder)
  const digs=new Map(digOrders.map(o=>[o.id,o]))
  const activeBores=world.orders.filter((o):o is BoreOrder=>o.kind==='bore'&&!o.paused&&digs.has(o.digId)&&!digs.get(o.digId)!.paused)
  const permitted=new Set(activeBores.map(o=>o.digId))
  const manual=world.rulesVersion===2
  const blockers=new Map<number,number[]>()
  for(const order of digOrders){
    if(order.paused)continue
    const tunnel=tunnels.get(order.id)
    const rooms=manual?(order.blockedRoom===undefined?[]:[order.blockedRoom]):order.cells
    const blocked=tunnel?(manual&&!order.waiting?[]:tunnelBlockers(world,tunnel)):rooms.flatMap(id=>
      !world.cells[id].room&&roomStand(terrain,id).length?oreAtCell(world,terrain,id):[])
    blockers.set(order.id,blocked)
    if(!manual||order.waiting)scout(world,terrain,blocked,order)
    if(!blocked.length&&permitted.has(order.id)){
      order.waiting=false
      delete order.blockedRoom
      delete order.blockedBy
    }
    if(manual&&permitted.has(order.id)&&!world.orders.some(o=>o.kind==='bore'&&o.digId===order.id&&!o.paused))permitted.delete(order.id)
  }
  const boreTiles=new Set(activeBores.filter(o=>permitted.has(o.digId)).flatMap(order=>blockers.get(order.digId)??[]))
  const activeOrders=world.orders.filter(o=>!o.paused&&(o.kind!=='bore'||permitted.has(o.digId)))
  const claims=new Map<number,Worker>()
  for(const worker of world.workers){
    const job=worker.mining
    if(job&&worker.status.includes('채굴')&&roleOf(world,worker)==='mine'
      &&activeOrders.some(o=>o.id===job.order&&eligibleFor(o,worker)))claims.set(job.nav,worker)
  }
  const altarClaims=new Map<number,number>()
  const altar=world.specializedRoles?terrain.id(cellCenter(altarPlot(world))):-1
  for(const w of world.workers){
    const trip=altarTrips.get(w)
    if(!trip)continue
    if(trip.stage!==world.tribute||w.load||w.forgeCargo||teamJob(world,world.teams.find(t=>t.id===w.team))!=='haul'){
      altarTrips.delete(w)
      continue
    }
    const key=tributeCargoKey(trip.cargo)
    altarClaims.set(key,(altarClaims.get(key)??0)+trip.cargo.count)
  }
  for(const w of world.workers){
    activeToolWork.delete(w)
    if(advanceWorker(world,terrain,w,dt))continue
    const team=world.teams.find(t=>t.id===w.team)
    const job=teamJob(world,team)
    if(!job&&!w.load&&!w.forgeCargo&&!w.forgeProduct){w.status='미배치';continue}
    if(w.forgeProduct||(localForges&&job==='forgeSupply'&&!w.load&&!w.forgeCargo)){
      if(returnForgeProducts(world,terrain,w,routesFor(terrain,w.at),productClaims))continue
    }
    if(w.forgeCargo||job==='forgeSupply'&&!w.load){deliverForgeSupplies(world,terrain,w,routesFor(terrain,w.at),supplyClaims);continue}
    if(job==='haul'||w.load){
      const routes=routesFor(terrain,w.at)
      if(!w.load&&job==='haul'&&carryTribute(world,terrain,w,routes,altarClaims,altar)){releasePickup(w,pickupLedger);continue}
      haul(world,terrain,w,routes,piles,pickupLedger,tributeTargets,drops)
      continue
    }
    if(job==='smelt'){
      const station=forgeSlots.get(w.id),forge=station?.forge,at=station?.at
      const assigned=teamFoundry(team),building=assigned===undefined?undefined:forgeAt(world,assigned)
      if(assigned!==undefined&&(!building||!forgeReady(building)))w.status=forgeName(assigned)+' 건설 대기'
      else if(!forgeOperational)w.status='제련소 건설 대기'
      else if(at===undefined||!forge)w.status='제련소 작업 자리 대기'
      else if(w.at!==at){
        const routes=routesFor(terrain,w.at)
        if(routes.has(at))move(w,at,routes,'제련소로 이동')
        else w.status='제련소 경로 대기'
      }
      else if(!forge.queue.length)w.status='제련 예약 대기'
      else if(!forgeOrderReady(forge.queue[0]))w.status='제련 자재 도착 대기'
      else if(forgeOutputFull(world,forge.queue[0],forge))w.status=localForges?'제련소 완제품 칸 가득 참 · 수거 대기':forge.queue[0].type===stoneRecipeType?'창고 부족 · 석재 입고 대기':'주괴 보관 칸 가득 참 · 입고 대기'
      else {
        w.status='제련 중'
        const work=workingSmelters.get(forge)??{effort:0,workers:[]}
        work.effort+=effective(world,w.team,{kind:'smelt'})
        work.workers.push(w)
        workingSmelters.set(forge,work)
      }
      continue
    }
    const canDig=teamCanDig(world,team)
    const canMine=teamCanMine(world,team)||!world.specializedRoles&&job==='dig'
    const specialty=job?oreJobs[job]:undefined
    let constructionRoutes:Map<number,number>|undefined
    if(construction.size&&canConstruct(world,job)){
      let assignment=buildAssignments.get(w)
      if(!assignment){
        const routes=constructionRoutes=routesFor(terrain,w.at)
        let best:BuildSite|undefined,at:number|undefined
        for(const site of construction.values()){
          if(best&&site.assigned>=best.assigned)continue
          const free=site.stands.find(stand=>!reservedStands.has(stand)&&routes.has(stand))
          if(free!==undefined){best=site;at=free}
        }
        if(best&&at!==undefined){
          assignment={building:best.building,at}
          buildAssignments.set(w,assignment)
          reservedStands.add(at)
          best.assigned++
        }
      }
      if(assignment){
        const site=construction.get(assignment.building)!
        const {at}=assignment
        if(w.at!==at)move(w,at,constructionRoutes??routesFor(terrain,w.at),site.name+' 건설지로 이동')
        else {
          w.status=site.name+' 건설 중'
          site.working.push(w)
        }
        continue
      }
    }
    const direct='w'+w.id
    const orders=activeOrders.filter(o=>eligibleFor(o,w))
      .sort((a,b)=>Number(b.target===direct)-Number(a.target===direct))
    if(!orders.length){w.status='작업 명령 대기';continue}
    const routes=constructionRoutes??routesFor(terrain,w.at)
    let full=false,working=false
    for(const order of orders){
      if(!canMine||order.kind!=='bore')continue
      const result=mine(world,terrain,w,order,(blockers.get(order.digId)??[]).filter(nav=>specialty===undefined||world.veins[ore.tiles.get(nav)!.vein].ore===specialty),routes,markedOre,claims,actions)
      if(result==='working'){working=true;break}
      full ||= result==='full'
    }
    if(working)continue
    const position=terrain.point(w.at)
    const digging=(canDig?orders.filter(isDigOrder):[]).filter(o=>!o.waiting||!manual&&permitted.has(o.id))
    const lead=digging.find(order=>{
      const tunnel=tunnels.get(order.id)
      return tunnel&&tunnel.opened<tunnel.path.at(-1)!.distance&&!fronts.has(order.id)&&(manual||!blockers.get(order.id)?.length)
        &&terrain.nearest(pointOn(tunnel.path,tunnel.opened),16,id=>routes.has(id))!==undefined
    })
    if(lead){
      if(w.mining&&claims.get(w.mining.nav)===w)claims.delete(w.mining.nav)
      const tunnel=tunnels.get(lead.id)!
      const tip=pointOn(tunnel.path,tunnel.opened)
      const place=pointOn(tunnel.path,Math.max(0,tunnel.opened-8))
      const stand=terrain.nearest(place,15,id=>routes.has(id))??terrain.nearest(tip,16,id=>routes.has(id))!
      const ready=distance(position,tip)<=16
      fronts.set(lead.id,{order:lead,tunnel,lead:w,ready,helpers:0})
      if(ready)w.status='굴착 중 · 선두'
      else move(w,stand,routes,'굴착면으로 이동')
      continue
    }
    const nextRoom=digging.filter(o=>o.kind==='room').flatMap(order=>order.cells.map(room=>({order,room})))
      .find(({room})=>!markedRooms.has(room)&&!world.cells[room].room&&(manual||!oreAtCell(world,terrain,room).length)
        &&roomStand(terrain,room).some(at=>routes.has(at)))
    if(nextRoom){
      const {order,room}=nextRoom
      if(order.waiting&&!permitted.has(order.id))continue
      if(w.mining&&claims.get(w.mining.nav)===w)claims.delete(w.mining.nav)
      markedRooms.add(room)
      const stand=roomStand(terrain,room).filter(at=>routes.has(at)).sort((a,b)=>distance(position,terrain.point(a))-distance(position,terrain.point(b)))[0]
      if(w.at!==stand){move(w,stand,routes,'방 굴착면으로 이동');continue}
      const obstruction=manual?oreAtCell(world,terrain,room):[]
      if(obstruction.length){
        order.blockedRoom=room
        scout(world,terrain,obstruction,order)
        w.status='광맥으로 굴착 중단'
        continue
      }
      const cell=world.cells[room]
      w.status='굴착 중 · 방'
      cell.roomProgress+=dt*digRate(yAt(room),world.digProfile)*skill(world,w,position,cellCenter(room),false,-1)
      if(cell.roomProgress>=cellSize){
        cell.roomProgress=0
        cell.room=true
        expose(world,terrain,terrain.room(xAt(room)*cellSize,yAt(room)*cellSize,cellSize,nav=>!ore.tiles.has(nav)),w,true)
      }else markToolWork(w,{kind:'dig',order:order.id,aim:cellCenter(room)})
      continue
    }
    const assignedMiners=[...claims.values()]
    const load=(id:number)=>assignedMiners.filter(worker=>worker!==w&&worker.mining?.order===id).length
    const pending=w.mining
    const operations=orders.filter((o):o is MineOrder=>canMine&&job!=='dig'&&o.kind==='mine'&&(specialty===undefined||world.veins[o.vein].ore===specialty)).sort((a,b)=>{
      const held=a.id===pending?.order?-1:b.id===pending?.order?1:0
      if(held&&pending?.work)return held
      return load(a.id)-load(b.id)||held
    })
    for(const order of operations){
      const faces=workingFaces(world,terrain,order.vein)
      const targets=boreTiles.size?faces.filter(nav=>!boreTiles.has(nav)):faces
      const result=mine(world,terrain,w,order,targets,routes,markedOre,claims,actions)
      if(result==='working'){working=true;break}
      full ||= result==='full'
    }
    if(working)continue
    const support=digging.map(order=>fronts.get(order.id)).find(front=>front
      &&terrain.nearest(pointOn(front.tunnel.path,Math.max(0,front.tunnel.opened-24)),15,id=>routes.has(id))!==undefined)
    if(support){
      const {tunnel}=support
      const back=pointOn(tunnel.path,Math.max(0,tunnel.opened-24))
      const stand=terrain.nearest(back,15,id=>routes.has(id))!
      if(distance(position,back)<=10){support.helpers++;w.status='굴착 지원'}
      else move(w,stand,routes,'굴착 지원 위치로 이동')
      continue
    }
    const stopped=orders.some(o=>isDigOrder(o)&&o.waiting)
    w.status=full?'광석 적치 공간 가득 참 · 운반 대기':stopped?'광맥으로 굴착 중단 · 관통 채굴 대기':'작업면 · 경로 대기'
  }
  const buildingRates:BuildRate[]=[]
  buildRates.set(world,buildingRates)
  for(const site of construction.values()){
    const effort=site.working.reduce((sum,w)=>sum+effective(world,w.team,{kind:'build'}),0)
    const progress=site.building.progress+dt*effort*site.pace
    site.building.progress=progress+1e-8>=site.seconds?site.seconds:progress
    if('queue' in site.building&&site.building.progress>=site.seconds)delete site.building.upgrading
    if(effort>0&&site.building.progress<site.seconds){
      const teams=new Map<number|null,number>()
      for(const worker of site.working)teams.set(worker.team,(teams.get(worker.team)??0)+1)
      buildingRates.push({name:site.name,remaining:site.seconds-site.building.progress,perSecond:effort*site.pace,workers:site.working.length,teams})
    }
    for(const w of site.working){
      if(site.building.progress<site.seconds)markToolWork(w,{kind:'build'})
      else {w.status='작업 명령 대기';buildAssignments.delete(w)}
    }
  }
  for(const [forge,{workers,effort}] of workingSmelters){
    advanceSmelting(world,dt*effort,forge)
    const order=forge.queue[0]
    if(order&&forgeOrderReady(order)&&!forgeOutputFull(world,order,forge)){
      for(const worker of workers){
        const position=terrain.point(worker.at)
        const recipe=order.pickaxe||order.type===stoneRecipeType?'hammer':'metal'
        markToolWork(worker,{kind:'smelt',recipe,aim:{x:position.x+14,y:position.y-3}})
      }
    }
  }
  produceOre(world,terrain,actions,dt)
  const cutting:DigRate[]=[]
  digRates.set(world,cutting)
  for(const {order,tunnel,lead,ready,helpers} of fronts.values()){
    if(!ready)continue
    const tip=pointOn(tunnel.path,tunnel.opened)
    const depth=yAt(soilAt(tip))
    const ahead=pointOn(tunnel.path,tunnel.opened+4)
    const depthRate=digRate(depth,world.digProfile)
    const leadFactor=skill(world,lead,tip,ahead,false,-1),crewFactor=supportFactor(helpers)
    const speed=depthRate*leadFactor*crewFactor
    const amount=dt*speed
    const blocked=tunnelBlockers(world,tunnel,amount)
    if(blocked.length){
      scout(world,terrain,blocked,order)
      lead.status='광맥으로 굴착 중단'
      continue
    }
    const end=Math.min(tunnel.path.at(-1)!.distance,tunnel.opened+amount)
    const points=portion(tunnel.path,tunnel.opened,end)
    for(let i=1;i<points.length;i++)expose(world,terrain,terrain.passage(points[i-1],points[i],nav=>!ore.tiles.has(nav)),lead,true)
    tunnel.opened=end
    if(end<tunnel.path.at(-1)!.distance){
      cutting.push({order:order.id,team:lead.team,speed,depth,depthRate,leadFactor,helpers,crewFactor})
      markToolWork(lead,{kind:'dig',order:order.id,aim:ahead})
    }
  }
  const unfinished=new Set(digOrders.filter(o=>{
    const tunnel=tunnels.get(o.id)
    return tunnel?tunnel.opened<tunnel.path.at(-1)!.distance:o.cells.some(id=>!world.cells[id].room)
  }).map(o=>o.id))
  world.orders=world.orders.filter(o=>{
    if(o.kind==='mine')return world.veins[o.vein].remaining>0
    if(o.kind==='bore')return unfinished.has(o.digId)
    return unfinished.has(o.id)
  })
}
