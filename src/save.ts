import {isWarehouseLevel,validUndergroundWarehouseAnchor,undergroundWarehouseSeconds} from './warehouse.ts'
import {columns,rows,type World} from './world.ts'

export const saveKey='underground-fortress-v7'
export const backupKey='underground-fortress-v7-backup'


function validTributeItems(items:unknown){
  if(!Array.isArray(items))return false
  const seen=new Set<string>()
  return items.every(item=>{
    if(!item||typeof item.ingot!=='boolean'||!Number.isSafeInteger(item.index)||item.index<0
      ||item.index>=(item.ingot?3:7)||!Number.isSafeInteger(item.count)||item.count<=0)return false
    const key=item.index+'/'+item.ingot
    if(seen.has(key))return false
    seen.add(key)
    return true
  })
}

function currentWorld(raw:string|null):World|null{
  if(!raw)return null
  const world=JSON.parse(raw) as World & {coins?:number}
  if(!world||world.version!==7||world.cells?.length!==columns*rows)return null
  const current = [world.officers,world.cards,world.housing,world.workers,world.parts,world.teams,world.tunnels,world.orders,world.veins,world.stock,world.ingots].every(Array.isArray)
    &&world.oreMined&&Array.isArray(world.oreExcluded)&&Number.isInteger(world.soilRemainder)&&Number.isInteger(world.stoneRemainder)
    &&Number.isFinite(world.time)&&Number.isInteger(world.tribute)&&world.tribute>=0
  if(!current)return null
  // Old balances no longer have any in-game use. Keep the rest of the round intact.
  delete world.coins
  if(!Number.isSafeInteger(world.recruitTickets)||(world.recruitTickets??0)<0)delete world.recruitTickets
  if(!isWarehouseLevel(world.warehouseLevel))delete world.warehouseLevel
  if(!Array.isArray(world.undergroundWarehouses))delete world.undergroundWarehouses
  else {
    const occupied=new Set<number>()
    world.undergroundWarehouses=world.undergroundWarehouses.filter(site=>{
      if(!site||!validUndergroundWarehouseAnchor(site.anchor)||!Number.isFinite(site.progress)
        ||site.progress<0||site.progress>undergroundWarehouseSeconds||occupied.has(site.anchor))return false
      occupied.add(site.anchor)
      return true
    })
  }
  if(world.tributeAltar?.stage!==world.tribute||!validTributeItems(world.tributeAltar.items))delete world.tributeAltar
  if(!Number.isFinite(world.tributeCollected?.at)||!validTributeItems(world.tributeCollected?.items))delete world.tributeCollected
  return world
}

export function writeRound(storage:Pick<Storage,'setItem'>,world:World,key=saveKey){
  storage.setItem(key,JSON.stringify(world))
}

export function readBackup(storage:Pick<Storage,'getItem'>):World|null{
  try{return currentWorld(storage.getItem(backupKey))}
  catch{return null}
}

export function readGame(storage:Pick<Storage,'getItem'>):{world:World|null;notice?:string;protect?:boolean}{
  try{
    const raw=storage.getItem(saveKey)
    if(raw!==null){
      const world=currentWorld(raw)
      if(world)return {world}
      throw new Error('Unsupported organization save')
    }
    if([6,5,4,3,2,1].some(version=>storage.getItem('underground-fortress-v'+version)!==null)){
      return {world:null,notice:'새로운 인부·조직 시스템이 적용되어 새 회차를 시작합니다. 이전 저장은 보존됩니다.'}
    }
    return {world:null}
  }catch{
    return {world:null,protect:true,notice:'v0.7 저장을 읽을 수 없어 자동 저장을 중단했습니다.'}
  }
}
