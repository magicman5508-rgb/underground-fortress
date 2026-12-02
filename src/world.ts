import {bonus,recruit,type Profile} from './recruit.ts'
import {generateVeins,type Vein} from './geology.ts'
import {oreAhead,oreGround,oreUnits,solidOre} from './ore-ground.ts'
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
export type Worker={id:number;name:string;team:number|null;profile:Profile;at:number;next:number|null;step:number;load:{type:number;count:number}|null;status:string;pickaxe:number|null;legacy:boolean}
export type Order={id:number;cells:number[];target:string;kind:'room'|'tunnel'}
export type World={
  version:5;oreMined:Record<number,number>;oreExcluded:number[];oreBaseline?:number[];soilRemainder:number;cells:Cell[];veins:Vein[];workers:Worker[];parts:Part[];teams:Team[];orders:Order[];tunnels:Tunnel[]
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
    version:5,oreMined:{},oreExcluded:[],soilRemainder:0,cells,veins,workers:[],tunnels:[],
    parts:[{id:1,name:'광산파트',role:'mine',leader:null},{id:2,name:'운반파트',role:'haul',leader:null}],
    teams:[{id:3,name:'굴착팀',part:1,leader:5},{id:4,name:'제1운반팀',part:2,leader:7}],
    orders:[],stock:[0,0,0,5,0,0,0],ingots:[0,0,0],coins:130,serial:5,time:0,tribute:0,over:false,
    altar:false,revived:false,pickaxes:[],relics:[],activeRelics:[],
  }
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
  const work=[...new Set(cells)].filter(id=>!world.cells[id].room||needsMining(world,terrainFor(world),id))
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
function needsMining(world:World,terrain:Terrain,id:number){
  return oreAtCell(world,terrain,id).length>0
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
function scout(world:World,terrain:Terrain,navs:number[],order:Order){
  const ore=oreGround(world,terrain)
  for(const nav of navs){
    const tile=ore.tiles.get(nav)
    if(!tile)continue
    world.veins[tile.vein].discovered=true
    const id=soilAt(terrain.point(nav))
    if(!order.cells.includes(id))order.cells.push(id)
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
type Front={order:Order;tunnel:Tunnel;lead:Worker;ready:boolean;helpers:number}
const activeMining=new WeakMap<Worker,{cell:number;target:number}>()
export const miningSite=(worker:Worker)=>activeMining.get(worker)?.cell
export const miningTarget=(worker:Worker)=>activeMining.get(worker)?.target
const miningProgress=new WeakMap<Worker,{target:number;time:number}>()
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
function mine(world:World,terrain:Terrain,w:Worker,targets:number[],routes:Map<number,number>,assigned:Set<number>,blocking:boolean,dt:number){
  const ore=oreGround(world,terrain)
  const position=terrain.point(w.at)
  let choice:{nav:number;stand:number;score:number}|undefined
  for(const nav of new Set(targets)){
    if(assigned.has(nav)||!solidOre(world,ore,nav))continue
    const at=terrain.point(nav),id=soilAt(at)
    const vein=world.veins[ore.tiles.get(nav)!.vein]
    if(!blocking&&world.cells[id].pile[vein.ore]>=8)continue
    const stand=terrain.nearest(at,gridStep*3.05,candidate=>{
      if(!routes.has(candidate))return false
      const p=terrain.point(candidate)
      // The tool can reach through the wall inset, but cannot strike
      // behind a different solid ore tile.
      const length=distance(at,p)
      for(let step=4;step<length-2;step+=4){
        const mid=terrain.id({x:p.x+(at.x-p.x)*step/length,y:p.y+(at.y-p.y)*step/length})
        if(mid!==nav&&solidOre(world,ore,mid))return false
      }
      return true
    })
    if(stand===undefined)continue
    const score=distance(position,terrain.point(stand))
    if(!choice||score<choice.score)choice={nav,stand,score}
  }
  if(!choice)return false
  const {nav,stand}=choice
  assigned.add(nav)
  const point=terrain.point(nav),id=soilAt(point),cell=world.cells[id]
  const tile=ore.tiles.get(nav)!,vein=world.veins[tile.vein]
  const stopped=blocking?'광맥으로 굴착 중단 · ':''
  if(w.at!==stand){move(w,stand,routes,stopped+'광맥으로 이동');return true}
  w.status=stopped+'광석 채굴'
  activeMining.set(w,{cell:id,target:nav})
  const previous=miningProgress.get(w)
  const progress=(previous?.target===nav?previous.time:0)+dt*skill(world,w,position,point,true,vein.ore)
  if(progress<1.3){
    miningProgress.set(w,{target:nav,time:progress})
    return true
  }
  miningProgress.delete(w)
  world.oreMined[nav]=(world.oreMined[nav]??0)+1
  vein.remaining--
  vein.discovered=true
  cell.site??=stand
  cell.pile[vein.ore]++
  if(!oreUnits(world,nav,tile))expose(world,terrain,terrain.openNodes([nav]),w,false)
  return true
}
export function tick(world:World,dt:number){
  if(!advanceClock(world,dt))return
  const terrain=terrainFor(world),ore=oreGround(world,terrain)
  const markedRooms=new Set<number>(),markedOre=new Set<number>()
  const fronts=new Map<number,Front>()
  const tunnels=new Map(world.tunnels.map(t=>[t.id,t]))
  const blockers=new Map<number,number[]>()
  for(const order of world.orders){
    const tunnel=tunnels.get(order.id)
    if(tunnel){
      const blocked=tunnelBlockers(world,tunnel)
      blockers.set(order.id,blocked)
      scout(world,terrain,blocked,order)
    }
  }
  for(const w of world.workers){
    activeMining.delete(w)
    if(advanceWorker(world,terrain,w,dt))continue
    const role=roleOf(world,w)
    if(!role&&!w.load){w.status='미배치';continue}
    const routes=routesFor(terrain,w.at)
    if(role==='haul'||w.load){haul(world,terrain,w,routes);continue}
    const eligible=world.orders.filter(o=>o.target==='all'||o.target==='w'+w.id||o.target==='t'+w.team)
    const personal=eligible.filter(o=>o.target==='w'+w.id)
    const orders=personal.length?personal:eligible
    if(!orders.length){w.status='굴착 명령 대기';continue}
    const position=terrain.point(w.at)
    const lead=orders.find(order=>{
      const tunnel=tunnels.get(order.id)
      return tunnel&&tunnel.opened<tunnel.path.at(-1)!.distance&&!fronts.has(order.id)&&!blockers.get(order.id)?.length
        &&terrain.nearest(pointOn(tunnel.path,tunnel.opened),16,id=>routes.has(id))!==undefined
    })
    if(lead){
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
    const rooms=orders.filter(o=>o.kind==='room').flatMap(o=>o.cells.map(id=>({o,id})))
    const room=rooms.find(({id})=>!markedRooms.has(id)&&!world.cells[id].room&&!needsMining(world,terrain,id)
      &&roomStand(terrain,id).some(at=>routes.has(at)))
    if(room){
      const {id}=room
      markedRooms.add(id)
      const stand=roomStand(terrain,id).filter(at=>routes.has(at)).sort((a,b)=>distance(position,terrain.point(a))-distance(position,terrain.point(b)))[0]
      if(w.at!==stand){move(w,stand,routes,'방 굴착면으로 이동');continue}
      const cell=world.cells[id]
      w.status='굴착 중 · 방'
      cell.roomProgress+=dt*digRate(yAt(id))*skill(world,w,position,cellCenter(id),false,-1)
      if(cell.roomProgress>=cellSize){
        cell.roomProgress=0
        cell.room=true
        expose(world,terrain,terrain.room(xAt(id)*cellSize,yAt(id)*cellSize,cellSize,nav=>!ore.tiles.has(nav)),w,true)
      }
      continue
    }
    const blocked=orders.flatMap(o=>blockers.get(o.id)??[])
    for(const {o,id} of rooms){
      const solid=oreAtCell(world,terrain,id)
      if(solid.length&&roomStand(terrain,id).some(at=>routes.has(at))){
        blocked.push(...solid)
        scout(world,terrain,solid,o)
      }
    }
    if(mine(world,terrain,w,blocked,routes,markedOre,true,dt))continue
    const support=orders.map(order=>fronts.get(order.id)).find(front=>front
      &&terrain.nearest(pointOn(front.tunnel.path,Math.max(0,front.tunnel.opened-24)),15,id=>routes.has(id))!==undefined)
    if(support){
      const {tunnel}=support
      const back=pointOn(tunnel.path,Math.max(0,tunnel.opened-24))
      const stand=terrain.nearest(back,15,id=>routes.has(id))!
      if(distance(position,back)<=10){support.helpers++;w.status='굴착 지원'}
      else move(w,stand,routes,'굴착 지원 위치로 이동')
      continue
    }
    const exposed=orders.flatMap(o=>o.cells.flatMap(id=>oreAtCell(world,terrain,id)))
    if(mine(world,terrain,w,exposed,routes,markedOre,false,dt))continue
    w.status=blocked.length?'광맥으로 굴착 중단 · 채굴면/수거 대기':'굴착면 · 경로 · 적치물 수거 대기'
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
    for(let i=1;i<points.length;i++){
      expose(world,terrain,terrain.passage(points[i-1],points[i],nav=>!ore.tiles.has(nav)),lead,true)
    }
    tunnel.opened=end
  }
  world.orders=world.orders.filter(order=>{
    const tunnel=tunnels.get(order.id)
    return (tunnel&&tunnel.opened<tunnel.path.at(-1)!.distance)
      ||order.cells.some(id=>(order.kind==='room'&&!world.cells[id].room)||needsMining(world,terrain,id))
  })
}
