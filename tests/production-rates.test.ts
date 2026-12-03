import assert from 'node:assert/strict'
import test from 'node:test'
import {activeMiningRates,addMineOrder,addTunnel,cellCenter,createCampaignWorld,idAt,miningSite,orePileCapacity,oreProductionSeconds,setOrderPaused,terrainFor,tick,type World} from '../src/world.ts'
import {balanceOreReserves} from '../src/ore-ground.ts'
import {newOfficer,officerAt,teamJob} from '../src/organization.ts'
import {appointmentProduction,miningRateText,secondsPerUnit,workMeasurement} from '../src/production-rates.ts'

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
  const {w,team}=activeMine(), target=`team:${team.id}` as const
  const officer=newOfficer(w,'철 담당',{rarity:2,perks:[{id:17,value:30}],traits:[],slot:null,attempts:0,pending:null})
  const result=appointmentProduction(w,officer,target)
  assert.equal(result.length,1)
  assert.equal(result[0].before,'1개 / 25초')
  assert.equal(result[0].after,secondsPerUnit(25/1.15))
  assert.equal(result[0].assumption,'채굴 중 1명 기준')
  assert.equal(officer.position,null)
  assert.equal(officerAt(w,target),undefined)
})

test('ground movement, hauling-compatible movement, construction and neutral mining use distinct units',()=>{
  const w:World=createCampaignWorld()
  assert.equal(workMeasurement(w,{kind:'move',direction:'horizontal'},1),'3.6칸/초')
  assert.equal(workMeasurement(w,{kind:'move',direction:'vertical'},1),'2.1칸/초')
  assert.equal(workMeasurement(w,{kind:'mine',depth:14},1),'1개 / 25초')
  assert.equal(workMeasurement(w,{kind:'build'},1),'62.5초/소형')
  assert.equal(secondsPerUnit(Infinity),'')
})
