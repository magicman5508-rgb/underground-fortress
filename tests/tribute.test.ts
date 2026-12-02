import test from 'node:test'
import assert from 'node:assert/strict'
import {backupKey,readBackup,readGame,writeRound} from '../src/save.ts'
import {advanceClock,currentDay,dayLength,payTribute,tributeReport} from '../src/expedition.ts'
import {cellCenter,createWorld,depot,idAt,soilResource,surface,terrainFor,tick} from '../src/world.ts'

const fixture=()=>createWorld(()=>.23)
const firstDeadline=4*dayLength

test('all 30 warehouse soil units are auto-paid on day 5 exactly once',()=>{
  const world=fixture()
  world.stock[soilResource]=30
  world.time=firstDeadline-.05
  tick(world,.05)
  assert.equal(world.over,false)
  assert.equal(world.time,firstDeadline)
  assert.equal(currentDay(world),5)
  assert.equal(world.tribute,1)
  assert.equal(world.stock[soilResource],0)
  assert.deepEqual(world.relics,[0])
  tick(world,.05)
  assert.equal(world.tribute,1)
  assert.equal(world.stock[soilResource],0)
})

test('manual payment is never charged again at the old deadline',()=>{
  const world=fixture()
  world.stock[soilResource]=31
  world.time=firstDeadline-.05
  assert.equal(payTribute(world),true)
  tick(world,.06)
  assert.equal(world.over,false)
  assert.equal(world.tribute,1)
  assert.equal(world.stock[soilResource],1)
})

test('a hauler unloading on the exact deadline completes the required warehouse stock',()=>{
  const world=fixture(), terrain=terrainFor(world)
  const worker=world.workers.find(candidate=>candidate.team===4)!
  worker.at=terrain.id(cellCenter(idAt(11,surface)))
  worker.next=terrain.id(cellCenter(depot))
  worker.step=.99
  worker.load={type:soilResource,count:1}
  world.time=firstDeadline-.05
  world.stock[soilResource]=29
  tick(world,.05)
  assert.equal(worker.load,null)
  assert.equal(world.over,false)
  assert.equal(world.tribute,1)
  assert.equal(world.stock[soilResource],0)
})

test('missed mixed tribute freezes a per-resource report and neither debits nor counts undelivered supply',()=>{
  const world=fixture()
  world.tribute=1
  world.time=7*dayLength-.05
  world.stock[soilResource]=48
  world.stock[1]=13 // Ore doesn't count as a smelted ingot.
  world.ingots[1]=4
  world.cells[idAt(19,6)].pile[soilResource]=10
  const holder=world.workers.find(candidate=>candidate.team===4)!
  holder.at=terrainFor(world).id(cellCenter(idAt(11,surface)))
  holder.load={type:soilResource,count:6}
  tick(world,.05)
  assert.equal(world.over,true)
  assert.equal(currentDay(world),8)
  assert.deepEqual(world.tributeFailure,{day:8,resources:[
    {name:'흙',required:50,available:48,missing:2},
    {name:'철괴',required:5,available:4,missing:1},
  ]})
  assert.equal(world.stock[soilResource],48)
  assert.equal(world.ingots[1],4)
  assert.equal(payTribute(world),false)
  const entries=new Map<string,string>()
  const storage={getItem:(key:string)=>entries.get(key)??null,setItem:(key:string,value:string)=>{entries.set(key,value)}}
  writeRound(storage,world);writeRound(storage,world,backupKey)
  assert.deepEqual(readGame(storage).world?.tributeFailure,world.tributeFailure)
  assert.deepEqual(readBackup(storage)?.tributeFailure,world.tributeFailure)
  world.stock[soilResource]=80
  assert.equal(world.tributeFailure?.resources[0].available,48)
  assert.equal(world.tributeFailure?.resources[0].missing,2)
})

test('legacy finished saves retain their known stock without making up a failure snapshot or reopening',()=>{
  const world=fixture()
  world.time=firstDeadline
  world.over=true
  world.stock[soilResource]=30
  const stored=JSON.stringify(world)
  const loaded=readGame({getItem:()=>stored}).world!
  assert.equal(loaded.tributeFailure,undefined)
  assert.deepEqual(tributeReport(loaded),{day:5,resources:[{name:'흙',required:30,available:30,missing:0}]})
  assert.equal(advanceClock(loaded,.05),false)
  assert.equal(loaded.tribute,0)
})
