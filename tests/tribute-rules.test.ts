import test from 'node:test'
import assert from 'node:assert/strict'
import {acknowledgeTributePopup,advanceClock,currentDay,nextTribute,payTribute,roundDayLength,showTributePopup,timeRemaining,tributeReport,tributeRequirementText,tributeWarning} from '../src/expedition.ts'
import {readGame,writeRound} from '../src/save.ts'
import {createWorld,soilResource} from '../src/world.ts'

const legacy=()=>createWorld(()=>.23)
const modern=()=>createWorld(()=>.23,2)

test('new rounds run 150-second days with unchanged first tribute; legacy saves retain 60-second days',()=>{
  const modernWorld=modern(),legacyWorld=legacy()
  assert.equal(roundDayLength(modernWorld),150)
  assert.equal(timeRemaining(modernWorld),600)
  assert.equal(roundDayLength(legacyWorld),60)
  assert.equal(timeRemaining(legacyWorld),240)
  assert.deepEqual(nextTribute(modernWorld),nextTribute(legacyWorld))
  modernWorld.stock[soilResource]=30
  advanceClock(modernWorld,599)
  assert.equal(currentDay(modernWorld),4)
  assert.equal(modernWorld.tribute,0)
  assert.equal(advanceClock(modernWorld,1),true)
  assert.equal(currentDay(modernWorld),5)
  assert.equal(modernWorld.tribute,1)
  assert.equal(modernWorld.stock[soilResource],0)
  legacyWorld.time=239
  assert.equal(advanceClock(legacyWorld,1),false)
  assert.equal(legacyWorld.tributeFailure?.day,5)
  assert.equal(legacyWorld.time,240)
})

test('day-8 new tribute requires iron ore not ingots and does not change later quotas',()=>{
  const world=modern(),old=legacy()
  world.tribute=old.tribute=1
  world.time=1049
  world.stock[soilResource]=50
  world.ingots[1]=5
  assert.equal(payTribute(world),false)
  assert.deepEqual(tributeReport(world).resources,[
    {name:'흙',required:50,available:50,missing:0},
    {name:'철광석',required:5,available:0,missing:5},
  ])
  assert.equal(tributeRequirementText(tributeReport(world)),'흙 50 · 철광석 5')
  old.stock[soilResource]=50
  old.stock[1]=5
  assert.equal(payTribute(old),false)
  assert.equal(tributeReport(old).resources[1].name,'철괴')
  assert.equal(tributeRequirementText(tributeReport(old)),'흙 50 · 철괴 5')
  old.ingots[1]=5
  assert.equal(payTribute(old),true)
  assert.equal(old.stock[1],5)

  world.stock[1]=7
  assert.equal(advanceClock(world,1),true)
  assert.equal(currentDay(world),8)
  assert.equal(world.tribute,2)
  assert.equal(world.stock[1],2)
  assert.equal(world.stock[soilResource],0)
  assert.equal(world.ingots[1],5)
  assert.deepEqual(nextTribute(world),{day:11,soil:0,ingots:[0,10,5]})
  assert.deepEqual(nextTribute(world),nextTribute(old))
})

test('one-day warning is persistent per due stage, reflects live inventory, and reconstructs after saves',()=>{
  const world=modern()
  world.time=449.95
  world.stock[soilResource]=27
  assert.equal(tributeWarning(world),null)
  // Simulates arrival after a large slice at a higher speed, not a real-time timer.
  advanceClock(world,.2)
  assert.deepEqual(tributeWarning(world),{day:5,resources:[{name:'흙',required:30,available:27,missing:3}]})
  world.stock[soilResource]=30
  assert.equal(tributeWarning(world)?.resources[0].missing,0)
  let raw=''
  const storage={getItem:()=>raw,setItem:(_:string,value:string)=>{raw=value}}
  writeRound(storage,world)
  const loaded=readGame(storage).world!
  assert.equal(loaded.rulesVersion,2)
  assert.deepEqual(tributeWarning(loaded),tributeWarning(world))
  assert.equal(payTribute(loaded),true)
  assert.equal(tributeWarning(loaded),null)
  loaded.time=900
  loaded.stock[soilResource]=48
  loaded.stock[1]=3
  assert.deepEqual(tributeWarning(loaded),{day:8,resources:[
    {name:'흙',required:50,available:48,missing:2},
    {name:'철광석',required:5,available:3,missing:2},
  ]})
  assert.equal(advanceClock(loaded,150),false)
  assert.equal(tributeWarning(loaded),null)
  assert.equal(loaded.tributeFailure?.resources[1].name,'철광석')
  assert.equal(loaded.tributeFailure?.resources[1].missing,2)
})

test('one-day popup is acknowledged only for its current deadline and does not reappear after reload',()=>{
  const world=modern()
  world.time=449.99
  assert.equal(showTributePopup(world,tributeWarning(world)),false)
  assert.equal(acknowledgeTributePopup(world),false)
  advanceClock(world,.04)
  assert.equal(showTributePopup(world,tributeWarning(world)),true)
  assert.equal(acknowledgeTributePopup(world),true)
  assert.equal(acknowledgeTributePopup(world),false)
  const loaded=readGame({getItem:()=>JSON.stringify(world)}).world!
  assert.equal(showTributePopup(loaded,tributeWarning(loaded)),false)
  loaded.stock[soilResource]=30
  assert.ok(payTribute(loaded))
  loaded.time=900
  assert.equal(showTributePopup(loaded,tributeWarning(loaded)),true)
  assert.equal(tributeWarning(loaded)?.day,8)
  assert.equal(tributeWarning(loaded)?.resources[1].missing,5)
})
