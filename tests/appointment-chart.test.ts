import assert from 'node:assert/strict'
import test from 'node:test'
import {appointmentChartSeats} from '../src/appointment-chart.ts'
import {previewAutoAppointment} from '../src/auto-appointment.ts'
import {createCampaignWorld,createWorld} from '../src/world.ts'
import {appoint,newOfficer,type Officer,type Position} from '../src/organization.ts'

const recruit=(world:ReturnType<typeof createWorld>,name:string,position?:Position):Officer=>{
  const officer=newOfficer(world,name,structuredClone(world.officers[0].profile))
  if(position)assert.ok(appoint(world,officer,position))
  return officer
}

test('show the real boss and every part, marking the incoming slot and the vacated slot only',()=>{
  const w=createCampaignWorld(()=>.35)
  const leader=w.officers[0]
  const mover=recruit(w,'이동 담당','part:1')
  const locked=recruit(w,'고정 담당','part:3')
  locked.locked=true
  const preview=previewAutoAppointment(w,[{from:'part:1',position:'part:2',officerId:mover.id}])!
  const chart=appointmentChartSeats(w,preview)
  assert.equal(chart.leader.officer?.id,leader.id)
  assert.equal(chart.leader.changed,false)
  assert.deepEqual(chart.parts.map(row=>row.part.name),w.parts.map(part=>part.name))
  assert.deepEqual(chart.parts.filter(row=>row.changed).map(row=>[row.position,row.officer?.id]),
    [['part:1',undefined],['part:2',mover.id]])
  assert.deepEqual(chart.parts.find(row=>row.position==='part:3'),{part:w.parts[2],position:'part:3',officer:locked,changed:false})
  assert.equal(w.officers.find(o=>o.id===mover.id)?.position,'part:1')
})

test('changing old team-only officer slots never highlights the boss or a part',()=>{
  const w=createWorld(()=>.35,2)
  const member=recruit(w,'팀장 A','team:3')
  const preview=previewAutoAppointment(w,[{from:'team:3',position:'team:4',officerId:member.id}])!
  const chart=appointmentChartSeats(w,preview)
  assert.equal(chart.leader.changed,false)
  assert.ok(chart.parts.every(part=>!part.changed))
  assert.ok(chart.parts.every(part=>!part.position.startsWith('team:')))
})

test('a boss swap shows new names in both changed boxes',()=>{
  const w=createCampaignWorld(()=>.35)
  const old=w.officers[0]
  const incoming=recruit(w,'새 사장','part:1')
  const preview=previewAutoAppointment(w,[{from:'leader',position:'part:1',officerId:old.id},{from:'part:1',position:'leader',officerId:incoming.id}])!
  const chart=appointmentChartSeats(w,preview)
  assert.equal(chart.leader.changed,true)
  assert.equal(chart.leader.officer?.id,incoming.id)
  assert.deepEqual(chart.parts.filter(row=>row.changed).map(row=>[row.position,row.officer?.id]),[['part:1',old.id]])
})
