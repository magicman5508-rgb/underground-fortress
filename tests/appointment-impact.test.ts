import test from 'node:test'
import assert from 'node:assert/strict'
import {coreOption} from '../src/recruit.ts'
import {createCampaignWorld} from '../src/world.ts'
import {appoint,appointmentImpact,efficiency,newOfficer,officerAt,samples,teamJob} from '../src/organization.ts'

test('chart appointment previews a vacancy without changing officers or world state',()=>{
  const w=createCampaignWorld(),team=w.teams.find(t=>teamJob(w,t)==='iron')!
  const officer=newOfficer(w,'후보',{...structuredClone(w.officers[0].profile),perks:[{id:17,value:40}]})
  const slot=`part:${team.part}` as const
  const before=JSON.stringify(w)
  const effects=appointmentImpact(w,officer,slot)!
  assert.ok(effects.length>0)
  assert.equal(JSON.stringify(w),before)
  assert.equal(officerAt(w,slot),undefined)
  assert.ok(appoint(w,officer,slot))
  for(const effect of effects){
    const context=samples.find(x=>x.label===effect.label)!.context
    assert.equal(effect.after,efficiency(w,team.id,context))
    assert.ok(effect.after>effect.before)
  }
})

test('moving between occupied jobs previews both affected teams, including decreases, and protects locks',()=>{
  const w=createCampaignWorld()
  const [first,second]=w.teams.filter(t=>['iron','dig'].includes(teamJob(w,t)??'')).sort((a,b)=>a.id-b.id)
  const slot1=`part:${first.part}` as const,slot2=`part:${second.part}` as const
  const candidate=newOfficer(w,'후보',{...structuredClone(w.officers[0].profile),perks:[{id:coreOption.dig,value:30},{id:17,value:30}]})
  const incumbent=newOfficer(w,'재임',{...structuredClone(w.officers[0].profile),perks:[]})
  assert.ok(appoint(w,candidate,slot1))
  assert.ok(appoint(w,incumbent,slot2))
  incumbent.locked=true
  assert.equal(appointmentImpact(w,candidate,slot2),null)
  assert.equal(appointmentImpact(w,candidate,slot1),null)
  incumbent.locked=false
  const preview=appointmentImpact(w,candidate,slot2)!
  assert.ok(preview.some(row=>row.team.id===first.id&&row.delta<0))
  assert.ok(preview.some(row=>row.team.id===second.id&&row.delta>0))
  assert.equal(incumbent.position,slot2)
  assert.ok(appoint(w,candidate,slot2))
  assert.equal(incumbent.position,slot1)
  for(const row of preview)assert.equal(row.after,efficiency(w,row.team.id,samples.find(x=>x.label===row.label)!.context))
})
