import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceSmelting,forgeMapActivity,forgeWorkstations,ingotSeconds} from '../src/facilities.ts'
import {warehouseIngotCapacity} from '../src/warehouse.ts'
import {createCampaignWorld,createWorld,idAt} from '../src/world.ts'

test('map activity reports the real first ingot and disappears when the queue ends',()=>{
  const world=createWorld(()=>.3,2)
  world.forge={anchor:idAt(22,5),progress:25,queue:[{type:1,count:1},{type:2,count:1}],work:6}
  assert.deepEqual(forgeMapActivity(world),{type:1,percent:40,state:'working'})
  advanceSmelting(world,ingotSeconds-6)
  assert.deepEqual(forgeMapActivity(world),{type:2,percent:0,state:'working'})
  advanceSmelting(world,ingotSeconds)
  assert.equal(forgeMapActivity(world),undefined)
})

test('map activity distinguishes construction, materials, crew, storage, and pause without spending resources',()=>{
  const world=createCampaignWorld(()=>.3)
  const order={type:0,count:2,pending:2}
  const forge=world.forge={anchor:idAt(22,5),progress:24,queue:[order],work:3}
  assert.equal(forgeMapActivity(world),undefined)
  forge.progress=25
  assert.deepEqual(forgeMapActivity(world),{type:0,percent:20,state:'materials'})
  order.pending=1
  assert.equal(forgeMapActivity(world)?.state,'crew')
  const worker=world.workers[0]
  worker.status='제련 중'
  assert.equal(forgeMapActivity(world)?.state,'crew')
  worker.team=world.teams.find(t=>t.job==='smelt')!.id
  assert.equal(forgeMapActivity(world)?.state,'crew')
  worker.at=forgeWorkstations(world)[0].at
  assert.equal(forgeMapActivity(world)?.state,'working')
  assert.equal(forgeMapActivity(world,true)?.state,'paused')
  world.ingots[0]=warehouseIngotCapacity(world)[0]
  assert.deepEqual(forgeMapActivity(world),{type:0,percent:20,state:'storage'})
  assert.equal(order.count,2)
  assert.equal(forge.work,3)
})
