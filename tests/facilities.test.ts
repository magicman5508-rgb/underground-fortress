import test from 'node:test'
import assert from 'node:assert/strict'
import {smelt} from '../src/expedition.ts'
import {availableForgePlots,buildForge,forgeCost,forgeLoad,forgeReady,forgeWidth,ingotSeconds,surfaceFits} from '../src/facilities.ts'
import {buildHousing,housingCapacity,housingReady} from '../src/organization.ts'
import {readGame,writeRound} from '../src/save.ts'
import {createWorld,idAt,origin,soilResource,surface,tick,type World} from '../src/world.ts'

function supplied(){
  const world=createWorld(()=>0.25,2)
  world.stock[1]=20;world.stock[3]=20;world.stock[4]=10;world.stock[soilResource]=50
  return world
}
function buildThrough(world:World,ready:()=>boolean){
  for(let step=0;step<1000&&!ready();step++)tick(world,.1)
  assert.ok(ready())
}

test('surface plots reserve the entrance and overlap across housing and forge; worker construction increases beds',()=>{
  const world=supplied()
  const first=availableForgePlots(world)[0]
  assert.ok(!world.cells[first].room)
  assert.equal(buildForge(world,origin),false)
  assert.equal(buildHousing(world,idAt(22,surface+1),0),false)
  assert.equal(buildHousing(world,first,0),false)
  assert.ok(buildHousing(world,idAt(23,surface),0))
  assert.equal(world.housing[0].surface,true)
  assert.equal(housingCapacity(world),4)
  assert.equal(surfaceFits(world,first,forgeWidth),false)
  assert.equal(buildForge(world,idAt(23,surface)),false)
  buildThrough(world,()=>housingReady(world.housing[0]))
  assert.equal(housingCapacity(world),8)
  const next=availableForgePlots(world)[0]
  assert.ok(buildForge(world,next))
  assert.ok(!world.cells[next].room)
  assert.equal(buildHousing(world,next,0),false)
})

test('surface forge requires workers and consumes construction costs once; timed reserved batches survive save',()=>{
  const world=supplied()
  const anchor=availableForgePlots(world)[0]
  assert.equal(smelt(world,1,1),false)
  assert.ok(buildForge(world,anchor))
  assert.equal(world.stock[soilResource],50-forgeCost.soil)
  assert.equal(world.stock[4],10-forgeCost.stone)
  assert.equal(buildForge(world,availableForgePlots(world)[0]),false)
  assert.equal(smelt(world,1,1),false)
  buildThrough(world,()=>forgeReady(world.forge!))
  assert.ok(smelt(world,1,2))
  assert.deepEqual([world.stock[1],world.stock[3],world.ingots[1],forgeLoad(world.forge!)],[18,18,0,2])
  tick(world,ingotSeconds-1)
  assert.equal(world.ingots[1],0)
  const saved=new Map<string,string>()
  writeRound({setItem:(k,v)=>{saved.set(k,v)}},world)
  const loaded=readGame({getItem:k=>saved.get(k)??null}).world!
  assert.equal(loaded.forge!.work,ingotSeconds-1)
  tick(loaded,1)
  assert.deepEqual([loaded.stock[1],loaded.stock[3],loaded.ingots[1],forgeLoad(loaded.forge!)],[18,18,1,1])
  tick(loaded,ingotSeconds)
  assert.equal(loaded.ingots[1],2)
  tick(loaded,ingotSeconds)
  assert.deepEqual([loaded.stock[1],loaded.stock[3],loaded.ingots[1],forgeLoad(loaded.forge!)],[18,18,2,0])
})

test('legacy rounds still use underground housing and the existing immediate forge',()=>{
  const world=createWorld(()=>0.25)
  world.stock[1]=2
  assert.equal(buildForge(world,availableForgePlots(world)[0]),false)
  assert.ok(smelt(world,1,2))
  assert.deepEqual([world.stock[1],world.stock[3],world.ingots[1]],[0,3,2])
})

test('old underground rounds without completed rooms can now add a surface lodging',()=>{
  const world=createWorld(()=>.35)
  const anchor=availableForgePlots(world)[0]
  world.stock[6]=20;world.stock[4]=8
  assert.ok(buildHousing(world,anchor,0))
  assert.equal(world.housing[0].surface,true)
  buildThrough(world,()=>housingReady(world.housing[0]))
  assert.equal(housingCapacity(world),8)
})
