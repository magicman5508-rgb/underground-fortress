import {nextTribute,spendable} from './expedition.ts'
import {cellCenter,depot,idAt,columns,rows,soilResource,surface,terrainFor,xAt,yAt,type World} from './world.ts'

// Increase every starting bay by about 50%; round odd quantities up so no
// material gets a smaller proportional improvement.
export const storageCaps=[24,53,45,48,15,11,165]
export const ingotStorageCaps=[60,100,100]
export const warehouseIngotColors=[0xf6c96f,0xc6d2e6,0xe69368] as const
export const stockLimit=storageCaps.reduce((sum,cap)=>sum+cap,0)
// Only the map illustration is capped, not the playable floor count.
export const visibleWarehouseFloors=5
const safeWarehouseLevel=Math.floor(Number.MAX_SAFE_INTEGER/2048)
export const warehouseTargetRatio=.75
export const warehouseFillColors=[0xffc967,0xd0e0f0,0xff9167,0xb1a5ec,0xe6bc91,0x80f2d0,0xd09a67] as const
export const warehouseBaseHeight=112,warehouseFloorHeight=23,warehouseRoofHeight=28
export const warehouseHeight=(level:number)=>warehouseBaseHeight+(Math.min(visibleWarehouseFloors,level)-1)*warehouseFloorHeight
const costs=[{soil:18,stone:4},{soil:28,stone:7},{soil:40,stone:10}]
export type UndergroundWarehouse={anchor:number;progress:number}
export const undergroundWarehouseCost={soil:0,stone:30,iron:12}
export const undergroundWarehouseSeconds=90
export const undergroundWarehouseReady=(site:UndergroundWarehouse)=>site.progress>=undergroundWarehouseSeconds
export const undergroundWarehouseCount=(world:World)=>world.undergroundWarehouses?.filter(undergroundWarehouseReady).length??0
const capCache=new WeakMap<World,{key:string;raw:number[];ingots:number[];total:number}>()

export function isWarehouseLevel(level:unknown):level is number{
  return typeof level==='number'&&Number.isSafeInteger(level)&&level>=1&&level<=safeWarehouseLevel
}
export function warehouseLevel(world:World){
  return isWarehouseLevel(world.warehouseLevel)?world.warehouseLevel:1
}
function warehouseBays(world:World){
  const level=warehouseLevel(world),count=undergroundWarehouseCount(world),key=level+'/'+count
  const previous=capCache.get(world)
  if(previous?.key===key)return previous
  // A subterranean depot adds one full base warehouse. Surface stories each add half.
  const scale=1+(level-1)*.5+count
  const raw=storageCaps.map(cap=>Math.floor(cap*scale))
  const ingots=ingotStorageCaps.map(cap=>Math.floor(cap*scale))
  const value={key,raw,ingots,total:raw.reduce((sum,cap)=>sum+cap,0)}
  capCache.set(world,value)
  return value
}
export const warehouseCapacity=(world:World)=>warehouseBays(world).raw
export const warehouseTotal=(world:World)=>warehouseBays(world).total
// Preserve the safety allowance for the endless tribute schedule.
export function warehouseIngotCapacity(world:World){
  const caps=warehouseBays(world).ingots
  if(world.tribute<6)return caps
  const due=nextTribute(world).ingots
  return caps.map((cap,type)=>Math.max(cap,due[type]))
}
export const warehouseIngotSpace=(world:World,type:number)=>Math.max(0,(warehouseIngotCapacity(world)[type]??0)-(world.ingots[type]??0))
export const warehouseCombinedCapacity=(world:World)=>warehouseTotal(world)+warehouseIngotCapacity(world).reduce((total,cap)=>total+cap,0)
export const warehouseStored=(world:World)=>world.stock.reduce((total,amount)=>total+amount,0)+world.ingots.reduce((total,amount)=>total+amount,0)
export const warehouseTarget=(capacity:number)=>Math.ceil(capacity*warehouseTargetRatio)
export const stockFraction=(amount:number,capacity:number)=>Math.max(0,Math.min(1,amount/capacity))
export const stockPercent=(amount:number,capacity:number)=>Math.floor(stockFraction(amount,capacity)*100)
export function warehouseUpgradeCost(world:World){
  const level=warehouseLevel(world)
  if(!isWarehouseLevel(level+1))return undefined
  if(level<4)return {...costs[level-1],iron:0}
  return {soil:0,stone:20+(level-4)*4,iron:3+(level-4)*2}
}

export function canAffordWarehouseUpgrade(world:World,cost=warehouseUpgradeCost(world)){
  return !world.over&&!!cost&&spendable(world,soilResource)>=cost.soil&&world.stock[4]>=cost.stone&&spendable(world,1,true)>=cost.iron
}

export function upgradeWarehouse(world:World){
  const level=warehouseLevel(world),cost=warehouseUpgradeCost(world)
  if(!cost||!canAffordWarehouseUpgrade(world,cost))return false
  world.stock[soilResource]-=cost.soil
  world.stock[4]-=cost.stone
  world.ingots[1]-=cost.iron
  world.warehouseLevel=level+1
  return true
}

export function validUndergroundWarehouseAnchor(anchor:unknown):anchor is number{
  return typeof anchor==='number'&&Number.isSafeInteger(anchor)&&anchor>=0&&anchor<columns*rows
    &&yAt(anchor)>=surface+2&&xAt(anchor)>0&&xAt(anchor)<columns-1
}
const plotCache=new WeakMap<World,{revision:number;plots:number[]}>()
export function undergroundWarehousePlots(world:World){
  const terrain=terrainFor(world)
  let cache=plotCache.get(world)
  if(cache?.revision!==terrain.revision){
    const connected=terrain.routes(terrain.id(cellCenter(depot)))
    const plots:number[]=[]
    for(let y=surface+2;y<rows;y++)for(let x=1;x<columns-1;x++){
      const anchor=idAt(x,y),center=cellCenter(anchor)
      if(!connected.has(terrain.id(center)))continue
      let fits=true
      for(const dx of [-12,-6,0,6,12])for(const dy of [-6,0,6]){
        if(!connected.has(terrain.id({x:center.x+dx,y:center.y+dy})))fits=false
      }
      if(fits)plots.push(anchor)
    }
    cache={revision:terrain.revision,plots}
    plotCache.set(world,cache)
  }
  return cache.plots.filter(anchor=>!world.undergroundWarehouses?.some(site=>site.anchor===anchor)
    &&!world.housing.some(h=>!h.surface&&xAt(anchor)>=xAt(h.anchor)&&xAt(anchor)<xAt(h.anchor)+4
      &&yAt(anchor)>=yAt(h.anchor)&&yAt(anchor)<yAt(h.anchor)+2))
}
export function canAffordUndergroundWarehouse(world:World){
  const {soil,stone,iron}=undergroundWarehouseCost
  return !world.over&&spendable(world,soilResource)>=soil&&world.stock[4]>=stone&&spendable(world,1,true)>=iron
}
export function buildUndergroundWarehouse(world:World,anchor:number){
  if(!canAffordUndergroundWarehouse(world)||!undergroundWarehousePlots(world).includes(anchor))return false
  const {soil,stone,iron}=undergroundWarehouseCost
  world.stock[soilResource]-=soil;world.stock[4]-=stone;world.ingots[1]-=iron
  ;(world.undergroundWarehouses??=[]).push({anchor,progress:0})
  return true
}
