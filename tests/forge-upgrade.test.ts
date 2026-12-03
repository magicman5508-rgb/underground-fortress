import test from 'node:test'
import assert from 'node:assert/strict'
import {availableForgePlots,buildForge,forgeConstructionWork,forgeLot,forgeReady,forgeSize,forgeUpgrade,upgradeForge} from '../src/facilities.ts'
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
  assert.ok(buildHousing(world,idAt(22,surface),0))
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
  assert.equal(forgeUpgrade(world),undefined)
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
