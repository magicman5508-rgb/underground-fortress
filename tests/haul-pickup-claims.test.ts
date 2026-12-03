import test from 'node:test'
import assert from 'node:assert/strict'
import {addWorker,cellCenter,createWorld,depot,idAt,storageCaps,terrainFor,tick} from '../src/world.ts'
import {teamActivity,workerWaiting} from '../src/team-activity.ts'

function fixture(){
  const world=createWorld(()=>.35)
  const first=world.workers[2]
  world.workers=[first]
  const second=addWorker(world,first.team)
  const third=addWorker(world,first.team)
  const terrain=terrainFor(world)
  const center=cellCenter(depot)
  const at=(dx:number)=>terrain.id({x:center.x+dx,y:center.y})
  const pile=world.cells[idAt(14,5)]
  pile.site=at(60)
  return {world,first,second,third,at,pile}
}

test('one iron load dispatches only one hauler and others use a distinct available pile',()=>{
  const {world,first,second,third,at,pile}=fixture()
  const other=world.cells[idAt(10,5)]
  other.site=at(-48)
  other.pile[4]=6
  pile.pile[1]=6
  world.teams[1].haulPriority=1
  tick(world,.05)
  assert.equal(first.next,at(6))
  assert.equal(second.next,at(-6))
  assert.equal(third.next,null)
  assert.equal(third.status,'수거 예약 대기')
  assert.equal(workerWaiting(third),true)
  assert.match(teamActivity(world).find(team=>team.id===third.team)?.status??'',/수거 예약 대기/)
  assert.equal(pile.pile[1],6)
  for(let i=0;i<100;i++)tick(world,.05)
  assert.equal(world.stock[1],6)
  assert.equal(world.stock[4],6)
  assert.equal(pile.pile[1],0)
  assert.equal(other.pile[4],0)
})

test('multiple loads at one spot can be reserved without more than the quantity available leaving the pile',()=>{
  const {world,first,second,third,at,pile}=fixture()
  pile.pile[1]=12
  tick(world,.05)
  assert.equal(first.next,at(6))
  assert.equal(second.next,at(6))
  assert.equal(third.next,null)
  for(let i=0;i<100;i++)tick(world,.05)
  assert.equal(world.stock[1],12)
  assert.equal(pile.pile[1],0)
})

test('a claim releases when a worker changes teams and when storage fills, then picking resumes after space opens',()=>{
  const {world,first,second,third,at,pile}=fixture()
  pile.pile[1]=6
  tick(world,.05)
  assert.equal(first.next,at(6))
  first.team=null
  tick(world,.05)
  assert.equal(second.next,at(6))
  world.stock[1]=storageCaps[1]
  tick(world,.05)
  assert.equal(third.next,null)
  assert.equal(third.status,'창고 부족 · 입고 대기')
  assert.equal(pile.pile[1],6)
  world.stock[1]-=6
  for(let i=0;i<100;i++)tick(world,.05)
  assert.equal(world.stock[1],storageCaps[1])
  assert.equal(pile.pile[1],0)
})

test('changing manual priority releases the in-flight claim and routes the worker to the new type',()=>{
  const {world,first,at,pile}=fixture()
  world.workers=[first]
  pile.pile[1]=6
  tick(world,.05)
  assert.equal(first.next,at(6))
  const stone=world.cells[idAt(10,5)]
  stone.site=at(-48)
  stone.pile[4]=6
  world.teams[1].haulPriority=4
  tick(world,.05)
  assert.equal(first.next,at(0))
  assert.equal(pile.pile[1],6)
})
