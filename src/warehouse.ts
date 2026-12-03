import {soilResource,type World} from './world.ts'

export const storageCaps=[16,35,30,32,10,7,110]
export const stockLimit=storageCaps.reduce((sum,cap)=>sum+cap,0)
export const warehouseMaxLevel=4
export const warehouseTargetRatio=.75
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
export const warehouseUpgradeCost=(world:World)=>costs[warehouseLevel(world)-1]

export function upgradeWarehouse(world:World){
  const level=warehouseLevel(world),cost=warehouseUpgradeCost(world)
  if(world.over||!cost||world.stock[soilResource]<cost.soil||world.stock[4]<cost.stone)return false
  world.stock[soilResource]-=cost.soil
  world.stock[4]-=cost.stone
  world.warehouseLevel=level+1
  return true
}
