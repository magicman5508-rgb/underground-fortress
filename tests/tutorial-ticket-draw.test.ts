import assert from 'node:assert/strict'
import test from 'node:test'
import {firstTicketDrawHint} from '../src/tutorial-ticket-draw.ts'
import {createCampaignWorld} from '../src/world.ts'
import {officerLimit,recruitToRoster} from '../src/organization.ts'

test('first ticket guidance distinguishes the available count, payment source, and clear blockers',()=>{
  const ready={tickets:8,room:2,pending:false,usingTickets:true}
  const lesson=firstTicketDrawHint(ready)
  assert.equal(lesson.title,'보유 뽑기권 8장')
  assert.match(lesson.tip,/1장만.*주괴는 줄지/)
  assert.match(firstTicketDrawHint({...ready,usingTickets:false}).tip,/뽑기권 탭/)
  assert.match(firstTicketDrawHint({...ready,tickets:0}).tip,/다음 공물/)
  assert.match(firstTicketDrawHint({...ready,room:0}).title,/자리가 없어요/)
  assert.match(firstTicketDrawHint({...ready,pending:true}).title,/대기 중인 카드/)
})

test('drawing with one ticket debits exactly that ticket and no ingots; a full roster debits nothing',()=>{
  const w=createCampaignWorld(()=>.35)
  w.tribute=1
  w.officerTutorial={step:'draw',ticketEnsured:true}
  w.recruitTickets=8
  w.ingots=[2,3,4]
  assert.equal(recruitToRoster(w,1,'tickets',()=>.35)?.length,1)
  assert.equal(w.recruitTickets,7)
  assert.deepEqual(w.ingots,[2,3,4])
  assert.equal(w.officerTutorial?.step,'appoint')
  w.officers=Array.from({length:officerLimit},(_,i)=>({...w.officers[0],id:i+1}))
  assert.equal(recruitToRoster(w,1,'tickets',()=>.35),null)
  assert.equal(w.recruitTickets,7)
  assert.deepEqual(w.ingots,[2,3,4])
})
