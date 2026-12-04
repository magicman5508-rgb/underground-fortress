import assert from 'node:assert/strict'
import test from 'node:test'
import {activeBuildRates,activeDigRates,activeMiningRates,addMineOrder,addTunnel,cellCenter,createCampaignWorld,idAt,miningSite,orePileCapacity,oreProductionSeconds,setOrderPaused,terrainFor,tick,type World} from '../src/world.ts'
import {balanceOreReserves} from '../src/ore-ground.ts'
import {buildHousing,newOfficer,officerAt,teamJob} from '../src/organization.ts'
import {appointmentProduction,fieldBuildText,fieldDigText,miningRateText,secondsPerUnit,teamWalkingText,workMeasurement} from '../src/production-rates.ts'

function activeMine(){
  const w=structuredClone(createCampaignWorld(()=>.35))
  w.officers=[]
  w.cells.forEach(cell=>cell.vein=null)
  const anchor=idAt(19,8)
  w.cells[anchor].vein=0
  w.veins=[{id:0,ore:1,size:1,initial:0,remaining:0,discovered:false,anchor}]
  w.oreBaseline=[1]
  balanceOreReserves(w,terrainFor(w))
  assert.ok(addTunnel(w,[cellCenter(idAt(19,5)),cellCenter(idAt(19,12))],'t6'))
  for(let i=0;i<2000&&!w.veins[0].discovered;i++)tick(w,.05)
  assert.ok(w.veins[0].discovered)
  const team=w.teams.find(t=>teamJob(w,t)==='iron')!
  assert.ok(addMineOrder(w,0,`t${team.id}`))
  for(let i=0;i<300&&!activeMiningRates(w).length;i++)tick(w,.05)
  assert.equal(activeMiningRates(w).length,1)
  return {w,team}
}

test('live mining speed matches per-step work, and stops on paused orders and full piles',()=>{
  const {w}=activeMine(), [before]=activeMiningRates(w)
  assert.equal(before.perSecond,1/25)
  assert.equal(miningRateText([before]),'1개 / 25초')
  assert.equal(miningRateText([before,before]),'1개 / 12.5초')
  const old=before.worker.mining!.work
  tick(w,.05)
  assert.ok(Math.abs(before.worker.mining!.work-old-before.perSecond*oreProductionSeconds*.05)<1e-9)
  assert.ok(setOrderPaused(w,before.order,true))
  assert.deepEqual(activeMiningRates(w),[])
  assert.ok(setOrderPaused(w,before.order,false))
  tick(w,.05)
  const site=miningSite(before.worker)!
  for(const hauler of w.workers.filter(w=>w.team===7))hauler.team=null
  w.cells[site].pile[1]=orePileCapacity
  tick(w,.05)
  assert.equal(miningRateText(activeMiningRates(w)),'')
})

test('preview shows the actual current crew mining pace before/after without applying the appointment',()=>{
  const {w,team}=activeMine(), target=`part:${team.part}` as const
  const officer=newOfficer(w,'철 담당',{rarity:2,perks:[{id:17,value:30}],traits:[],slot:null,attempts:0,pending:null})
  const result=appointmentProduction(w,officer,target)
  assert.equal(result.length,1)
  assert.equal(result[0].before,'1개 / 25초')
  assert.equal(result[0].after,secondsPerUnit(25/1.09))
  assert.equal(result[0].assumption,'채굴 중 1명 기준')
  assert.equal(officer.position,null)
  assert.equal(officerAt(w,target),undefined)
})

test('ground movement, hauling-compatible movement, construction and neutral mining use distinct units',()=>{
  const w:World=createCampaignWorld()
  assert.equal(workMeasurement(w,{kind:'move',direction:'horizontal'},1),'3.61칸/초')
  assert.equal(workMeasurement(w,{kind:'move',direction:'vertical'},1),'2.06칸/초')
  assert.equal(workMeasurement(w,{kind:'mine',depth:14},1),'1개 / 25초')
  assert.equal(workMeasurement(w,{kind:'build'},1),'62.5초/소형')
  assert.equal(secondsPerUnit(Infinity),'')
})

test('construction reports remaining time from the actual builder count and world pace',()=>{
  const w=createCampaignWorld(()=>.35)
  w.officers=[];w.stock[6]=100;w.stock[4]=10
  const team=w.teams.find(t=>teamJob(w,t)==='build')!
  const anchor=idAt(25,5)
  assert.ok(buildHousing(w,anchor,0))
  for(let i=0;i<500&&!activeBuildRates(w).length;i++)tick(w,.05)
  const [reading]=activeBuildRates(w)
  assert.ok(reading)
  assert.ok(reading.remaining/reading.perSecond>20)
  assert.match(fieldBuildText(w,team.id)[0],/약 [\d.]+초 남음 · [12]명 작업/)
  const lead=newOfficer(w,'건설 담당',{rarity:2,perks:[{id:73,value:30}],traits:[],slot:null,attempts:0,pending:null})
  assert.ok(appointmentProduction(w,lead,`part:${team.part}`).some(row=>row.label==='숙소 · 완공까지'&&row.delta>0))
})

test('excavation reports active tunnel speed and walking uses real terrain and frame, not haul throughput',()=>{
  const w=createCampaignWorld(()=>.35)
  w.officers=[]
  const team=w.teams.find(t=>teamJob(w,t)==='haul')!
  const dig=w.teams.find(t=>teamJob(w,t)==='dig')!
  const hauler=w.workers.find(worker=>worker.team===team.id)!
  const terrain=terrainFor(w)
  hauler.at=terrain.id({x:700,y:202})
  hauler.next=terrain.id({x:706,y:202})
  assert.equal(teamWalkingText(w,team.id),'이동 평균 3.61칸/초')
  assert.equal(teamWalkingText(w,team.id,true),'평지 기준 3.61칸/초')
  assert.ok(addTunnel(w,[cellCenter(idAt(19,5)),cellCenter(idAt(19,8))],`t${dig.id}`))
  for(let i=0;i<600&&!activeDigRates(w).length;i++)tick(w,.05)
  assert.equal(activeDigRates(w).length,1)
  assert.match(fieldDigText(w,dig.id),/굴착 [\d.]+칸\/초/)
  assert.ok(setOrderPaused(w,activeDigRates(w)[0].order,true))
  assert.equal(fieldDigText(w,dig.id),'')
})
