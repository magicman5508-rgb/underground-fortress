import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceSmelting,availableForgePlots,buildForge,cancelForgeOrder,forgeLevel,stoneRecipeType,forgeConstructionWork,forgeLot,forgeReady,forgeSize,forgeUpgrade,upgradeForge} from '../src/facilities.ts'
import {buildHousing,housingFits,housingSurfacePlots,housingTypes} from '../src/organization.ts'
import {readGame} from '../src/save.ts'
import {createCampaignWorld,idAt,surface,tick,type World} from '../src/world.ts'

function supplied(){
  const world=createCampaignWorld(()=>.35)
  world.stock[6]=100
  world.stock[4]=30
  return world
}
function finish(world:World){
  for(let i=0;i<2500&&!forgeReady(world.forge!);i++)tick(world,.05)
  assert.ok(forgeReady(world.forge!))
}
test('a dedicated four-cell lot blocks lodging even before the small forge; it grows from two tiles to four in place',()=>{
  const world=supplied()
  const [lot]=availableForgePlots(world)
  assert.ok(lot)
  assert.deepEqual(availableForgePlots(world,2),[lot])
  for(let i=0;i<4;i++){
    assert.equal(housingFits(world,lot+i,0),false)
    assert.ok(!housingSurfacePlots(world,0).includes(lot+i))
  }
  assert.equal(housingFits(world,lot-1,1),false)
  assert.ok(buildHousing(world,idAt(25,surface),0))
  assert.ok(buildForge(world,lot))
  assert.equal(buildForge(world,lot),false)
  assert.equal(upgradeForge(world),false)
  finish(world)
  const forge=world.forge!,soil=world.stock[6],stone=world.stock[4]
  assert.deepEqual(forgeUpgrade(world)?.cost,{soil:9,stone:3})
  assert.ok(upgradeForge(world))
  assert.equal(forge.anchor,lot)
  assert.equal(forgeSize(forge).width,3)
  assert.deepEqual(forgeConstructionWork(forge),{progress:0,seconds:17})
  assert.equal(world.stock[6],soil-9)
  assert.equal(world.stock[4],stone-3)
  assert.equal(upgradeForge(world),false)
  finish(world)
  assert.equal(forge.upgrading,undefined)
  assert.ok(upgradeForge(world))
  finish(world)
  assert.equal(forgeSize(forge).width,4)
  assert.equal(forge.anchor,lot)
  assert.equal(forgeUpgrade(world)?.level,4)
})

test('a legacy adjacent lodging is intact when the forge relocates; clearing an upgrade preserves work and cargo',()=>{
  const world=supplied()
  const old=idAt(23,surface)
  assert.ok(buildHousing(world,old+2,0))
  world.housing[0].progress=housingTypes[0].seconds
  const housing=structuredClone(world.housing)
  const input={id:991,type:1,count:2,pending:1}
  world.forge={anchor:old,progress:25,queue:[input],work:4.5}
  const courier=world.workers.find(w=>w.team===7)!
  courier.forgeCargo={order:991,type:1,count:1}
  const newLot=forgeLot(world)
  assert.notEqual(newLot,old)
  assert.equal(forgeUpgrade(world)?.relocates,true)
  const cargo=structuredClone(courier.forgeCargo)
  const queue=structuredClone(world.forge.queue)
  assert.ok(upgradeForge(world))
  assert.deepEqual(world.housing,housing)
  assert.equal(world.forge.anchor,newLot)
  const loaded=readGame({getItem:()=>JSON.stringify(world)}).world!
  assert.deepEqual(loaded.forge!.queue,queue)
  assert.equal(loaded.forge!.work,4.5)
  assert.equal(loaded.forge!.upgrading,true)
  assert.deepEqual(loaded.workers.find(w=>w.id===courier.id)?.forgeCargo,cargo)
  tick(loaded,.05)
  assert.deepEqual(loaded.forge!.queue,queue)
  assert.equal(loaded.forge!.work,4.5)
  finish(loaded)
  assert.equal(loaded.forge!.work,4.5)
  for(let i=0;i<450&&loaded.forge!.queue[0].pending;i++)tick(loaded,.05)
  assert.equal(loaded.forge!.queue[0].pending,0)
})

test('levels beyond the largest building improve actual production and leave active queues untouched',()=>{
  const world=supplied()
  world.workers=world.workers.filter(worker=>worker.team===8)
  const at=availableForgePlots(world)[0]
  assert.ok(buildForge(world,at,2))
  finish(world)
  const forge=world.forge!
  forge.queue=[{type:1,count:4,id:771,pending:1}]
  forge.work=4
  const queue=structuredClone(forge.queue)
  assert.ok(upgradeForge(world))
  assert.equal(forgeLevel(forge),4)
  assert.equal(forge.anchor,at)
  assert.equal(forgeSize(forge).crew,4)
  assert.deepEqual(forge.queue,queue)
  assert.equal(forge.work,4)
  advanceSmelting(world,1)
  assert.equal(forge.work,4)
  finish(world)
  assert.equal(forge.work,4)
  advanceSmelting(world,1)
  assert.ok(Math.abs(forge.work-4.575)<1e-8)
  world.stock[6]=120;world.stock[4]=18
  assert.ok(upgradeForge(world))
  finish(world)
  assert.equal(forgeLevel(forge),5)
  const before=forge.work
  advanceSmelting(world,1)
  assert.ok(Math.abs(forge.work-before-.65)<1e-8)
})

test('cancelling a live batch refunds only unfinished items and clears in-flight supplies once',()=>{
  const world=supplied()
  const at=availableForgePlots(world)[0]
  assert.ok(buildForge(world,at))
  const f=world.forge!
  f.progress=25
  f.queue=[{type:1,count:3,pending:2,id:400},{type:stoneRecipeType,count:2,id:401}]
  f.work=6.5
  world.ingots[1]=1
  world.workers[0].forgeCargo={order:400,type:1,count:1}
  const queued=f.queue[1],soilBefore=world.stock[6]
  assert.ok(cancelForgeOrder(world,queued))
  assert.equal(world.stock[6],soilBefore+16)
  assert.equal(f.work,6.5)
  const active=f.queue[0],coal=world.stock[3]
  assert.ok(upgradeForge(world))
  assert.ok(cancelForgeOrder(world,active))
  assert.equal(world.stock[1],3)
  assert.equal(world.stock[3],coal+3)
  assert.equal(world.ingots[1],1)
  assert.equal(world.workers[0].forgeCargo,undefined)
  assert.equal(f.work,0)
  assert.equal(cancelForgeOrder(world,active),false)
  assert.equal(world.stock[1],3)
})
