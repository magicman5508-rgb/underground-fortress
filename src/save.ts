import {dayLength,nextTribute} from './expedition.ts'
import {balanceOreReserves} from './ore-ground.ts'
import {type DigOrder,type World,addMineOrder,buildTerrain,cellCenter,columns,ground,rows,soilAt,soilResource,yAt,surface} from './world.ts'
import {distance} from './tunnel.ts'

export const saveKey='underground-fortress-v6'
export const v5SaveKey='underground-fortress-v5'
export const backupKey='underground-fortress-run-backup'
export const previousSaveKey='underground-fortress-v3'
type WorldV5=Omit<World,'version'|'orders'>&{version:5;orders:DigOrder[]}
type OldWorld=Omit<WorldV5,'version'|'oreMined'|'oreBaseline'|'oreExcluded'|'soilRemainder'>&{version:3}

function isWorldShape(data:unknown):data is OldWorld|WorldV5|World{
  if(!data||typeof data!=='object')return false
  const w=data as OldWorld|WorldV5|World
  return (w.version===3||w.version===5||w.version===6)&&Array.isArray(w.cells)&&w.cells.length===columns*rows
    &&Array.isArray(w.veins)&&Array.isArray(w.workers)&&Array.isArray(w.tunnels)
    &&Array.isArray(w.orders)&&Array.isArray(w.stock)&&Array.isArray(w.ingots)
    &&Number.isFinite(w.time)&&Number.isInteger(w.tribute)&&w.tribute>=0
}

function currentWorld(data:unknown):World|null{
  return isWorldShape(data)&&data.version===6&&data.oreMined&&Array.isArray(data.oreExcluded)&&Number.isInteger(data.soilRemainder)
    ?data:null
}

export function writeRound(storage:Pick<Storage,'setItem'>,world:World,key=saveKey){
  storage.setItem(key,JSON.stringify(world))
}

export function readBackup(storage:Pick<Storage,'getItem'>):World|null{
  try{
    const data:unknown=JSON.parse(storage.getItem(backupKey)??'null')
    return isWorldShape(data)&&data.version===5?migrateV5(data):currentWorld(data)
  }catch{return null}
}

export function migrateV3(source:OldWorld):World{
  const world:World={...structuredClone(source),version:6,oreMined:{},oreExcluded:[],soilRemainder:0}
  world.stock[soilResource]=0
  world.cells.forEach(cell=>cell.pile[soilResource]=0)
  const before=buildTerrain(world,false)
  const available=new Set<number>()
  for(let nav=0;nav<before.open.length;nav++){
    const point=before.point(nav)
    if(point.y<ground)continue
    const cell=soilAt(point)
    if(before.open[nav])world.oreExcluded.push(nav)
    else available.add(cell)
  }
  const retained=new Set(world.cells.flatMap((cell,id)=>cell.vein!==null&&available.has(id)?[cell.vein]:[]))
  for(const vein of world.veins){
    if(!vein.remaining||retained.has(vein.id))continue
    // If the old tunnel fully hollowed a vein, place its remaining ore in
    // the nearest intact formation. Existing routes stay open.
    const center=cellCenter(vein.anchor)
    const spare=[...available].filter(id=>world.cells[id].vein===null&&yAt(id)>surface)
      .sort((a,b)=>distance(center,cellCenter(a))-distance(center,cellCenter(b)))[0]
    if(spare===undefined)throw new Error('No intact rock to migrate the deposit')
    world.cells[spare].vein=vein.id
    vein.size++
  }
  world.oreBaseline=world.veins.map(vein=>vein.remaining)
  balanceOreReserves(world,before)
  restoreMiningOrders(world)
  if(!world.over)while((nextTribute(world).day-1)*dayLength<=world.time)world.tribute++
  return world
}

function restoreMiningOrders(world:World){
  for(const order of world.orders.slice()){
    if(order.kind!=='room'&&order.kind!=='tunnel')continue
    for(const id of order.cells){
      const vein=world.cells[id]?.vein
      if(vein!==null&&vein!==undefined)addMineOrder(world,vein,order.target)
    }
  }
}

export function migrateV5(source:WorldV5):World{
  const world:World={...structuredClone(source),version:6,oreBaseline:source.oreBaseline??source.veins.map(vein=>vein.initial)}
  const before=buildTerrain(world,false)
  balanceOreReserves(world,before,true)
  restoreMiningOrders(world)
  return world
}

export function readGame(storage:Pick<Storage,'getItem'>):{world:World|null;notice?:string;protect?:boolean}{
  let current=false
  try{
    const data=storage.getItem(saveKey)
    current=data!==null
    if(current){
      const world=currentWorld(JSON.parse(data!))
      if(world)return {world}
      return {world:null,protect:true,notice:'v0.6 저장을 읽을 수 없습니다. 기존 저장을 보호하기 위해 이 회차의 자동 저장을 멈췄습니다.'}
    }
    const v5=storage.getItem(v5SaveKey)
    if(v5){
      const parsed:unknown=JSON.parse(v5)
      if(isWorldShape(parsed)&&parsed.version===5){
        return {world:migrateV5(parsed),notice:'v0.5 회차를 복원했습니다. 기존 통로를 보존하고 광맥 운영 규칙을 적용합니다.'}
      }
      return {world:null,notice:'v0.5 원본을 읽을 수 없어 보존하고 새 회차를 시작합니다.'}
    }
    const old=storage.getItem(previousSaveKey)
    if(old){
      const parsed:unknown=JSON.parse(old)
      if(isWorldShape(parsed)&&parsed.version===3){
        return {world:migrateV3(parsed),notice:'v0.3 회차를 복원했습니다. 기존 터널과 광석 재고를 유지합니다.'}
      }
      return {world:null,notice:'이전 회차를 복구할 수 없습니다. 원본을 보존하고 새 회차를 시작합니다.'}
    }
    if(storage.getItem('underground-fortress-v2')||storage.getItem('underground-fortress-v1')){
      return {world:null,notice:'v0.1·v0.2 원본 회차를 보존하고 v0.6 새 회차를 시작합니다. 계승 명부는 이어집니다.'}
    }
    return {world:null}
  }catch{
    return current
      ?{world:null,protect:true,notice:'v0.6 저장을 읽을 수 없습니다. 기존 저장을 보호하기 위해 자동 저장을 멈췄습니다.'}
      :{world:null,notice:'이전 회차를 복구할 수 없습니다. 원본을 보존하고 새 회차를 시작합니다.'}
  }
}
