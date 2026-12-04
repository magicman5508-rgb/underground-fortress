import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceSmelting,availableForgePlots,buildForge,forgeAt,forgeBay,forgeDeliveryRoom,forgeLoad,forgeReady,queueSmelting,queueStone,upgradeForge} from '../src/facilities.ts'
import {addWorker,cellCenter,createCampaignWorld,depot,soilResource,terrainFor,tick} from '../src/world.ts'
import {readGame} from '../src/save.ts'
import {warehouseIngotCapacity} from '../src/warehouse.ts'

const setup=()=>{
  const w=createCampaignWorld(()=>.35)
  w.forgeLocalStorage=true
  w.stock=[10,40,40,40,10,0,115]
  for(const key of [2,'stone'] as const){
    assert(buildForge(w,availableForgePlots(w,0,key)[0],0,key))
    forgeAt(w,key)!.progress=25
    assert(forgeReady(forgeAt(w,key)!))
  }
  return w
}
test('field storage separates delivered ore, outgoing ingots and the warehouse; upgrades preserve contents',()=>{
  const w=setup(),f=forgeAt(w,2)!
  const warehouse=warehouseIngotCapacity(w)[2]
  w.ingots[2]=warehouse
  assert(queueSmelting(w,2,8,2))
  const [batch]=f.queue
  assert.equal(forgeDeliveryRoom(w,f,batch,new Map()),5)
  batch.pending=5 // Three units reached the site, not the eight reserved.
  assert.equal(forgeDeliveryRoom(w,f,batch,new Map([[batch.id!,1]])),1)
  assert.deepEqual(forgeBay(f,2),{input:3,inputCap:5,output:0,outputCap:5})
  advanceSmelting(w,1000,f)
  assert.deepEqual(forgeBay(f,2),{input:0,inputCap:5,output:3,outputCap:5})
  assert.equal(w.ingots[2],warehouse)
  batch.pending=0
  advanceSmelting(w,1000,f)
  assert.equal(forgeBay(f,2).output,5)
  assert.equal(forgeLoad(f),3)
  assert(upgradeForge(w,2))
  assert.deepEqual(forgeBay(f,2),{input:3,inputCap:8,output:5,outputCap:8})
  assert.equal(readGame({getItem:()=>JSON.stringify(w)}).world!.oreForges![2]!.output?.[2],5)
})

test('soil uses real units, and dedicated output is picked up and unloaded once even after a reload',()=>{
  let w=setup(),s=w.stoneForge!
  assert(queueStone(w,2,'stone'))
  const store=w.stock[4]
  s.queue[0].pending=1
  assert.deepEqual(forgeBay(s,4),{input:8,inputCap:40,output:0,outputCap:5})
  advanceSmelting(w,100,s)
  assert.equal(s.output?.[4],1)
  assert.equal(w.stock[4],store)
  addWorker(w,w.teams.find(t=>t.job==='forgeSupply')!.id)
  const courier=w.workers.at(-1)!
  courier.at=terrainFor(w).id(cellCenter(s.anchor))
  for(let i=0;i<50&&!courier.forgeProduct;i++)tick(w,.05)
  assert.deepEqual(courier.forgeProduct,{type:4,count:1})
  assert.equal(s.output?.[4],0)
  w=readGame({getItem:()=>JSON.stringify(w)}).world!
  s=w.stoneForge!
  const resumed=w.workers.at(-1)!
  assert.equal(w.stock[4],store)
  assert.deepEqual(resumed.forgeProduct,{type:4,count:1})
  for(let i=0;i<2200&&resumed.forgeProduct;i++)tick(w,.05)
  assert.equal(resumed.forgeProduct,undefined)
  assert.ok(resumed.at===terrainFor(w).id(cellCenter(depot)))
  assert.equal(w.stock[4],store+1)
  assert.equal(s.output?.[4],0)
})

test('multiple real couriers cannot exceed the input cap or consume an order while waiting for a smith',()=>{
  const w=setup(),f=forgeAt(w,2)!
  assert(queueSmelting(w,2,10,2))
  for(let i=0;i<4;i++)addWorker(w,w.teams.find(t=>t.job==='forgeSupply')!.id)
  for(let i=0;i<1600;i++){
    tick(w,.05)
    assert.ok(forgeBay(f,2).input<=5)
  }
  assert.equal(forgeBay(f,2).input,5)
  assert.equal(forgeBay(f,2).output,0)
  assert.equal(f.queue[0].pending,5)
})

test('a courier waits when the warehouse is full and retains any partial shipment',()=>{
  const w=setup(), capacity=warehouseIngotCapacity(w)[2]
  addWorker(w,w.teams.find(t=>t.job==='forgeSupply')!.id)
  const courier=w.workers.at(-1)!
  courier.at=terrainFor(w).id(cellCenter(depot))
  courier.forgeProduct={type:2,count:3}
  w.ingots[2]=capacity
  tick(w,.05)
  assert.equal(courier.forgeProduct?.count,3)
  w.ingots[2]-=1
  tick(w,.05)
  assert.equal(w.ingots[2],capacity)
  assert.equal(courier.forgeProduct?.count,2)
  w.ingots[2]-=2
  tick(w,.05)
  assert.equal(w.ingots[2],capacity)
  assert.equal(courier.forgeProduct,undefined)
})
