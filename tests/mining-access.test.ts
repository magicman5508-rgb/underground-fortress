import test from 'node:test'
import assert from 'node:assert/strict'
import {balanceOreReserves,oreGround,solidOre} from '../src/ore-ground.ts'
import {assignMineOrder,cellCenter,createCampaignWorld,idAt,miningAccess,orePileCapacity,soilAt,terrainFor,tick} from '../src/world.ts'

test('a discovered copper vein requires a stand connected to the assigned crew before it can accept a new order',()=>{
  const original=createCampaignWorld(()=>.35)
  const world=structuredClone(original)
  for(const cell of world.cells)cell.vein=null
  const anchor=idAt(19,8)
  world.cells[anchor].vein=0
  world.veins=[{id:0,ore:2,size:1,initial:0,remaining:0,discovered:true,anchor}]
  world.oreBaseline=[1]
  const terrain=terrainFor(world),ore=oreGround(world,terrain)
  balanceOreReserves(world,terrain)
  const crew=world.teams.find(t=>t.job==='copper')!
  const target='t'+crew.id
  assert.equal(miningAccess(world,0,target),'no-face')
  assert.equal(assignMineOrder(world,0,target),false)
  assert.equal(world.orders.length,0)
  const at=terrain.point(ore.veins[0][0])
  const nearby={x:at.x-12,y:at.y}
  assert.ok(!solidOre(world,ore,terrain.id(nearby)))
  terrain.openNodes([terrain.id(nearby)])
  assert.equal(miningAccess(world,0,target),'no-route')
  assert.equal(assignMineOrder(world,0,target),false)
  const surface=cellCenter(idAt(19,5))
  terrain.passage({x:nearby.x,y:surface.y},nearby,nav=>!solidOre(world,ore,nav))
  assert.equal(miningAccess(world,0,target),'ready')
  assert.equal(miningAccess(world,0,'t6'),'no-worker')
  world.cells[soilAt(at)].pile[2]=orePileCapacity
  assert.equal(miningAccess(world,0,target),'full')
  world.cells[soilAt(at)].pile[2]=0
  assert.ok(assignMineOrder(world,0,target))
  for(let i=0;i<1700&&world.veins[0].remaining===world.veins[0].initial;i++)tick(world,.05)
  assert.ok(world.veins[0].remaining<world.veins[0].initial)
})
