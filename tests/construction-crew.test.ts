import test from 'node:test'
import assert from 'node:assert/strict'
import {availableForgePlots,buildForge,forgeSize} from '../src/facilities.ts'
import {buildHousing,housingTypes} from '../src/organization.ts'
import {readGame} from '../src/save.ts'
import {createCampaignWorld,idAt,surface,terrainFor,tick,xAt,workerToolWork,type World} from '../src/world.ts'

const campaign=()=>{
  const world=createCampaignWorld(()=>.35)
  world.stock[6]=100
  world.stock[4]=30
  world.officers=[]
  return world
}
const crew=(world:World)=>world.workers.filter(w=>w.team===8)
const hammers=(world:World)=>crew(world).filter(w=>workerToolWork(w)?.kind==='build')
function until(world:World,condition:()=>boolean,seconds=20){
  for(let i=0;i<seconds*20&&!condition();i++)tick(world,.05)
  assert.ok(condition())
}

test('builders add effort only when they arrive at distinct forge work spots',()=>{
  const world=campaign()
  const [first,second]=crew(world)
  assert.ok(first&&second)
  const terrain=terrainFor(world)
  const anchor=availableForgePlots(world)[0]
  first.at=terrain.id({x:xAt(anchor)*36+9,y:surface*36+18})
  second.at=terrain.id({x:44*36+9,y:surface*36+18})
  assert.ok(buildForge(world,anchor))
  const forge=world.forge!
  tick(world,1)
  assert.equal(forge.progress,.5)
  assert.deepEqual(hammers(world),[first])
  assert.match(second.status,/이동/)
  until(world,()=>hammers(world).length===2)
  assert.notEqual(first.at,second.at)
  const before=forge.progress
  tick(world,1)
  assert.ok(Math.abs(forge.progress-before-1)<1e-8)
  tick(world,60)
  assert.equal(forge.progress,forgeSize(forge).seconds)
  assert.equal(hammers(world).length,0)
})

test('two projects get crews, several builders share housing, and progress survives reloading',()=>{
  const world=campaign()
  const [extra1,extra2]=world.workers.filter(w=>w.team!==8)
  extra1.team=8
  extra2.team=8
  assert.ok(buildForge(world,availableForgePlots(world)[0]))
  assert.ok(buildHousing(world,idAt(27,surface),0))
  const forge=world.forge!,housing=world.housing[0]
  until(world,()=>hammers(world).length===4)
  assert.equal(new Set(hammers(world).map(w=>w.at)).size,4)
  assert.equal(hammers(world).filter(w=>w.status==='숙소 건설 중').length,2)
  assert.equal(hammers(world).filter(w=>w.status==='제련소 건설 중').length,2)
  const oldForge=forge.progress,oldHousing=housing.progress
  tick(world,1)
  assert.ok(Math.abs(forge.progress-oldForge-1)<1e-8)
  assert.ok(Math.abs(housing.progress-oldHousing-0.8)<1e-8)
  const loaded=readGame({getItem:()=>JSON.stringify(world)}).world!
  assert.equal(loaded.housing[0].progress,housing.progress)
  const done=()=>loaded.housing[0].progress===housingTypes[0].seconds&&loaded.forge!.progress===forgeSize(loaded.forge!).seconds
  until(loaded,done,45)
  assert.equal(hammers(loaded).length,0)
})

test('a small surface site has four spaces and releases reassigned workers',()=>{
  const world=campaign()
  for(const w of world.workers)w.team=8
  assert.ok(buildHousing(world,idAt(25,surface),0))
  const housing=world.housing[0]
  until(world,()=>hammers(world).length===4)
  assert.equal(new Set(hammers(world).map(w=>w.at)).size,4)
  const before=housing.progress
  tick(world,1)
  assert.ok(Math.abs(housing.progress-before-1.6)<1e-8)
  for(const w of crew(world))w.team=null
  const paused=housing.progress
  tick(world,1)
  assert.equal(housing.progress,paused)
  assert.equal(world.workers.filter(w=>workerToolWork(w)).length,0)
})
