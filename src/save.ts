import {dayLength,nextTribute} from './expedition.ts'
import {oreGround} from './ore-ground.ts'
import {type World,buildTerrain,cellCenter,columns,ground,rows,soilAt,soilResource,yAt,surface} from './world.ts'
import {distance} from './tunnel.ts'

export const saveKey='underground-fortress-v5'
export const backupKey='underground-fortress-run-backup'
export const previousSaveKey='underground-fortress-v3'
type OldWorld=Omit<World,'version'|'oreMined'|'oreBaseline'|'oreExcluded'|'soilRemainder'>&{version:3}

function isWorldShape(data:unknown):data is OldWorld|World{
  if(!data||typeof data!=='object')return false
  const w=data as OldWorld|World
  return (w.version===3||w.version===5)&&Array.isArray(w.cells)&&w.cells.length===columns*rows
    &&Array.isArray(w.veins)&&Array.isArray(w.workers)&&Array.isArray(w.tunnels)
    &&Array.isArray(w.orders)&&Array.isArray(w.stock)&&Array.isArray(w.ingots)
    &&Number.isFinite(w.time)&&Number.isInteger(w.tribute)&&w.tribute>=0
}

function currentWorld(data:unknown):World|null{
  return isWorldShape(data)&&data.version===5&&data.oreMined&&Array.isArray(data.oreExcluded)&&Number.isInteger(data.soilRemainder)
    ?data:null
}

export function writeRound(storage:Pick<Storage,'setItem'>,world:World,key=saveKey){
  storage.setItem(key,JSON.stringify(world))
}

export function readBackup(storage:Pick<Storage,'getItem'>):World|null{
  try{return currentWorld(JSON.parse(storage.getItem(backupKey)??'null'))}
  catch{return null}
}

export function migrateV3(source:OldWorld):World{
  const world:World={...structuredClone(source),version:5,oreMined:{},oreExcluded:[],soilRemainder:0}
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
  const ore=oreGround(world,before)
  const totals=world.veins.map(()=>0)
  for(const tile of ore.tiles.values())totals[tile.vein]+=tile.units
  if(world.veins.some(vein=>totals[vein.id]!==vein.remaining))throw new Error('Ore reserve could not be preserved')
  if(!world.over)while((nextTribute(world).day-1)*dayLength<=world.time)world.tribute++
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
      return {world:null,protect:true,notice:'v0.5 저장을 읽을 수 없습니다. 기존 저장을 보호하기 위해 이 회차의 자동 저장을 멈췄습니다.'}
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
      return {world:null,notice:'v0.1·v0.2 원본 회차를 보존하고 v0.5 새 회차를 시작합니다. 계승 명부는 이어집니다.'}
    }
    return {world:null}
  }catch{
    return current
      ?{world:null,protect:true,notice:'v0.5 저장을 읽을 수 없습니다. 기존 저장을 보호하기 위해 자동 저장을 멈췄습니다.'}
      :{world:null,notice:'이전 회차를 복구할 수 없습니다. 원본을 보존하고 새 회차를 시작합니다.'}
  }
}
