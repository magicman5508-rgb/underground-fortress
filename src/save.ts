import {readOfficerTutorial} from './tutorial-officer.ts'
import {normalizeTeamNames,releaseFormerTeamOfficers} from './organization.ts'
import {validAutoSmeltCursor} from './auto-smelting.ts'
import {forgeEntries,forgeProducts,forgeSize,stoneRecipeType,surfaceCells,type Forge} from './facilities.ts'
import {isWarehouseLevel,validUndergroundWarehouseAnchor,undergroundWarehouseSeconds} from './warehouse.ts'
import {columns,recoverSealedEntranceWorkers,rows,type World} from './world.ts'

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

function validDedicatedFacilities(world:World){
  const stored=world.oreForges
  if(stored!==undefined&&(!stored||Array.isArray(stored)||typeof stored!=='object'))return false
  const facilities:[number,Forge][]=[]
  for(const [key,forge] of Object.entries(stored??{})){
    if(!['0','1','2'].includes(key))return false
    facilities.push([+key,forge])
  }
  if(world.stoneForge!==undefined)facilities.push([stoneRecipeType,world.stoneForge])
  if(!facilities.length)return true
  const used=new Set(world.forge?surfaceCells(world.forge.anchor,forgeSize(world.forge).width):[])
  const orders=new Set(world.forge?.queue?.flatMap(order=>order.id===undefined?[]:[order.id])??[])
  for(const [recipe,forge] of facilities){
    if(!forge||!Number.isFinite(forge.progress)||forge.progress<0
      ||!Number.isFinite(forge.work)||forge.work<0||!Array.isArray(forge.queue))return false
    const cells=surfaceCells(forge.anchor,forgeSize(forge).width)
    if(!cells.length||cells.some(cell=>used.has(cell)))return false
    cells.forEach(cell=>used.add(cell))
    for(const order of forge.queue){
      if(!order||order.type!==recipe||order.pickaxe||!Number.isSafeInteger(order.count)||order.count<=0)return false
      if(order.id!==undefined){
        if(!Number.isSafeInteger(order.id)||orders.has(order.id))return false
        orders.add(order.id)
      }
      if(order.pending!==undefined&&(!Number.isSafeInteger(order.pending)||order.pending<0||order.pending>order.count))return false
    }
  }
  return true
}

function currentWorld(raw:string|null):World|null{
  if(!raw)return null
  const world=JSON.parse(raw) as World & {coins?:number}
  if(!world||world.version!==7||world.cells?.length!==columns*rows)return null
  const current = [world.officers,world.cards,world.housing,world.workers,world.parts,world.teams,world.tunnels,world.orders,world.veins,world.stock,world.ingots].every(Array.isArray)
    &&world.oreMined&&Array.isArray(world.oreExcluded)&&Number.isInteger(world.soilRemainder)&&Number.isInteger(world.stoneRemainder)
    &&Number.isFinite(world.time)&&Number.isInteger(world.tribute)&&world.tribute>=0
  if(!current||!validDedicatedFacilities(world))return null
  // Old balances no longer have any in-game use. Keep the rest of the round intact.
  delete world.coins
  if(world.oreRichness!=='lean')delete world.oreRichness
  normalizeTeamNames(world)
  releaseFormerTeamOfficers(world)
  if(world.forgeLocalStorage!==true)delete world.forgeLocalStorage
  const productType=(type:number)=>forgeProducts.some(valid=>valid===type)
  for(const {key,forge} of forgeEntries(world))if(forge.output!==undefined){
    if(!forge.output||typeof forge.output!=='object'||Array.isArray(forge.output)||
      Object.entries(forge.output).some(([type,count])=>!productType(Number(type))||String(Number(type))!==type||
        (key!=='general'&&Number(type)!==(key==='stone'?stoneRecipeType:key))||!Number.isSafeInteger(count)||(count??-1)<0))return null
  }
  if(world.workers.some(({forgeProduct:p})=>p!==undefined&&(!p||!productType(p.type)||!Number.isSafeInteger(p.count)||p.count<1)))return null
  const intro=world.starterExpansion
  if(intro!==undefined&&(!intro||typeof intro!=='object'||Array.isArray(intro)||
    (intro.house!==undefined&&intro.house!==true)||(intro.assigned!==undefined&&intro.assigned!==true)||
    (intro.worker!==undefined&&(!Number.isSafeInteger(intro.worker)||intro.worker<=0))))delete world.starterExpansion
  if(world.tutorialIntro!==true)delete world.tutorialIntro
  if(world.miningTutorial!=='done'&&(typeof world.miningTutorial!=='number'
    ||!Number.isSafeInteger(world.miningTutorial)||!world.veins[world.miningTutorial]?.discovered))delete world.miningTutorial
  if(world.tutorial!=='done'&&world.tutorial!=='skipped')delete world.tutorial
  const officerTutorial=readOfficerTutorial(world.officerTutorial)
  if(officerTutorial)world.officerTutorial=officerTutorial
  else delete world.officerTutorial
  if(world.autoStone!==true)delete world.autoStone
  if(world.autoSmelt!==true)delete world.autoSmelt
  if(!validAutoSmeltCursor(world.autoSmeltNext))delete world.autoSmeltNext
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
  recoverSealedEntranceWorkers(world)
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
