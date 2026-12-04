import assert from 'node:assert/strict'
import test from 'node:test'
import {applyAutoAppointment,autoAppointmentEffects,planAutoAppointment,previewAutoAppointment} from '../src/auto-appointment.ts'
import {newOfficer,officerAt,positions,type Job} from '../src/organization.ts'
import {coreOption, type Profile} from '../src/recruit.ts'
import {createCampaignWorld} from '../src/world.ts'

const profile=(id:number,value:number):Profile=>({rarity:0,perks:[{id,value}],traits:[],slot:null,attempts:0,pending:null})
const setup=()=>createCampaignWorld(()=>.23)

test('auto appointment matches different specialists to existing vacancies and preserves locked incumbents and reserves',()=>{
  const world=setup(),founder=world.officers[0]
  founder.locked=true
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
    const position='part:'+world.teams.find(team=>team.job===job)?.part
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
  world.officers[0].locked=true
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
  world.officers[0].locked=true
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


test('full organization swaps mismatched incumbents and keeps tied and locked positions unchanged',()=>{
  const world=setup()
  world.officers[0].locked=true
  const digSeat='part:'+world.teams.find(t=>t.job==='dig')!.part as `part:${number}`
  const ironSeat='part:'+world.teams.find(t=>t.job==='iron')!.part as `part:${number}`
  for(const slot of positions(world).slice(1)){
    if(slot.id!==digSeat&&slot.id!==ironSeat)
      newOfficer(world,slot.name,profile(coreOption.walk,0),true).position=slot.id
  }
  const miner=newOfficer(world,'철 전문',profile(17,70)),digger=newOfficer(world,'굴착 전문',profile(coreOption.dig,70))
  miner.position=digSeat
  digger.position=ironSeat
  const plan=planAutoAppointment(world)
  assert.deepEqual(plan,[{officerId:miner.id,from:digSeat,position:ironSeat},{officerId:digger.id,from:ironSeat,position:digSeat}])
  const preview=previewAutoAppointment(world,plan)!
  assert(autoAppointmentEffects(world,preview).every(e=>e.delta>0))
  assert.equal(miner.position,digSeat)
  assert(applyAutoAppointment(world,plan))
  assert.equal(miner.position,ironSeat)
  const equal=newOfficer(world,'같은 철 전문',profile(17,70))
  assert.deepEqual(planAutoAppointment(world),[])
  assert.equal(equal.position,null)
})

test('a superior reserve replaces an incumbent without deleting the displaced officer',()=>{
  const world=setup()
  world.officers[0].locked=true
  const mine='part:'+world.teams.find(t=>t.job==='iron')!.part as `part:${number}`
  const old=newOfficer(world,'기존',profile(17,8))
  old.position=mine
  const stronger=newOfficer(world,'후보',profile(17,70))
  const plan=planAutoAppointment(world)
  assert.equal(plan.find(p=>p.officerId===stronger.id)?.position,mine)
  const preview=previewAutoAppointment(world,plan)!
  assert(autoAppointmentEffects(world,preview).some(e=>e.context.kind==='mine'&&e.delta>0))
  // Changing the candidate's perks after preview must not apply stale results.
  stronger.profile.perks[0].value=1
  assert(!applyAutoAppointment(world,plan))
  assert.equal(old.position,mine)
  stronger.profile.perks[0].value=70
  assert(applyAutoAppointment(world,plan))
  assert.equal(officerAt(world,mine),stronger)
  assert(world.officers.includes(old))
})
