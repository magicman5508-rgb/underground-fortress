import test from 'node:test'
import assert from 'node:assert/strict'
import {resourceArt} from '../src/resource-art.ts'
import {resources} from '../src/world.ts'

test('all inventory materials have their own layered art, in stock order',()=>{
  assert.equal(resourceArt.length,resources.length)
  assert.deepEqual(resources,['금광석','철광석','구리광석','석탄','석재','꿈의 광물','흙'])
  assert.equal(new Set(resourceArt.map(layers=>layers[0][0])).size,resources.length)
  for(const layers of resourceArt){
    assert(layers.length>=6)
    assert(layers.every(([path,fill])=>path.startsWith('M')||path.startsWith('m'))&&layers.every(([,fill])=>/^#[0-9a-f]{6}$/.test(fill)))
  }
})
