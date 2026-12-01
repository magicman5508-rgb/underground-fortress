import test from 'node:test'
import assert from 'node:assert/strict'
import {addOrder,createWorld,hire,idAt,neighbors,origin,segment,tick} from '../src/world.ts'

test('confirmed tunnel is excavated over time and only a hauler can deposit ore',()=>{
  const world=createWorld()
  const target=idAt(23,8)
  const path=[origin,...segment(origin,target)]
  assert.equal(addOrder(world,[idAt(63,25)],'all'),false)
  assert.equal(addOrder(world,path,'t3'),true)
  assert.equal(world.cells[target].open,false)
  const hauler=world.workers[2]
  hauler.team=null
  const advance=(ticks:number)=>{
    for(let i=0;i<ticks;i++){
      tick(world,.05)
      for(const worker of world.workers){
        assert.ok(world.cells[worker.at].open)
        if(worker.next!==null){
          assert.ok(world.cells[worker.next].open)
          assert.ok(neighbors(worker.at).includes(worker.next))
        }
      }
    }
  }
  advance(1)
  assert.equal(world.cells[target].open,false)
  advance(1800)
  assert.equal(world.cells[target].reserve,0)
  assert.ok(world.cells[target].pile[2]>0)
  assert.equal(world.stock[2],0)
  hauler.team=4
  advance(2400)
  assert.ok(world.stock[2]>0)
  assert.equal(world.cells[target].pile[2],0)
  assert.ok(world.stock[4]>=2)
  assert.equal(hire(world),true)
  assert.equal(world.coins,95)
  assert.equal(world.workers.at(-1)?.team,null)
})

test('a personal order remains restricted to its selected miner',()=>{
  const world=createWorld()
  const target=idAt(19,7)
  const worker=world.workers[1]
  assert.equal(addOrder(world,[target],'w'+worker.id),true)
  worker.team=null
  for(let i=0;i<300;i++)tick(world,.05)
  assert.equal(world.cells[target].open,false)
  worker.team=3
  for(let i=0;i<300;i++)tick(world,.05)
  assert.equal(world.cells[target].open,true)
})
