import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceSmelting,forgeOutputFull} from '../src/facilities.ts'
import {nextTribute,smelt} from '../src/expedition.ts'
import {readGame} from '../src/save.ts'
import {
  upgradeWarehouse,warehouseCombinedCapacity,warehouseIngotCapacity,warehouseIngotSpace,
  warehouseStored,warehouseTotal,
} from '../src/warehouse.ts'
import {createCampaignWorld,createWorld,depot,soilResource} from '../src/world.ts'

test('warehouse adds actual ingot bays while retaining raw limits and old inventory',()=>{
  const old=createCampaignWorld(()=>.35)
  old.ingots=[70,87,108]
  old.stock[soilResource]=60
  old.stock[4]=10
  const world=readGame({getItem:()=>JSON.stringify(old)}).world!
  assert.deepEqual(world.ingots,old.ingots)
  assert.equal(warehouseStored(world),world.stock.reduce((a,b)=>a+b,0)+265)
  assert.deepEqual(warehouseIngotCapacity(world),[60,100,100])
  assert.equal(warehouseCombinedCapacity(world),warehouseTotal(world)+260)
  assert.equal(warehouseIngotSpace(world,0),0)
  assert.equal(warehouseIngotSpace(world,1),13)
  assert.equal(upgradeWarehouse(world),true)
  assert.deepEqual(warehouseIngotCapacity(world),[90,150,150])
  assert.deepEqual(world.ingots,old.ingots)
  assert.equal(warehouseIngotSpace(world,0),20)
  world.tribute=100
  const tribute=nextTribute(world).ingots
  assert.ok(warehouseIngotCapacity(world).every((cap,type)=>cap>=tribute[type]))
})

test('a full ingot bay pauses production without discarding work or consuming extra input',()=>{
  const w=createCampaignWorld(()=>.35)
  w.stock[1]=3
  w.stock[3]=5
  w.ingots[1]=100
  w.forge={anchor:depot+4,progress:25,queue:[{type:1,count:2}],work:12}
  assert.equal(smelt(w,1,1),true)
  assert.deepEqual([w.stock[1],w.stock[3]],[2,4])
  assert.equal(forgeOutputFull(w,w.forge.queue[0]),true)
  const queue=structuredClone(w.forge.queue)
  advanceSmelting(w,30)
  assert.deepEqual(w.forge.queue,queue)
  assert.equal(w.forge.work,12)
  assert.equal(w.ingots[1],100)
  w.ingots[1]--
  advanceSmelting(w,3.5)
  assert.equal(w.ingots[1],100)
  assert.equal(w.forge.work,.5)
  assert.equal(forgeOutputFull(w,w.forge.queue[0]),true)
  advanceSmelting(w,100)
  assert.equal(w.forge.work,.5)
  w.stock[soilResource]=30
  w.stock[4]=10
  assert.equal(upgradeWarehouse(w),true)
  assert.equal(forgeOutputFull(w,w.forge.queue[0]),false)
  // Newly reserved ingredients still need to arrive independently of the bay.
  w.forge.queue[1].pending=0
  advanceSmelting(w,29.5)
  assert.deepEqual([w.stock[1],w.stock[3],w.ingots[1]],[2,4,102])
  assert.equal(w.forge.queue.length,0)
})

test('legacy instant smelting cannot overflow its bay and remains atomic',()=>{
  const w=createWorld(()=>.35)
  w.ingots[1]=99
  w.stock[1]=5
  w.stock[3]=5
  assert.equal(smelt(w,1,2),false)
  assert.deepEqual([w.stock[1],w.stock[3],w.ingots[1]],[5,5,99])
  assert.equal(smelt(w,1,1),true)
  assert.deepEqual([w.stock[1],w.stock[3],w.ingots[1]],[4,4,100])
})
