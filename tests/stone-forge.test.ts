import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceSmelting,allocateForgeWorkstations,availableForgePlots,buildForge,cancelForgeOrder,forgeAt,forgeCrewCapacity,forgeMapActivity,forgeSizes,surfaceCells,forgeLotWidth,queueSmelting,queueStone,stoneRecipeAvailability,stoneReservationIssue} from '../src/facilities.ts'
import {moveWorkers} from '../src/organization.ts'
import {readGame} from '../src/save.ts'
import {addWorker,createCampaignWorld,createWorld,idAt,soilResource,tick} from '../src/world.ts'
import {warehouseCapacity} from '../src/warehouse.ts'

test('stone fabrication protects the next tribute and waits for an actual courier and smelter after loading a save',()=>{
  const world=createCampaignWorld(()=>.35)
  world.forge={anchor:idAt(22,5),progress:25,queue:[],work:0}
  world.stock[soilResource]=38
  const supply=world.teams.find(t=>t.job==='forgeSupply')!,smelt=world.teams.find(t=>t.job==='smelt')!
  assert.equal(stoneRecipeAvailability(world).max,1)
  assert.equal(queueStone(world,2),false)
  assert.equal(queueSmelting(world,4,1),false)
  assert.ok(queueStone(world,1))
  assert.equal(world.stock[soilResource],30)
  assert.equal(forgeMapActivity(world)?.state,'materials')
  assert.ok(moveWorkers(world,5,smelt.id,1))
  const loaded=readGame({getItem:()=>JSON.stringify(world)}).world!
  for(let i=0;i<500;i++)tick(loaded,.05)
  assert.equal(loaded.stock[4],0)
  assert.ok(moveWorkers(loaded,7,supply.id,1))
  for(let i=0;i<2400&&!loaded.stock[4];i++)tick(loaded,.05)
  assert.equal(loaded.stock[4],1)
  assert.equal(loaded.forge!.queue.length,0)
  assert.equal(loaded.stock[soilResource]+(loaded.tributeAltar?.items[0]?.count??0),30)
  assert.equal(loaded.stock[3],5)
  assert.deepEqual(loaded.ingots,[0,0,0])
})

test('stone reservations respect capacity and pause if the shared stone bay fills later',()=>{
  const w=createWorld(()=>.35,2)
  w.forge={anchor:idAt(22,5),progress:25,queue:[],work:0}
  w.stock[soilResource]=72
  const limit=warehouseCapacity(w)[4]
  w.stock[4]=limit-1
  assert.equal(queueStone(w,2),false)
  assert.ok(queueStone(w,1))
  assert.equal(queueStone(w,1),false)
  w.stock[4]++
  assert.equal(forgeMapActivity(w)?.state,'storage')
  advanceSmelting(w,35)
  assert.equal(w.stock[4],limit)
  assert.equal(w.forge.queue.length,1)
  w.stock[4]--
  advanceSmelting(w,15)
  assert.equal(w.stock[4],limit)
  assert.equal(w.forge.queue.length,0)
  assert.equal(w.stock[soilResource],64)
})

test('stone works has a separate plot, crew, delivery and queue while the common plant continues running',()=>{
  let w=createCampaignWorld(()=>.35)
  w.tribute=2
  w.stock=[15,15,15,15,15,0,100]
  for(const key of ['general',1,2,0,'stone'] as const){
    assert(buildForge(w,availableForgePlots(w,0,key)[0],0,key))
    forgeAt(w,key)!.progress=forgeSizes[0].seconds
  }
  const all=['general',1,2,0,'stone'] as const
  const cells=all.flatMap(key=>surfaceCells(forgeAt(w,key)!.anchor,forgeLotWidth))
  assert.equal(new Set(cells).size,5*forgeLotWidth)
  assert.equal(forgeCrewCapacity(w),5)
  w.stock[4]=0
  const commonTeam=w.teams.find(t=>t.foundry==='general')!,stoneTeam=w.teams.find(t=>t.foundry==='stone')!
  const courier=w.teams.find(t=>t.job==='forgeSupply')!
  addWorker(w,commonTeam.id);addWorker(w,stoneTeam.id);addWorker(w,courier.id);addWorker(w,courier.id)
  assert(queueStone(w,1))
  assert(queueStone(w,2,'stone'))
  assert(!queueSmelting(w,1,1,'stone'))
  const coal=w.stock[3]
  assert.equal(w.stock[soilResource],100-40-24)
  w=readGame({getItem:()=>JSON.stringify(w)}).world!
  const common=w.forge!,stone=w.stoneForge!
  const slots=allocateForgeWorkstations(w)
  assert.notEqual(common.queue[0].id,stone.queue[0].id)
  assert.equal(slots.get(common)![0].worker?.team,commonTeam.id)
  assert.equal(slots.get(stone)![0].worker?.team,stoneTeam.id)
  for(let i=0;i<2600&&w.stock[4]<3;i++)tick(w,.05)
  assert.equal(w.stock[4],3)
  assert.equal(w.stock[3],coal)
  assert.equal(common.queue.length,0)
  assert.equal(stone.queue.length,0)
})

test('both stone queues respect the same storage limit and cancel only their own reservations',()=>{
  const w=createCampaignWorld(()=>.35)
  w.forge={anchor:idAt(24,5),progress:25,queue:[],work:0}
  w.stoneForge={anchor:idAt(32,5),progress:25,queue:[],work:0}
  w.stock[soilResource]=90
  w.stock[4]=warehouseCapacity(w)[4]-2
  assert(queueStone(w,1))
  assert(queueStone(w,1,'stone'))
  assert(!queueStone(w,1))
  assert(!queueStone(w,1,'stone'))
  const common=w.forge.queue[0]
  assert(cancelForgeOrder(w,w.stoneForge.queue[0]))
  assert.equal(w.stock[soilResource],82)
  assert.equal(w.forge.queue[0],common)
  assert(queueStone(w,1,'stone'))
  const valid=readGame({getItem:()=>JSON.stringify(w)})
  assert(valid.world)
  w.stoneForge.queue[0].type=1
  assert.equal(readGame({getItem:()=>JSON.stringify(w)}).protect,true)
})

test('stone actions distinguish full stock, reserved storage, missing soil and a full queue',()=>{
  const w=createCampaignWorld(()=>.35)
  w.forge={anchor:idAt(24,5),progress:25,queue:[],work:0}
  const limit=warehouseCapacity(w)[4]
  w.stock[4]=limit
  assert.match(stoneReservationIssue(stoneRecipeAvailability(w),1),/창고 석재 칸 가득 참/)
  w.stock[4]=limit-1
  w.stock[soilResource]=38
  assert(queueStone(w,1))
  assert.match(stoneReservationIssue(stoneRecipeAvailability(w),1),/창고 자리 예약/)
  w.stock[4]=0
  assert.match(stoneReservationIssue(stoneRecipeAvailability(w),1),/흙 8개 부족/)
  w.stock[soilResource]=80
  w.forge.queue=[{type:1,count:25}]
  assert.match(stoneReservationIssue(stoneRecipeAvailability(w),1),/대기열 가득 참/)
  w.forge.queue=[]
  w.stock[4]=limit-2
  assert.equal(stoneReservationIssue(stoneRecipeAvailability(w),1),'')
  assert.match(stoneReservationIssue(stoneRecipeAvailability(w),5),/2개 남음/)
})
