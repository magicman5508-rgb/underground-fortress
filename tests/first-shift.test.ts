import test from 'node:test'
import assert from 'node:assert/strict'
import {firstShift} from '../src/first-shift.ts'
import {currentDay,payTribute,roundDayLength,tributeReport} from '../src/expedition.ts'
import {addTunnel,createCampaignWorld,soilResource,starterPassage,tick} from '../src/world.ts'
import {readGame} from '../src/save.ts'

type Round=ReturnType<typeof createCampaignWorld>
const stage=(world:Round,digging=true)=>firstShift({
  day:currentDay(world),tutorial:world.tutorial,over:world.over,tribute:world.tribute,
  hasTunnel:world.tunnels.length>0,digging,report:tributeReport(world),
})

test('the first shaft ends the excavation hint, without interrupting hauling before the tribute is ready',()=>{
  for(const seed of [.11,.23,.37,.71,.9]){
    const world=createCampaignWorld(()=>seed)
    assert.equal(stage(world,false),'dig')
    assert.equal(stage(world),'aim')
    const a=starterPassage[0]
    for(const dir of [-1,1])assert(addTunnel(world,[a,{x:a.x,y:a.y+35},{x:a.x+dir*100,y:a.y+58}],'all'))
    assert.equal(stage(world),undefined)
    for(let i=0;i<2500&&stage(world)===undefined;i++)tick(world,.2)
    assert.equal(stage(world),'offer')
    assert((tributeReport(world).resources[0].staged??0)>0)
    assert(payTribute(world))
    assert.equal(world.tribute,1)
    assert.equal(stage(world),undefined)
  }
})

test('the tutorial expires on day 3 without changing the first tribute deadline',()=>{
  const world=createCampaignWorld(()=>.23)
  world.time=roundDayLength(world)*2-.01
  assert.equal(stage(world,false),'dig')
  world.time+=.01
  assert.equal(currentDay(world),3)
  assert.equal(stage(world,false),undefined)
  assert.equal(tributeReport(world).day,5)
})

test('completion and skipping persist in that round, and finished rounds have no tutorial',()=>{
  const world=createCampaignWorld(()=>.23)
  for(const tutorial of ['done','skipped'] as const){
    world.tutorial=tutorial
    const loaded=readGame({getItem:()=>JSON.stringify(world)}).world!
    assert.equal(loaded.tutorial,tutorial)
    assert.equal(stage(loaded),undefined)
  }
  delete world.tutorial
  world.over=true
  assert.equal(stage(world),undefined)
})

test('the first offer is not taught before the housing lesson unlocks it',()=>{
  const world=createCampaignWorld(()=>.35)
  world.stock[soilResource]=42
  const ready={
    day:2,over:false,tribute:0,hasTunnel:true,digging:false,report:tributeReport(world),
  }
  assert.equal(firstShift({...ready,earlyOfferLocked:true}),undefined)
  assert.equal(firstShift({...ready,earlyOfferLocked:false}),'offer')
})
