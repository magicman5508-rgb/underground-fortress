import test from 'node:test'
import assert from 'node:assert/strict'
import {forgeQueueProgress,forgeQueueStatus} from '../src/forge-queue.ts'
import type {Forge} from '../src/facilities.ts'

const metrics={workers:1,onSite:1,couriers:1,inTransit:0,staffed:true,over:false}
const active:Forge={anchor:452,progress:25,queue:[{id:9,type:1,count:4,pending:3},{id:10,type:0,count:2,pending:2}],work:7.5}

test('forge status distinguishes working, no courier, inbound, no smelter, travel and end',()=>{
  const w=structuredClone(active)
  assert.equal(forgeQueueStatus(w,metrics),'제련 중')
  assert.equal(forgeQueueStatus(w,{...metrics,storageFull:true}),'주괴 보관 칸 가득 참')
  assert.equal(forgeQueueStatus(w,{...metrics,onSite:0}),'제련팀 도착 대기')
  assert.match(forgeQueueStatus(w,{...metrics,workers:0,onSite:0}),/^제련팀에 인부/)
  w.queue[0].pending=4
  assert.equal(forgeQueueStatus(w,metrics),'제련 자재 도착 대기')
  assert.equal(forgeQueueStatus(w,{...metrics,couriers:0,inTransit:1}),'제련 자재 도착 대기')
  assert.match(forgeQueueStatus(w,{...metrics,couriers:0}),/제련보급팀에 인부/)
  assert.equal(forgeQueueStatus(w,{...metrics,over:true}),'회차가 종료됐어요.')
  assert.equal(forgeQueueStatus({...w,queue:[]},metrics),'예약된 제련이 없어요.')
})
test('forge progress is for the next ingot, not fraction of the queued batch',()=>{
  assert.equal(forgeQueueProgress(7.5),50)
  assert.equal(forgeQueueProgress(0),0)
  assert.equal(forgeQueueProgress(14.99),99)
})
