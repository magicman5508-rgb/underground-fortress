import assert from 'node:assert/strict'
import test from 'node:test'
import {nextTribute,upcomingTributePreview} from '../src/expedition.ts'

test('next tribute uses the right recipe without moving the current stage',()=>{
  const round={tribute:0,rulesVersion:2 as const}
  assert.equal(nextTribute(round).day,5)
  assert.deepEqual(upcomingTributePreview(round),{day:8,resources:[
    {name:'흙',index:6,ingot:false,required:50},{name:'철광석',index:1,ingot:false,required:5},
  ]})
  assert.equal(round.tribute,0)
  round.tribute++
  assert.deepEqual(upcomingTributePreview(round),{day:11,resources:[
    {name:'철괴',index:1,ingot:true,required:10},{name:'구리괴',index:2,ingot:true,required:5},
  ]})
  assert.equal(upcomingTributePreview({tribute:5,rulesVersion:2}).day,23)
  assert.equal(upcomingTributePreview({tribute:5,rulesVersion:2}).resources[0].required,7)
  assert.equal(upcomingTributePreview({tribute:0}).resources.at(-1)?.name,'철괴')
})
