import assert from 'node:assert/strict'
import test from 'node:test'
import {addMineOrder,addTunnel,cancelOrder,cellCenter,createCampaignWorld,idAt,miningSite,orePileCapacity,setOrderPaused,setOrderTarget,terrainFor,tick,workerToolWork,type World} from '../src/world.ts'
import {ensureSmeltingOrganization,moveWorkers} from '../src/organization.ts'
import {warehouseIngotCapacity} from '../src/warehouse.ts'
import {balanceOreReserves} from '../src/ore-ground.ts'
import {availableForgePlots,buildForge,forgeReady,forgeSize,stoneRecipeType} from '../src/facilities.ts'
import {workerPose} from '../src/worker-art.ts'

const through=(world:World,seconds:number,until:()=>boolean)=>{
  for(let i=0;i<20*seconds&&!until();i++)tick(world,.05)
  return until()
}
const shaft=[cellCenter(idAt(19,5)),cellCenter(idAt(19,12))]
function isolatedOre(){
  const world=structuredClone(createCampaignWorld(()=>.35))
  world.cells.forEach(cell=>cell.vein=null)
  const anchor=idAt(19,8)
  world.cells[anchor].vein=0
  world.veins=[{id:0,ore:1,size:1,initial:0,remaining:0,discovered:false,anchor}]
  world.oreBaseline=[1]
  balanceOreReserves(world,terrainFor(world))
  return world
}

test('only real movement or work uses time; a blocked worker remains in the same resting pose',()=>{
  const world=isolatedOre(),worker=world.workers.find(w=>w.team===6)!
  const at=()=>terrainFor(world).point(worker.at)
  const to=()=>terrainFor(world).point(worker.next??worker.at)
  const pose=(time:number)=>workerPose(time,worker,at(),to(),workerToolWork(worker))
  assert.ok(addTunnel(world,shaft,'w'+worker.id))
  assert.ok(through(world,20,()=>worker.next!==null))
  assert.notEqual(pose(0).stride,pose(.19).stride)
  assert.equal(pose(0).swing,undefined)
  assert.ok(through(world,40,()=>workerToolWork(worker)?.kind==='dig'))
  assert.notEqual(pose(0).swing,pose(.19).swing)
  assert.equal(pose(0).stride,0)
  assert.ok(through(world,80,()=>world.veins[0].discovered))
  assert.match(worker.status,/굴착 중단/)
  assert.equal(workerToolWork(worker),undefined)
  const previous=pose(world.time)
  assert.deepEqual(previous,{facing:1,stride:0,swing:undefined})
  for(let i=0;i<50;i++)tick(world,.05)
  assert.deepEqual(pose(world.time),previous)
})

test('a paused, reassigned or cancelled order immediately stops the old worker’s tool',()=>{
  const world=isolatedOre(), [worker,other]=world.workers.filter(w=>w.team===6)
  assert.ok(addTunnel(world,shaft,'w'+worker.id))
  const id=world.orders[0].id
  assert.ok(through(world,35,()=>workerToolWork(worker)?.kind==='dig'))
  assert.ok(setOrderPaused(world,id,true))
  assert.equal(workerToolWork(worker),undefined)
  assert.ok(setOrderPaused(world,id,false))
  assert.ok(through(world,10,()=>workerToolWork(worker)?.kind==='dig'))
  assert.ok(setOrderTarget(world,id,'w'+other.id))
  assert.equal(workerToolWork(worker),undefined)
  assert.ok(through(world,20,()=>workerToolWork(other)?.kind==='dig'))
  assert.ok(cancelOrder(world,id))
  assert.equal(workerToolWork(other),undefined)
})

test('miners swing at reached ore and stop once the pile is full',()=>{
  const world=isolatedOre(), miner=world.workers.find(w=>w.team===5)!
  assert.ok(addTunnel(world,shaft,'t6'))
  assert.ok(through(world,100,()=>world.veins[0].discovered))
  assert.ok(addMineOrder(world,0,'w'+miner.id))
  assert.ok(through(world,20,()=>workerToolWork(miner)?.kind==='mine'))
  const site=miningSite(miner)!
  assert.ok(site>=0)
  world.cells[site].pile[1]=orePileCapacity
  for(const hauler of world.workers.filter(w=>w.team===7))hauler.team=null
  tick(world,.05)
  assert.equal(workerToolWork(miner),undefined)
  assert.match(miner.status,/적치 공간 가득/)
})

test('construction starts motion only on site and stows the hammer on completion',()=>{
  const world=isolatedOre()
  world.stock[6]=60;world.stock[4]=10
  assert.ok(buildForge(world,availableForgePlots(world)[0]))
  assert.ok(world.workers.every(w=>workerToolWork(w)===undefined))
  assert.ok(through(world,15,()=>world.workers.some(w=>workerToolWork(w)?.kind==='build')))
  const builder=world.workers.find(w=>workerToolWork(w)?.kind==='build')!
  assert.equal(builder.next,null)
  assert.ok(through(world,35,()=>forgeReady(world.forge!)))
  assert.equal(workerToolWork(builder),undefined)
})

test('only productive smelters work: travel, delivery wait, full stock and queue finish stow the tool',()=>{
  const world=isolatedOre()
  world.stock[6]=60;world.stock[4]=10
  assert.ok(buildForge(world,availableForgePlots(world)[0]))
  const forge=world.forge!
  forge.progress=forgeSize(forge).seconds
  ensureSmeltingOrganization(world)
  const team=world.teams.find(t=>t.job==='smelt')!
  assert.ok(moveWorkers(world,5,team.id,1))
  const worker=world.workers.find(w=>w.team===team.id)!
  const order={type:1,count:1,pending:1}
  forge.queue.push(order)
  tick(world,.05)
  assert.equal(workerToolWork(worker),undefined)
  assert.ok(through(world,15,()=>worker.status==='제련 자재 도착 대기'))
  assert.equal(workerToolWork(worker),undefined)
  order.pending=0
  world.ingots[1]=warehouseIngotCapacity(world)[1]
  tick(world,.05)
  assert.equal(workerToolWork(worker),undefined)
  assert.equal(forge.work,0)
  world.ingots[1]=0
  tick(world,.05)
  const metal=workerToolWork(worker)
  assert.equal(metal?.kind,'smelt')
  assert.ok(metal?.kind==='smelt'&&metal.recipe==='metal')
  const position=terrainFor(world).point(worker.at)
  assert.notEqual(workerPose(.1,worker,position,position,metal).swing,workerPose(.25,worker,position,position,metal).swing)
  forge.queue.push({type:stoneRecipeType,count:1})
  forge.work=14.99
  tick(world,.05)
  assert.equal(world.ingots[1],1)
  const hammer=workerToolWork(worker)
  assert.ok(hammer?.kind==='smelt'&&hammer.recipe==='hammer')
  forge.work=14.99
  tick(world,.05)
  assert.equal(forge.queue.length,0)
  assert.equal(workerToolWork(worker),undefined)
})
