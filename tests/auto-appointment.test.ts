import assert from 'node:assert/strict'
import test from 'node:test'
import {applyAutoAppointment,autoAppointmentEffects,planAutoAppointment,previewAutoAppointment} from '../src/auto-appointment.ts'
import {newOfficer,officerAt,type Job} from '../src/organization.ts'
import {coreOption, type Profile} from '../src/recruit.ts'
import {createCampaignWorld} from '../src/world.ts'

const profile=(id:number,value:number):Profile=>({rarity:0,perks:[{id,value}],traits:[],slot:null,attempts:0,pending:null})
const setup=()=>createCampaignWorld(()=>.23)

test('auto appointment matches different specialists to existing vacancies and preserves incumbents and locks',()=>{
  const world=setup(),founder=world.officers[0]
  const dig=newOfficer(world,'굴착',profile(coreOption.dig,60))
  const iron=newOfficer(world,'철광',profile(17,61))
  const haul=newOfficer(world,'힘',profile(coreOption.haul,55))
  const sealed=newOfficer(world,'잠긴직책자',profile(coreOption.leadership,70),true)
  const old=JSON.stringify(world.officers)
  const plan=planAutoAppointment(world)
  assert.equal(JSON.stringify(world.officers),old)
  assert.equal(plan.length,3)
  assert.equal(new Set(plan.map(x=>x.position)).size,3)
  assert.equal(plan.some(x=>x.position==='leader'||x.officerId===sealed.id),false)
  for(const [person,job] of [[dig,'dig'],[iron,'iron'],[haul,'haul']] as const satisfies readonly (readonly [typeof dig,Job])[]){
    const position='team:'+world.teams.find(team=>team.job===job)?.id
    assert.equal(plan.find(a=>a.officerId===person.id)?.position,position)
  }
  const preview=previewAutoAppointment(world,plan)!
  const effects=autoAppointmentEffects(world,preview)
  assert(effects.some(e=>e.context.kind==='dig'&&e.delta>0))
  assert(effects.some(e=>e.context.kind==='mine'&&e.delta>0))
  assert(effects.some(e=>e.load&&e.after>e.before))
  assert.equal(applyAutoAppointment(world,plan),true)
  assert.equal(officerAt(world,'leader'),founder)
  assert.equal(sealed.position,null)
  assert.deepEqual(world.officers,preview.officers)
  assert.equal(applyAutoAppointment(world,plan),false)
})

test('an outdated or conflicting appointment plan does not seat anyone',()=>{
  const world=setup()
  const dig=newOfficer(world,'굴착',profile(coreOption.dig,60))
  const iron=newOfficer(world,'철광',profile(17,61))
  const plan=planAutoAppointment(world)
  assert.equal(plan.length,2)
  iron.locked=true
  assert.equal(previewAutoAppointment(world,plan),undefined)
  assert.equal(applyAutoAppointment(world,plan),false)
  assert.equal(dig.position,null)
  assert.equal(iron.position,null)
})

test('no effect does not fill a seat; a large roster still produces a distinct, valid plan',()=>{
  const world=setup()
  newOfficer(world,'효과 없음',profile(coreOption.dig,0))
  assert.deepEqual(planAutoAppointment(world),[])
  for(let i=0;i<298;i++)newOfficer(world,String(i),profile([coreOption.dig,coreOption.leadership,coreOption.walk,coreOption.haul][i%4],6+i%65))
  const plan=planAutoAppointment(world)
  assert(plan.length>3)
  assert.equal(plan.length,new Set(plan.map(x=>x.officerId)).size)
  assert(previewAutoAppointment(world,plan))
  world.over=true
  assert.deepEqual(planAutoAppointment(world),[])
})
