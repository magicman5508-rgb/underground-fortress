import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceSmelting,forgeMapActivity,queueSmelting,queueStone,stoneRecipeAvailability} from '../src/facilities.ts'
import {moveWorkers} from '../src/organization.ts'
import {readGame} from '../src/save.ts'
import {createCampaignWorld,createWorld,idAt,soilResource,tick} from '../src/world.ts'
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
