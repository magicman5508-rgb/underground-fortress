import test from 'node:test'
import assert from 'node:assert/strict'
import {createCampaignWorld,soilResource} from '../src/world.ts'
import {earlyTributeTickets,advanceClock,payTribute,timeRemaining} from '../src/expedition.ts'
import {appoint,drawCards,newOfficer,recruitToRoster,reserveCount,officerLimit,dismiss,storePendingCards} from '../src/organization.ts'
import {readGame,saveKey} from '../src/save.ts'

const load=(w:ReturnType<typeof createCampaignWorld>)=>readGame({getItem:key=>key===saveKey?JSON.stringify(w):null}).world!
test('successful early tribute awards one saved ticket per full minute, not per payment attempt',()=>{
  const w=createCampaignWorld()
  w.time=timeRemaining(w)-150
  assert.equal(earlyTributeTickets(w),2)
  assert.equal(payTribute(w),false)
  assert.equal(w.recruitTickets,undefined)
  w.stock[soilResource]=30
  assert.equal(payTribute(w),true)
  assert.equal(w.recruitTickets,2)
  assert.equal(payTribute(w),false)
  assert.equal(load(w).recruitTickets,2)
})
test('a deadline payment awards no tickets even across a large clock step',()=>{
  for(const step of [1,2,4]){
    const w=createCampaignWorld()
    w.time=timeRemaining(w)-.25
    w.stock[soilResource]=30
    w.recruitTickets=3
    assert.equal(advanceClock(w,step),true)
    assert.equal(w.tribute,1)
    assert.equal(w.recruitTickets,3)
  }
})
test('minutes are rounded down, including either side of the first ticket boundary',()=>{
  for(const [seconds,tickets] of [[59.99,0],[60,1],[119.99,1],[120,2]]){
    const w=createCampaignWorld()
    w.tutorial='skipped' // Isolate time-based rewards from the separate first-draw tutorial ticket.
    w.stock[soilResource]=30
    w.time=timeRemaining(w)-seconds
    assert.equal(payTribute(w),true)
    assert.equal(w.recruitTickets??0,tickets)
  }
})
test('draws go straight to the reserve with the chosen currency only; old officers and save are preserved',()=>{
  const w=createCampaignWorld()
  const leader=w.officers[0]
  w.recruitTickets=5;w.ingots=[9,9,9]
  const batch=recruitToRoster(w,5,'tickets',()=>.99995)!
  assert.equal(batch.length,5)
  assert.equal(w.recruitTickets,0)
  assert.deepEqual(w.ingots,[9,9,9])
  assert.ok(batch.every(card=>card.position===null&&card.profile.rarity===4&&card.profile.perks.length===5))
  assert.equal(load(w).officers.length,6)
  assert.equal(w.officers[0],leader)
  assert.equal(recruitToRoster(w,1,'tickets'),null)
  assert.ok(recruitToRoster(w,1,'ingots',()=>0))
  assert.deepEqual(w.ingots,[8,8,8])
  assert.deepEqual(w.cards,[])
})
test('300-person capacity refuses oversized batches; appointment and dismissal are counted correctly',()=>{
  const w=createCampaignWorld()
  for(let i=0;i<officerLimit-2;i++)newOfficer(w,'직책자 '+i,structuredClone(w.officers[0].profile))
  w.recruitTickets=10
  const serial=w.serial
  assert.equal(recruitToRoster(w,5,'tickets',()=>assert.fail('An invalid draw must not roll')),null)
  assert.equal(w.recruitTickets,10)
  assert.equal(w.serial,serial)
  const [officer]=recruitToRoster(w,1,'tickets')!
  assert.equal(reserveCount(w),officerLimit-1)
  assert.equal(recruitToRoster(w,1,'tickets'),null)
  assert.ok(appoint(w,officer,'leader'))
  assert.equal(reserveCount(w),officerLimit-1,'replacing an officer keeps the displaced officer')
  assert.ok(appoint(w,w.officers.find(o=>o.position===null)!,`part:${w.parts[0].id}`))
  assert.equal(recruitToRoster(w,1,'tickets'),null)
  assert.ok(dismiss(w,w.officers.find(o=>o.position===null)!))
  assert.ok(recruitToRoster(w,1,'tickets'))
  assert.equal(w.officers.length,300)
})
test('pending paid draws from old saves can be stored in one step with no second charge',()=>{
  const w=createCampaignWorld()
  w.ingots=[6,6,6]
  assert.ok(drawCards(w,5,()=>.2))
  const old=load(w)
  assert.equal(recruitToRoster(old,1,'ingots'),null)
  assert.ok(storePendingCards(old))
  assert.equal(reserveCount(old),5)
  assert.equal(old.cards.length,0)
  assert.deepEqual(old.ingots,[1,1,1])
})
