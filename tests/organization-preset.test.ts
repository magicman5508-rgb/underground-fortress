import assert from 'node:assert/strict'
import test from 'node:test'
import {addTeam,applyStarterRoster,planStarterRoster,teamSize} from '../src/organization.ts'
import {addMineOrder,createCampaignWorld,createWorld} from '../src/world.ts'

function older(){
  const w=createWorld(()=>.3,2,true,true)
  for(const [i,team] of [null,null,6,6,6,7,7,8].entries())w.workers[i].team=team
  w.housing.push({id:w.serial++,anchor:10,kind:0,progress:25})
  w.stock[4]=16
  return w
}

test('the old saved layout from the screenshot gets four specialists and two diggers for the current hiring price',()=>{
  const w=older(),before=structuredClone(w)
  assert.deepEqual(planStarterRoster(w),{ready:true,change:true,hire:1,cost:2})
  assert.deepEqual(w,before)
  assert.ok(applyStarterRoster(w))
  assert.deepEqual(w.teams.filter(t=>t.part===1).map(t=>[t.job,teamSize(w,t.id)]),[['iron',1],['coal',1],['copper',1],['gold',1]])
  assert.equal(teamSize(w,6),2)
  assert.equal(w.workers.length,9)
  assert.equal(w.stock[4],14)
  assert.deepEqual(w.workers.filter(v=>v.team===7||v.team===8),before.workers.filter(v=>v.team===7||v.team===8))
  assert.deepEqual(w.cells,before.cells)
  assert.deepEqual(w.veins,before.veins)
  assert.deepEqual(w.housing,before.housing)
  assert.deepEqual(w.officers,before.officers)
  assert.deepEqual(planStarterRoster(w),{ready:true,change:false,hire:0,cost:0})
  assert.equal(applyStarterRoster(w),false)
})

test('if the room or stone for necessary hiring is missing the preset is atomic',()=>{
  const w=older()
  w.stock[4]=0
  const before=structuredClone(w)
  assert.match(planStarterRoster(w).reason??'',/석재 2개/)
  assert.equal(applyStarterRoster(w),false)
  assert.deepEqual(w,before)
  w.housing=[]
  const full=structuredClone(w)
  assert.match(planStarterRoster(w).reason??'',/숙소 빈자리/)
  assert.equal(applyStarterRoster(w),false)
  assert.deepEqual(w,full)
})

test('new campaigns are already set up, old mixed-role saves are not rewritten',()=>{
  const w=createCampaignWorld(()=>.3)
  assert.deepEqual(planStarterRoster(w),{ready:true,change:false,hire:0,cost:0})
  const mixed=createWorld(()=>.3,2)
  const before=structuredClone(mixed)
  assert.equal(planStarterRoster(mixed).ready,false)
  assert.equal(applyStarterRoster(mixed),false)
  assert.deepEqual(mixed,before)
})

test('preserves a locked general-team leader and same-ID mine work by picking a compatible specialization',()=>{
  const w=older()
  const team=w.teams.find(t=>t.job==='mine')!
  w.workers[0].team=team.id
  const officer={...structuredClone(w.officers[0]),id:w.serial++,locked:true,position:`team:${team.id}` as const}
  w.officers.push(officer)
  const vein=w.veins.find(v=>v.ore===3)!
  vein.discovered=true
  assert.ok(addMineOrder(w,vein.id,'t'+team.id))
  const orders=structuredClone(w.orders)
  assert.ok(applyStarterRoster(w))
  assert.equal(team.job,'coal')
  assert.equal(w.officers[1],officer)
  assert.deepEqual(w.orders,orders)
  assert.equal(teamSize(w,team.id),1)
})

test('conflicting specialties and risky custom teams do not silently cancel any order',()=>{
  const w=older()
  const generic=w.teams.find(t=>t.job==='mine')!
  assert.ok(addTeam(w,1,'coal'))
  const vein=w.veins.find(v=>v.ore===3)!
  vein.discovered=true
  assert.ok(addMineOrder(w,vein.id,'t'+generic.id))
  const before=structuredClone(w)
  assert.equal(planStarterRoster(w).ready,false)
  assert.equal(applyStarterRoster(w),false)
  assert.deepEqual(w,before)
})
