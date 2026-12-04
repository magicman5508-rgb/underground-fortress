import test from 'node:test'
import assert from 'node:assert/strict'
import {createCampaignWorld} from '../src/world.ts'
import {appoint,bulkDismiss,newOfficer,optionActive,positions,profileEffect,recommendPosition,recruitToRoster,sortOfficers,teamJob,type WorkContext} from '../src/organization.ts'
import {coreOption,coreOptionIds,optionName,recruit,train} from '../src/recruit.ts'
import {readGame,saveKey} from '../src/save.ts'

const blank=()=>({...recruit(()=>0),perks:[]})
test('roster sorts without rewriting recruitment order and groups appointed officers by chart position',()=>{
  const w=createCampaignWorld()
  const recent=newOfficer(w,'가람 5',blank())
  const rare=newOfficer(w,'가람 2',{...blank(),rarity:3})
  const team=newOfficer(w,'파트장',blank())
  assert.ok(appoint(w,team,`part:${w.teams[0].part}`))
  assert.equal(sortOfficers(w,'assignment')[0].position,'leader')
  assert.equal(sortOfficers(w,'assignment')[1],team)
  assert.equal(sortOfficers(w,'rarity')[0],rare)
  assert.equal(sortOfficers(w,'newest')[0],team)
  assert.ok(sortOfficers(w,'name').indexOf(rare)<sortOfficers(w,'name').indexOf(recent))
  assert.deepEqual(w.officers.slice(1),[recent,rare,team])
})

test('batch removal never deletes appointed officers, locks, or equipment; rechecks after changes',()=>{
  const w=createCampaignWorld()
  const a=newOfficer(w,'예비',blank()), b=newOfficer(w,'잠금',blank()), c=newOfficer(w,'다른 예비',blank())
  const leader=w.officers[0],pickaxes=w.pickaxes
  b.locked=true
  assert.equal(bulkDismiss(w,[leader.id,a.id,a.id,b.id,999]),1)
  assert.deepEqual(w.officers,[leader,b,c])
  assert.equal(w.pickaxes,pickaxes)
  assert.ok(appoint(w,c,`part:${w.parts[0].id}`))
  assert.equal(bulkDismiss(w,[c.id]),0)
  c.position=null;w.over=true
  assert.equal(bulkDismiss(w,[c.id]),0)
})

test('recommended chart position uses actual team job and ignores unavailable seats and future options',()=>{
  const w=createCampaignWorld()
  const best=w.teams.find(t=>teamJob(w,t)==='iron')!
  const iron=newOfficer(w,'철',{...blank(),perks:[{id:17,value:40}]})
  const no=newOfficer(w,'농업',{...blank(),perks:[{id:46,value:40}]})
  assert.equal(recommendPosition(w,no),undefined)
  const rec=recommendPosition(w,iron)!
  assert.equal(rec.slot.id,`part:${best.part}`)
  const incumbent=newOfficer(w,'잠금 철',blank())
  assert.ok(appoint(w,incumbent,rec.slot.id))
  incumbent.locked=true
  assert.notEqual(recommendPosition(w,iron)?.slot.id,rec.slot.id)
  assert.ok(positions(w).some(slot=>slot.id===recommendPosition(w,iron)?.slot.id))
})

test('new cards and retraining use twelve live options, still with five unique rolls and saved IDs',()=>{
  const w=createCampaignWorld()
  w.recruitTickets=5
  const officers=recruitToRoster(w,5,'tickets',()=>.99995)!
  assert.equal(coreOptionIds.length,12)
  for(const item of officers){
    assert.equal(new Set(item.profile.perks.map(p=>p.id)).size,5)
    assert.ok(item.profile.perks.every(p=>coreOptionIds.includes(p.id)&&optionActive(p.id)))
  }
  const saved=readGame({getItem:key=>key===saveKey?JSON.stringify(w):null}).world!
  assert.deepEqual(saved.officers.map(o=>o.profile.perks),w.officers.map(o=>o.profile.perks))
  const old=recruit(()=>0),before=structuredClone(old.perks)
  w.stock[4]=12
  assert.ok(train(old,0,w,()=>0,true))
  assert.deepEqual(old.perks,before)
  assert.ok(coreOptionIds.includes(old.pending!.id))
  assert.equal(optionName(0),'평지 보행')
})

test('each compact ability applies to at least one live context, without changing old perk names',()=>{
  const contexts:WorkContext[]=[{kind:'move',loaded:true,direction:'slope'},{kind:'dig',depth:12},{kind:'mine',ore:1},{kind:'haul'},{kind:'build'},{kind:'smelt'}]
  for(const id of coreOptionIds){
    const profile={...blank(),perks:[{id,value:20}]}
    assert.ok(contexts.some(context=>profileEffect(profile,context)>0),optionName(id))
  }
  const lead={...blank(),perks:[{id:coreOption.leadership,value:20}]}
  assert.equal(profileEffect(lead,{kind:'move'}),0)
  assert.equal(profileEffect(lead,{kind:'dig'}),.2)
})

test('the CEO and part leads are the only allowed posts; saved team leads return to reserve without losing their cards',()=>{
  const w=createCampaignWorld(()=>.2)
  const chief=w.officers[0],team=w.teams[0],partSlot=`part:${team.part}` as const
  const former=newOfficer(w,'옛 팀장',{...blank(),perks:[{id:17,value:40}]},true)
  const part=newOfficer(w,'기존 파트장',blank())
  const banned=`team:${team.id}` as const
  assert(!appoint(w,former,banned))
  assert(appoint(w,part,partSlot))
  assert.equal(positions(w)[0].name,'사장')
  assert(positions(w).every(p=>!p.id.startsWith('team:')))
  // Simulate a pre-update save with a protected officer and an active team.
  former.position=banned
  const loaded=readGame({getItem:()=>JSON.stringify(w)}).world!
  const reserve=loaded.officers.find(o=>o.id===former.id)!
  assert.equal(reserve.position,null)
  assert.equal(reserve.locked,true)
  assert.deepEqual(reserve.profile,former.profile)
  assert.equal(loaded.officers.find(o=>o.id===chief.id)?.position,'leader')
  assert.equal(loaded.officers.find(o=>o.id===part.id)?.position,partSlot)
  assert.deepEqual(loaded.workers.map(p=>p.team),w.workers.map(p=>p.team))
  assert(!appoint(loaded,reserve,banned))
})
