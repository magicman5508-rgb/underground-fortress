import {bonus,recruit,type Profile} from './recruit.ts'
import {generateVeins,type Vein} from './geology.ts'
import {balanceOreReserves,oreAhead,oreGround,oreUnits,solidOre} from './ore-ground.ts'
import {Terrain,gridStep} from './terrain.ts'
import {distance,pointOn,portion,supportFactor,trace,type Point,type Tunnel} from './tunnel.ts'
import {advanceClock,discoverRelic,hasRelic,nextTribute,pickaxeBonus,type Pickaxe} from './expedition.ts'

export const columns=86, rows=33, cellSize=36, surface=5
export const idAt=(x:number,y:number)=>y*columns+x
export const xAt=(id:number)=>id%columns
export const yAt=(id:number)=>Math.floor(id/columns)
export const depot=idAt(12,surface)
export const origin=idAt(19,surface)
export const resources=['금광석','철광석','구리광석','석탄','석재','꿈의 광물','흙']
export const oreColors=[0xffc967,0xaab9cc,0xe58a60,0x8f8dba,0xbf9d82,0x94f4dd,0xc39166]
export const storageCaps=[16,35,30,32,10,7,110]
export const stockLimit=storageCaps.reduce((sum,cap)=>sum+cap,0)
export const soilResource=6
export const soilUnitsPerLoad=3
export const prices=[8,4,5,3,1,0,1]
type Role='mine'|'haul'
export type Cell={room:boolean;vein:number|null;site:number|null;pile:number[];roomProgress:number}
export type Part={id:number;name:string;role:Role;leader:number|null}
export type Team={id:number;name:string;part:number;leader:number|null}
export type Worker={id:number;name:string;team:number|null;profile:Profile;at:number;next:number|null;step:number;load:{type:number;count:number}|null;status:string;pickaxe:number|null;legacy:boolean;mining?:{order:number;nav:number;work:number}}
type Work={id:number;target:string;paused?:boolean}
export type DigOrder=Work&{kind:'room'|'tunnel';cells:number[];waiting?:boolean}
export type MineOrder=Work&{kind:'mine';vein:number}
export type BoreOrder=Work&{kind:'bore';digId:number}
export type Order=DigOrder|MineOrder|BoreOrder
export const isDigOrder=(order:Order):order is DigOrder=>order.kind==='tunnel'||order.kind==='room'
export const oreProductionSeconds=25
export const orePileCapacity=8
export type World={
  version:6;oreMined:Record<number,number>;oreExcluded:number[];oreBaseline?:number[];soilRemainder:number;cells:Cell[];veins:Vein[];workers:Worker[];parts:Part[];teams:Team[];orders:Order[];tunnels:Tunnel[]
  stock:number[];ingots:number[];coins:number;serial:number;time:number;tribute:number;over:boolean
  altar:boolean;revived:boolean;pickaxes:Pickaxe[];relics:number[];activeRelics:number[]
}
const initialNames=['윤서','태오','하린','민재','서진','예린','지후','수아','도윤','유나']
const emptyPile=()=>resources.map(()=>0)
const presets=[
  [[0,5],[8,8],[9,5],[17,9],[58,4]],
  [[2,5],[10,7],[11,6],[12,6],[20,5]],
  [[4,8],[25,9],[27,7],[29,5],[31,6]],
  [[3,7],[13,5],[18,8],[28,6],[30,5]],
]
export function createWorld(random=Math.random):World {
  const {membership,veins}=generateVeins(random)
  const cells=Array.from({length:columns*rows},(_,id)=>({
    room:false,site:null,
    vein:membership.get(id)??null,pile:emptyPile(),roomProgress:0,
  }))
  const world:World={
    version:6,oreMined:{},oreExcluded:[],soilRemainder:0,cells,veins,workers:[],tunnels:[],
    parts:[{id:1,name:'광산파트',role:'mine',leader:null},{id:2,name:'운반파트',role:'haul',leader:null}],
    teams:[{id:3,name:'굴착팀',part:1,leader:5},{id:4,name:'제1운반팀',part:2,leader:7}],
    orders:[],stock:[0,0,0,5,0,0,0],ingots:[0,0,0],coins:130,serial:5,time:0,tribute:0,over:false,
    altar:false,revived:false,pickaxes:[],relics:[],activeRelics:[],
  }
  balanceOreReserves(world,terrainFor(world))
  for (const [index,team] of [3,3,4,null].entries()){
    addWorker(world,team,{rarity:0,perks:presets[index].map(([id,value])=>({id,value})),traits:[],slot:null,attempts:0,pending:null})
  }
  return world
}
export function addWorker(world:World,team:number|null,profile=recruit(),name?:string) {
  const id=world.serial++
  const given=initialNames[(id-5+initialNames.length)%initialNames.length]
  const worker:Worker={id,name:name??(id>14?given+' '+id:given),team,profile,at:terrainFor(world).id(cellCenter(depot)),next:null,step:0,load:null,status:'대기',pickaxe:null,legacy:false}
  world.workers.push(worker)
  return worker
}
export function veinAt(world:World,id:number){
  const vein=world.cells[id].vein
  return vein===null?undefined:world.veins[vein]
}
export function hire(world:World) {
  if(world.over||world.coins<35||world.stock[4]<2) return false
  world.coins-=35
  world.stock[4]-=2
  addWorker(world,null)
  return true
}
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
export const soilAt=(point:Point)=>idAt(Math.floor(point.x/cellSize),Math.floor(point.y/cellSize))
const terrains=new WeakMap<World,Terrain>()
export function buildTerrain(world:World,physical=true){
  const terrain=new Terrain(columns*cellSize,rows*cellSize,cellCenter(origin).y)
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
export function tunnelAllowed(world:World,points:Point[]){
  if(world.over||!points.length)return false
  if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>=columns*cellSize||p.y<cellCenter(origin).y||p.y>=rows*cellSize))return false
  return terrainFor(world).nearest(points[0],8)!==undefined
}
export function addTunnel(world:World,points:Point[],target:string){
  if(!tunnelAllowed(world,points))return false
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
  if(!roomAllowed(world,cells))return false
  const work=[...new Set(cells)].filter(id=>!world.cells[id].room)
  if(!work.length)return false
  world.orders.push({id:world.serial++,cells:work,target,kind:'room'})
  return true
}
export function roleOf(world:World,w:Worker) {
  const team=world.teams.find(t=>t.id===w.team)
  return world.parts.find(p=>p.id===team?.part)?.role
}
export function digRate(depth:number){
  return cellSize/(5*(depth<10?4.8:depth<17?7:9.5))
}
export function oreAtCell(world:World,terrain:Terrain,id:number){
  const ore=oreGround(world,terrain)
  return (ore.cells.get(id)??[]).filter(nav=>solidOre(world,ore,nav))
}
export function addMineOrder(world:World,veinId:number,target='all'){
  const vein=world.veins[veinId]
  if(world.over||!vein?.discovered||vein.remaining<=0||world.orders.some(o=>o.kind==='mine'&&o.vein===veinId))return false
  world.orders.push({kind:'mine',id:world.serial++,vein:veinId,target})
  return true
}

export function addBoreOrder(world:World,digId:number){
  const dig=world.orders.find(o=>o.id===digId)
  if(world.over||!dig||!isDigOrder(dig)||!dig.waiting||world.orders.some(o=>o.kind==='bore'&&o.digId===digId))return false
  world.orders.push({kind:'bore',id:world.serial++,digId,target:dig.target})
  return true
}

export function setOrderPaused(world:World,id:number,paused:boolean){
  const order=world.orders.find(o=>o.id===id)
  if(world.over||!order)return false
  order.paused=paused
  if(paused){
    const affected=new Set(world.orders.filter(o=>o.id===id||o.kind==='bore'&&o.digId===id).map(o=>o.id))
    for(const worker of world.workers)if(worker.mining&&affected.has(worker.mining.order))activeMining.delete(worker)
  }
  return true
}

export function cancelOrder(world:World,id:number){
  if(world.over||!world.orders.some(o=>o.id===id))return false
  const removed=new Set(world.orders.filter(o=>o.id===id||(o.kind==='bore'&&o.digId===id)).map(o=>o.id))
  world.orders=world.orders.filter(o=>!removed.has(o.id))
  for(const worker of world.workers){
    if(!worker.mining||!removed.has(worker.mining.order))continue
    activeMining.delete(worker)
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
    if(cell.site!==null)continue
    cell.site=nav
    if(earth)cell.pile[4]+=Math.round(1.25*bonus(worker.profile,15))
    const depth=yAt(id)
    if(depth>=17)discoverRelic(world,2)
    if(depth>=23)discoverRelic(world,3)
  }
}
function scout(world:World,terrain:Terrain,navs:number[],order:DigOrder){
  if(navs.length)order.waiting=true
  const ore=oreGround(world,terrain)
  for(const nav of navs){
    const tile=ore.tiles.get(nav)
    if(!tile)continue
    const vein=world.veins[tile.vein]
    if(vein.discovered)continue
    vein.discovered=true
    const scoutTeam=order.target.startsWith('w')?world.workers.find(w=>'w'+w.id===order.target)?.team:null
    addMineOrder(world,vein.id,scoutTeam==null?order.target:'t'+scoutTeam)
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
function skill(world:World,w:Worker,at:Point,work:Point,mining:boolean,ore:number){
  const depth=Math.floor(work.y/cellSize)
  const captain=world.workers.find(member=>member.id===world.teams.find(t=>t.id===w.team)?.leader)
  const leadership=captain&&distance(terrainFor(world).point(captain.at),at)<=2*cellSize
    ?1.12*bonus(captain.profile,56,mining?59:58):1
  const dx=Math.abs(at.x-work.x),dy=Math.abs(at.y-work.y)
  const direction=dy>dx*1.5?12:dx>dy*1.5?10:11
  const aptitude=mining
    ?bonus(w.profile,ore<4?16+ore:-1,20,21,depth>14?22:23)
    :bonus(w.profile,depth<10?8:9,direction,13,ore>=0?14:-1)
  return aptitude*leadership*pickaxeBonus(world,w,!mining,ore,depth>9,depth>16)
    *(hasRelic(world,mining?3:1)?mining?1.25:1.2:1)
    *(w.profile.traits.includes('지하 개척자')?1.2:1)
    *(w.profile.traits.includes('능숙한 손놀림')?1.1:1)
}
function storageSpace(world:World,type:number){
  const space=stockLimit-world.stock.reduce((a,b)=>a+b,0)
  return Math.min(space,storageCaps[type]-world.stock[type])
}
function haul(world:World,terrain:Terrain,w:Worker,routes:Map<number,number>){
  const destination=terrain.id(cellCenter(depot))
  if(w.load){
    if(w.at!==destination){move(w,destination,routes,'창고로 운반');return}
    const {type,count}=w.load
    const amount=Math.min(Math.max(0,storageSpace(world,type)),count)
    world.stock[type]+=amount
    if(amount<count){
      world.cells[depot].site=destination
      world.cells[depot].pile[type]+=count-amount
    }
    w.load=null
    w.status=amount>0?'하차 완료':'창고 부족 · 입고 대기'
    return
  }
  let pickup:{cell:Cell;type:number;priority:number;distance:number}|undefined
  const position=terrain.point(w.at)
  const soilDue=world.stock[soilResource]<nextTribute(world).soil
  for(const cell of world.cells){
    if(cell.site===null||!routes.has(cell.site))continue
    cell.pile.forEach((count,type)=>{
      if(!count||storageSpace(world,type)<=0)return
      const priority=type===5?-2:type===soilResource?soilDue?-1:180:type===4?190:world.stock[type]
      const span=distance(position,terrain.point(cell.site!))
      if(!pickup||priority<pickup.priority||priority===pickup.priority&&span<pickup.distance){
        pickup={cell,type,priority,distance:span}
      }
    })
  }
  if(!pickup){w.status='수거할 적치물 없음';return}
  const {cell,type}=pickup
  if(cell.site!==w.at){move(w,cell.site!,routes,'적치장으로 이동');return}
  const amount=Math.min(storageSpace(world,type),cell.pile[type],Math.round(6*bonus(w.profile,type<5?24+type:-1,29,30)
    *(w.profile.traits.includes('운송의 달인')?1.3:1)*(hasRelic(world,0)?1.5:1)))
  cell.pile[type]-=amount
  w.load={type,count:amount}
  w.status='상차 완료'
}
type Front={order:DigOrder;tunnel:Tunnel;lead:Worker;ready:boolean;helpers:number}
const activeMining=new WeakMap<Worker,{cell:number;target:number}>()
export const miningSite=(worker:Worker)=>activeMining.get(worker)?.cell
export const miningTarget=(worker:Worker)=>activeMining.get(worker)?.target
type RouteCache={revision:number;maps:Map<number,ReturnType<Terrain['routes']>>}
const routeCaches=new WeakMap<Terrain,RouteCache>()
function routesFor(terrain:Terrain,id:number){
  let cache=routeCaches.get(terrain)
  if(!cache||cache.revision!==terrain.revision){
    cache={revision:terrain.revision,maps:new Map()}
    routeCaches.set(terrain,cache)
  }
  const existing=cache.maps.get(id)
  if(existing)return existing
  if(cache.maps.size>=16)cache.maps.delete(cache.maps.keys().next().value!)
  const routes=terrain.routes(id)
  cache.maps.set(id,routes)
  return routes
}
function advanceWorker(world:World,terrain:Terrain,w:Worker,dt:number){
  if(w.next===null)return false
  const a=terrain.point(w.at),b=terrain.point(w.next)
  const ladder=Math.abs(b.y-a.y)>Math.abs(b.x-a.x)*1.5
  const slope=a.x!==b.x&&a.y!==b.y
  const depth=Math.floor(b.y/cellSize)
  w.step+=dt*(ladder?74:slope?97:130)/distance(a,b)
    *bonus(w.profile,ladder?2:slope?1:0,w.load?4:3,depth===surface?5:depth<15?6:7,w.load?31:-1)
    *(w.profile.traits.includes('강인한 걸음')?1.12:1)
  if(w.step<1)return true
  w.at=w.next;w.next=null;w.step=0
  return false
}
const standCaches=new WeakMap<Terrain,{revision:number;stands:Map<number,number[]>}>()
function miningStands(world:World,terrain:Terrain,nav:number){
  let cache=standCaches.get(terrain)
  if(!cache||cache.revision!==terrain.revision){
    cache={revision:terrain.revision,stands:new Map()}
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

function mine(world:World,terrain:Terrain,w:Worker,order:MineOrder|BoreOrder,targets:number[],routes:Map<number,number>,assigned:Set<number>,claims:Map<number,Worker>,dt:number){
  const ore=oreGround(world,terrain),position=terrain.point(w.at)
  const boring=order.kind==='bore'
  let choice:{nav:number;stand:number;score:number}|undefined
  let full=false
  for(const nav of new Set(targets)){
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
    if(held)break
  }
  if(!choice)return full?'full':'none'
  const {nav,stand}=choice
  assigned.add(nav)
  if(w.mining?.order!==order.id||w.mining.nav!==nav){
    if(w.mining&&claims.get(w.mining.nav)===w)claims.delete(w.mining.nav)
    w.mining={order:order.id,nav,work:0}
  }
  claims.set(nav,w)
  const point=terrain.point(nav),id=soilAt(point),cell=world.cells[id]
  const tile=ore.tiles.get(nav)!,vein=world.veins[tile.vein]
  const label=boring?'관통 채굴':'지속 채굴'
  if(w.at!==stand){move(w,stand,routes,label+' · 광맥으로 이동');return 'working'}
  w.status=label+' 중'
  activeMining.set(w,{cell:id,target:nav})
  w.mining.work+=dt*skill(world,w,position,point,true,vein.ore)
  if(w.mining.work+1e-8<oreProductionSeconds)return 'working'
  w.mining.work=0
  world.oreMined[nav]=(world.oreMined[nav]??0)+1
  vein.remaining--
  cell.site??=stand
  cell.pile[vein.ore]++
  if(!oreUnits(world,nav,tile)){
    delete w.mining
    expose(world,terrain,terrain.openNodes([nav]),w,false)
  }
  return 'working'
}

const eligibleFor=(order:Order,w:Worker)=>order.target==='all'||order.target==='w'+w.id||order.target==='t'+w.team

export function tick(world:World,dt:number){
  if(!advanceClock(world,dt))return
  const terrain=terrainFor(world),ore=oreGround(world,terrain)
  const markedRooms=new Set<number>(),markedOre=new Set<number>()
  const fronts=new Map<number,Front>()
  const tunnels=new Map(world.tunnels.map(t=>[t.id,t]))
  const digOrders=world.orders.filter(isDigOrder)
  const digs=new Map(digOrders.map(o=>[o.id,o]))
  const activeBores=world.orders.filter((o):o is BoreOrder=>o.kind==='bore'&&!o.paused&&digs.has(o.digId)&&!digs.get(o.digId)!.paused)
  const permitted=new Set(activeBores.map(o=>o.digId))
  const blockers=new Map<number,number[]>()
  for(const order of digOrders){
    if(order.paused)continue
    const tunnel=tunnels.get(order.id)
    const blocked=tunnel?tunnelBlockers(world,tunnel):order.cells.flatMap(id=>
      !world.cells[id].room&&roomStand(terrain,id).length?oreAtCell(world,terrain,id):[])
    blockers.set(order.id,blocked)
    scout(world,terrain,blocked,order)
    if(!blocked.length&&permitted.has(order.id))order.waiting=false
  }
  const boreTiles=new Set(activeBores.flatMap(order=>blockers.get(order.digId)??[]))
  const activeOrders=world.orders.filter(o=>!o.paused&&(o.kind!=='bore'||permitted.has(o.digId)))
  const claims=new Map<number,Worker>()
  for(const worker of world.workers){
    const job=worker.mining
    if(job&&worker.status.includes('채굴')&&roleOf(world,worker)==='mine'
      &&activeOrders.some(o=>o.id===job.order&&eligibleFor(o,worker)))claims.set(job.nav,worker)
  }
  for(const w of world.workers){
    activeMining.delete(w)
    if(advanceWorker(world,terrain,w,dt))continue
    const role=roleOf(world,w)
    if(!role&&!w.load){w.status='미배치';continue}
    const routes=routesFor(terrain,w.at)
    if(role==='haul'||w.load){haul(world,terrain,w,routes);continue}
    const direct='w'+w.id
    const orders=activeOrders.filter(o=>eligibleFor(o,w))
      .sort((a,b)=>Number(b.target===direct)-Number(a.target===direct))
    if(!orders.length){w.status='작업 명령 대기';continue}
    let full=false,working=false
    for(const order of orders){
      if(order.kind!=='bore')continue
      const result=mine(world,terrain,w,order,blockers.get(order.digId)??[],routes,markedOre,claims,dt)
      if(result==='working'){working=true;break}
      full ||= result==='full'
    }
    if(working)continue
    const position=terrain.point(w.at)
    const digging=orders.filter(isDigOrder).filter(o=>!o.waiting||permitted.has(o.id))
    const lead=digging.find(order=>{
      const tunnel=tunnels.get(order.id)
      return tunnel&&tunnel.opened<tunnel.path.at(-1)!.distance&&!fronts.has(order.id)&&!blockers.get(order.id)?.length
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
    const rooms=digging.filter(o=>o.kind==='room').flatMap(o=>o.cells)
    const room=rooms.find(id=>!markedRooms.has(id)&&!world.cells[id].room&&!oreAtCell(world,terrain,id).length
      &&roomStand(terrain,id).some(at=>routes.has(at)))
    if(room!==undefined){
      if(w.mining&&claims.get(w.mining.nav)===w)claims.delete(w.mining.nav)
      markedRooms.add(room)
      const stand=roomStand(terrain,room).filter(at=>routes.has(at)).sort((a,b)=>distance(position,terrain.point(a))-distance(position,terrain.point(b)))[0]
      if(w.at!==stand){move(w,stand,routes,'방 굴착면으로 이동');continue}
      const cell=world.cells[room]
      w.status='굴착 중 · 방'
      cell.roomProgress+=dt*digRate(yAt(room))*skill(world,w,position,cellCenter(room),false,-1)
      if(cell.roomProgress>=cellSize){
        cell.roomProgress=0
        cell.room=true
        expose(world,terrain,terrain.room(xAt(room)*cellSize,yAt(room)*cellSize,cellSize,nav=>!ore.tiles.has(nav)),w,true)
      }
      continue
    }
    const assignedMiners=[...claims.values()]
    const load=(id:number)=>assignedMiners.filter(worker=>worker!==w&&worker.mining?.order===id).length
    const pending=w.mining
    const operations=orders.filter((o):o is MineOrder=>o.kind==='mine').sort((a,b)=>{
      const held=a.id===pending?.order?-1:b.id===pending?.order?1:0
      if(held&&pending?.work)return held
      return load(a.id)-load(b.id)||held
    })
    for(const order of operations){
      const targets=ore.veins[order.vein].filter(nav=>!boreTiles.has(nav))
      const result=mine(world,terrain,w,order,targets,routes,markedOre,claims,dt)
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
  for(const {order,tunnel,lead,ready,helpers} of fronts.values()){
    if(!ready)continue
    const tip=pointOn(tunnel.path,tunnel.opened)
    const depth=yAt(soilAt(tip))
    const ahead=pointOn(tunnel.path,tunnel.opened+4)
    const amount=dt*digRate(depth)*skill(world,lead,tip,ahead,false,-1)*supportFactor(helpers)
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
