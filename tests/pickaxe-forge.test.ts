import test from 'node:test'
import assert from 'node:assert/strict'
import {craft} from '../src/expedition.ts'
import {advanceSmelting,forgeHaulInputs,forgeMapActivity,queueLimit,queueSmelting,queueStone} from '../src/facilities.ts'
import {readGame} from '../src/save.ts'
import {createWorld,idAt,soilResource} from '../src/world.ts'

test('pickaxe orders share the saved FIFO with ingot and stone without combining colliding material types',()=>{
  const world=createWorld(()=>.35,2)
  world.forge={anchor:idAt(22,5),progress:25,queue:[],work:0}
  world.stock[4]=6
  world.stock[1]=10
  world.stock[3]=10
  world.stock[soilResource]=50
  world.ingots[1]=6
  assert.ok(craft(world,0,()=>.3))
  assert.ok(queueStone(world,1))
  assert.ok(craft(world,1,()=>.2))
  assert.ok(queueSmelting(world,1,1))
  assert.deepEqual(world.forge.queue.map(o=>[o.type,o.count,!!o.pickaxe]),[[4,1,true],[4,1,false],[1,1,true],[1,1,false]])
  assert.deepEqual(forgeHaulInputs(world.forge.queue[0]),{resource:4,units:4})
  assert.deepEqual(forgeHaulInputs(world.forge.queue[2]),{resource:1,units:2})
  assert.equal(world.pickaxes.length,0)
  const expected=world.forge.queue.flatMap(o=>o.pickaxe?[o.pickaxe]:[])
  const loaded=readGame({getItem:()=>JSON.stringify(world)}).world!
  assert.equal(forgeMapActivity(loaded)?.material,0)
  advanceSmelting(loaded,15)
  assert.equal(loaded.pickaxes.length,1)
  assert.equal(loaded.stock[4],2)
  advanceSmelting(loaded,45)
  assert.deepEqual(loaded.pickaxes,expected)
  assert.equal(loaded.stock[4],3)
  assert.equal(loaded.ingots[1],5)
  assert.equal(loaded.forge?.queue.length,0)
})

test('full queue rejects pickaxe crafting without charging or consuming randomness',()=>{
  const world=createWorld(()=>.35,2)
  world.forge={anchor:idAt(22,5),progress:25,queue:[{type:1,count:queueLimit}],work:0}
  world.stock[4]=9
  assert.equal(craft(world,0,()=>{throw Error('must not roll')}),false)
  assert.equal(world.stock[4],9)
})
