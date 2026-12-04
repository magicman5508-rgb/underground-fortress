import assert from 'node:assert/strict'
import test from 'node:test'
import {applyAutoAppointment,planAutoAppointment,previewAutoAppointment} from '../src/auto-appointment.ts'
import {earlyTributeTickets,payTribute,timeRemaining} from '../src/expedition.ts'
import {positions,recruitToRoster} from '../src/organization.ts'
import {readGame} from '../src/save.ts'
import {ensureOfficerTutorialTicket,officerTutorialStep,tutorialOfficerId} from '../src/tutorial-officer.ts'
import {createCampaignWorld,createWorld,soilResource,type World} from '../src/world.ts'

const loaded=(world:World)=>readGame({getItem:()=>JSON.stringify(world)}).world!
const payFirst=(world:World,early=false)=>{
  if(!early)world.time+=timeRemaining(world)
  world.stock[soilResource]=30
  assert.equal(payTribute(world),true)
}

test('only a compatible first tribute opens the officer steps and never duplicates early or existing tickets',()=>{
  const early=createCampaignWorld(()=>.35)
  early.recruitTickets=2
  const expected=2+earlyTributeTickets(early)
  assert.ok(expected>2)
  payFirst(early,true)
  assert.equal(early.recruitTickets,expected)
  assert.equal(officerTutorialStep(early),'officer-draw')
  assert.equal(ensureOfficerTutorialTicket(early),false)
  const regular=createCampaignWorld(()=>.35)
  regular.recruitTickets=3
  payFirst(regular)
  assert.equal(regular.recruitTickets,3)
  const legacy=createWorld(()=>.35,2,true)
  payFirst(legacy)
  assert.equal(legacy.recruitTickets??0,0)
  assert.equal(officerTutorialStep(legacy),undefined)
})

test('deadline tutorial ticket is once per round and never granted while skipped',()=>{
  const w=createCampaignWorld(()=>.35)
  w.tutorial='done' // Prior first-tribute check is not the global skip.
  payFirst(w)
  assert.equal(w.recruitTickets,1)
  assert.equal(officerTutorialStep(w),'officer-draw')
  const restored=loaded(w)
  restored.recruitTickets=0
  assert.equal(ensureOfficerTutorialTicket(restored),false)
  assert.equal(restored.recruitTickets,0)

  const skipped=createCampaignWorld(()=>.35)
  skipped.tutorial='skipped'
  payFirst(skipped)
  assert.equal(skipped.recruitTickets??0,0)
  assert.equal(officerTutorialStep(skipped),undefined)
  const replay=loaded(skipped)
  delete replay.tutorial
  assert.equal(ensureOfficerTutorialTicket(replay),true)
  assert.equal(ensureOfficerTutorialTicket(replay),false)
  assert.equal(replay.recruitTickets,1)
})

test('real one-card recruitment persists the candidate ID and confirms preview before filling any seat',()=>{
  const w=createCampaignWorld(()=>.35)
  payFirst(w)
  const [newOfficer]=recruitToRoster(w,1,'tickets',()=>0)!
  assert.equal(w.recruitTickets,0)
  assert.equal(w.officers.find(o=>o.id===newOfficer.id)?.position,null)
  assert.equal(officerTutorialStep(w),'officer-appoint')
  assert.equal(officerTutorialStep(loaded(w)),'officer-appoint')

  // A fair low roll must not change recruitment probabilities or manufacture benefits.
  assert.ok(newOfficer.profile.perks.every(p=>p.value===0))
  const resumed=loaded(w), id=tutorialOfficerId(resumed)!
  const locked=resumed.officers[0]
  locked.locked=true
  assert.equal(locked.position,'leader')
  assert.ok(!planAutoAppointment(resumed).some(row=>row.officerId===id))
  const plan=planAutoAppointment(resumed,id)
  const proposed=plan.find(row=>row.officerId===id)?.position
  assert.ok(proposed&&positions(resumed).some(slot=>slot.id===proposed))
  const preview=previewAutoAppointment(resumed,plan)!
  assert.equal(resumed.officers.find(o=>o.id===id)?.position,null)
  assert.equal(preview.officers.find(o=>o.id===id)?.position,proposed)
  assert.equal(applyAutoAppointment(resumed,plan,id),true)
  assert.equal(resumed.officers.find(o=>o.id===id)?.position,proposed)
  assert.equal(locked.position,'leader')
  assert.equal(officerTutorialStep(loaded(resumed)),undefined)
})

test('a batch of five does not complete the one-card guided draw',()=>{
  const w=createCampaignWorld(()=>.35)
  payFirst(w,true)
  assert.ok(recruitToRoster(w,5,'tickets',()=>.2))
  assert.equal(officerTutorialStep(w),'officer-draw')
})
