import assert from 'node:assert/strict'
import test from 'node:test'
import {reserveAutoSmelting} from '../src/auto-smelting.ts'
import {availableForgePlots,buildForge,forgeAt,forgeLoad,forgeSizes,queueSmelting,type OreForgeKey} from '../src/facilities.ts'
import {warehouseIngotCapacity} from '../src/warehouse.ts'
import {readGame} from '../src/save.ts'
import {addWorker,createCampaignWorld,tick,type World} from '../src/world.ts'

const keys=[1,2,0] as const
function prepare(){
  const w=createCampaignWorld(()=>.23)
  w.stock=[20,20,20,30,15,0,100]
  for(const key of ['general',...keys] as const){
    assert(buildForge(w,availableForgePlots(w,0,key)[0],0,key))
    forgeAt(w,key)!.progress=forgeSizes[0].seconds
  }
  const team=w.teams.find(t=>t.job==='smelt'&&t.foundry===undefined)!
  addWorker(w,team.id)
  return w
}
const loads=(w:World)=>keys.map(k=>forgeLoad(forgeAt(w,k)!))
const fund=(w:World)=>{w.stock[3]++}

test('off is default; coal deliveries of one unit alternate iron, copper, gold through a save',()=>{
  let w=prepare()
  w.stock[3]=0
  for(let i=0;i<12;i++)tick(w,.1)
  assert.deepEqual(loads(w),[0,0,0])
  w.autoSmelt=true
  fund(w)
  assert.equal(reserveAutoSmelting(w),1)
  assert.deepEqual(loads(w),[1,0,0])
  w=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert.equal(w.autoSmelt,true)
  assert.equal(w.autoSmeltNext,2)
  fund(w);reserveAutoSmelting(w)
  assert.deepEqual(loads(w),[1,1,0])
  fund(w);reserveAutoSmelting(w)
  assert.deepEqual(loads(w),[1,1,1])
  fund(w);reserveAutoSmelting(w)
  assert.deepEqual(loads(w),[2,1,1])
  assert.equal(w.stock[3],0)
  assert.equal(forgeLoad(w.forge!),0)
})

test('auto skips tribute-protected ore, full storage and unstaffed sites without spending their fuel',()=>{
  const w=prepare()
  w.tribute=1
  w.stock[1]=5
  w.ingots[0]=warehouseIngotCapacity(w)[0]
  w.autoSmelt=true
  const coal=w.stock[3]
  assert.equal(reserveAutoSmelting(w),1)
  assert.deepEqual(loads(w),[0,1,0])
  assert.equal(w.stock[1],5)
  assert.equal(w.stock[3],coal-1)
  const worker=w.workers.find(p=>w.teams.some(t=>t.job==='smelt'&&t.id===p.team))!
  worker.team=w.teams.find(t=>t.foundry===0)!.id
  assert.equal(reserveAutoSmelting(w),0)
  assert.equal(w.stock[3],coal-1)
})

test('auto tops up a small buffer without modifying an existing manual batch',()=>{
  const w=prepare()
  w.autoSmelt=true
  assert(queueSmelting(w,1,5,1))
  const batch=structuredClone(forgeAt(w,1)!.queue)
  for(let i=0;i<10;i++)reserveAutoSmelting(w)
  assert.deepEqual(loads(w),[5,2,2])
  assert.deepEqual(forgeAt(w,1)!.queue,batch)
  delete w.autoSmelt
  const stock=[...w.stock]
  assert.equal(reserveAutoSmelting(w),0)
  assert.deepEqual(w.stock,stock)
})

test('automatic reservations can be delivered and smelted in all three dedicated forges',()=>{
  const w=prepare()
  const carrier=w.teams.find(t=>t.job==='forgeSupply')!
  for(const key of keys)addWorker(w,w.teams.find(t=>t.foundry===key)!.id)
  for(let i=0;i<3;i++)addWorker(w,carrier.id)
  w.stock[3]=6
  w.autoSmelt=true
  for(let i=0;i<2000&&!keys.every((key:OreForgeKey)=>w.ingots[key]>=2);i++)tick(w,.05)
  assert.deepEqual(w.ingots,[2,2,2])
  assert.deepEqual(loads(w),[0,0,0])
  assert.equal(w.stock[3],0)
})

test('stone works auto can run alone without coal, survives saving, and delivers through existing workers',()=>{
  let w=prepare()
  assert(buildForge(w,availableForgePlots(w,0,'stone')[0],0,'stone'))
  w.stoneForge!.progress=forgeSizes[0].seconds
  w.stock[3]=0; w.stock[4]=0; w.stock[6]=46 // First tribute keeps 30; only two outputs available.
  addWorker(w,w.teams.find(t=>t.foundry==='stone')!.id)
  addWorker(w,w.teams.find(t=>t.job==='forgeSupply')!.id)
  for(let i=0;i<12;i++)tick(w,.1)
  assert.equal(forgeLoad(w.stoneForge!),0)
  w.autoStone=true
  w=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert.equal(w.autoStone,true)
  for(let i=0;i<2500&&w.stock[4]<2;i++)tick(w,.05)
  assert.equal(w.stock[4],2)
  assert.deepEqual(loads(w),[0,0,0])
  assert.equal(w.stock[3],0)
  assert.equal(w.stock[6]+(w.tributeAltar?.items.find(item=>item.index===6)?.count??0),30)
})

test('auto stone stops at the shared storage reservation or queue limit; switching it off keeps orders',()=>{
  const w=prepare()
  assert(buildForge(w,availableForgePlots(w,0,'stone')[0],0,'stone'))
  w.stoneForge!.progress=forgeSizes[0].seconds
  w.stock[6]=100;w.stock[4]=13
  w.autoStone=true
  assert.equal(reserveAutoSmelting(w),1)
  assert.equal(reserveAutoSmelting(w),1)
  assert.equal(reserveAutoSmelting(w),0)
  assert.equal(forgeLoad(w.stoneForge!),2)
  w.stock[4]=0
  assert.equal(reserveAutoSmelting(w),0)
  const snapshot=structuredClone(w.stoneForge!.queue)
  delete w.autoStone
  assert.equal(reserveAutoSmelting(w),0)
  assert.deepEqual(w.stoneForge!.queue,snapshot)
})
