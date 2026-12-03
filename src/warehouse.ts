import {soilResource,type World} from './world.ts'

// Increase every starting bay by about 50%; round odd quantities up so no
// material gets a smaller proportional improvement.
export const storageCaps=[24,53,45,48,15,11,165]
export const stockLimit=storageCaps.reduce((sum,cap)=>sum+cap,0)
export const warehouseMaxLevel=4
export const warehouseTargetRatio=.75
export const warehouseFillColors=[0xffc967,0xd0e0f0,0xff9167,0xb1a5ec,0xe6bc91,0x80f2d0,0xd09a67] as const
export const warehouseBaseHeight=112,warehouseFloorHeight=23,warehouseRoofHeight=28
export const warehouseHeight=(level:number)=>warehouseBaseHeight+(level-1)*warehouseFloorHeight
const costs=[{soil:18,stone:4},{soil:28,stone:7},{soil:40,stone:10}]
const capacities=Array.from({length:warehouseMaxLevel},(_,index)=>storageCaps.map(cap=>Math.floor(cap*(1+index*.5))))
const totals=capacities.map(caps=>caps.reduce((total,cap)=>total+cap,0))

export function isWarehouseLevel(level:unknown):level is number{
  return typeof level==='number'&&Number.isSafeInteger(level)&&level>=1&&level<=warehouseMaxLevel
}
export function warehouseLevel(world:World){
  return isWarehouseLevel(world.warehouseLevel)?world.warehouseLevel:1
}
export const warehouseCapacity=(world:World)=>capacities[warehouseLevel(world)-1]
export const warehouseTotal=(world:World)=>totals[warehouseLevel(world)-1]
export const warehouseTarget=(capacity:number)=>Math.ceil(capacity*warehouseTargetRatio)
export const stockFraction=(amount:number,capacity:number)=>Math.max(0,Math.min(1,amount/capacity))
export const stockPercent=(amount:number,capacity:number)=>Math.floor(stockFraction(amount,capacity)*100)
export const warehouseUpgradeCost=(world:World)=>costs[warehouseLevel(world)-1]

export function upgradeWarehouse(world:World){
  const level=warehouseLevel(world),cost=warehouseUpgradeCost(world)
  if(world.over||!cost||world.stock[soilResource]<cost.soil||world.stock[4]<cost.stone)return false
  world.stock[soilResource]-=cost.soil
  world.stock[4]-=cost.stone
  world.warehouseLevel=level+1
  return true
}
