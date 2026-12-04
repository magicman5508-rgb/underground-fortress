import assert from 'node:assert/strict'
import test from 'node:test'
import {addWorker,createCampaignWorld,soilResource,tick,type World} from '../src/world.ts'
import {allocateForgeWorkstations,availableForgePlots,buildForge,cancelForgeOrder,forgeAt,forgeCrewCapacity,forgeEntries,forgeLotWidth,forgeProductionTiming,forgeReady,forgeSizes,forgeSupplyCounts,queueSmelting,queueStone,smeltingCoalCost,surfaceCells,surfaceFits,type OreForgeKey} from '../src/facilities.ts'
import {addTeam,changeTeamFoundry,initializeFoundryTeams,moveWorkers,workerSlotsAvailable} from '../src/organization.ts'
import {altarItems} from '../src/expedition.ts'
import {readGame} from '../src/save.ts'
import {applyConfirmedUpgrade,upgradeQuote} from '../src/upgrade-confirm.ts'

function until(w:World,condition:()=>boolean,limit:number){
  for(let i=0;i<limit*10&&!condition();i++)tick(w,.1)
  return condition()
}
const keys=[1,2,0] as const
function funded(){
  const w=createCampaignWorld(()=>.23)
  w.tribute=2
  w.stock=[20,20,20,60,60,0,120]
  return w
}
function construct(w:World,key:OreForgeKey|'general'){
  const [anchor]=availableForgePlots(w,0,key)
  assert(buildForge(w,anchor,0,key))
  return forgeAt(w,key)!
}

test('common and all three ore foundries build without overlap and each keeps a dedicated expansion site',()=>{
  const w=funded()
  const old=construct(w,'general')
  const stock=w.stock[soilResource]
  for(const key of keys)construct(w,key)
  assert.equal(w.stock[soilResource],stock-forgeSizes[0].cost.soil*3)
  assert.equal(w.forge,old)
  assert.equal(forgeEntries(w).length,4)
  const reservations=forgeEntries(w).flatMap(({forge})=>surfaceCells(forge.anchor,forgeLotWidth))
  assert.equal(new Set(reservations).size,4*forgeLotWidth)
  for(const {forge} of forgeEntries(w))assert.equal(surfaceFits(w,forge.anchor+2,1),false)
  assert.equal(availableForgePlots(w,0,1).length,0)
  assert(until(w,()=>forgeEntries(w).every(({forge})=>forgeReady(forge)),450))
  assert.equal(forgeCrewCapacity(w),4)
})

test('materials are delivered to separate ore queues and staffed foundries make ingots in parallel',()=>{
  const w=funded(),iron=construct(w,1),copper=construct(w,2),gold=construct(w,0)
  assert(until(w,()=>forgeEntries(w).every(({forge})=>forgeReady(forge)),390))
  const smelters=w.teams.find(t=>t.job==='smelt')!.id,carriers=w.teams.find(t=>t.job==='forgeSupply')!.id
  for(let i=0;i<5;i++)addWorker(w,null)
  assert(moveWorkers(w,null,smelters,3))
  assert.equal(moveWorkers(w,null,smelters,1),false)
  assert(moveWorkers(w,null,carriers,2))
  assert.equal(queueSmelting(w,2,1,1),false)
  for(const key of keys)assert(queueSmelting(w,key,5,key))
  assert.equal(w.stock[3],45)
  assert.equal(new Set([iron,copper,gold].map(f=>f.queue[0].id)).size,3)
  const slots=allocateForgeWorkstations(w)
  assert.equal(new Set([...slots.values()].flatMap(rows=>rows.map(r=>r.worker?.id))).size,3)
  assert(until(w,()=>[iron,copper,gold].every(forge=>!!forgeProductionTiming(w,false,forge)),150))
  const produced=(key:OreForgeKey)=>w.ingots[key]+(altarItems(w).find(item=>item.ingot&&item.index===key)?.count??0)
  const before=keys.map(produced)
  assert(until(w,()=>keys.every((key,index)=>produced(key)>before[index]),45))
  assert(until(w,()=>keys.every(key=>produced(key)===5),200))
  assert.deepEqual(forgeSupplyCounts(w,copper),{waiting:0,inTransit:0,delivered:0})
})

test('saving, cancellations and upgrades on dedicated foundries do not touch the common queue',()=>{
  const w=funded(),common=construct(w,'general'),iron=construct(w,1),copper=construct(w,2)
  for(const forge of [common,iron,copper])forge.progress=forgeSizes[0].seconds
  assert(queueSmelting(w,0,3))
  assert(queueSmelting(w,1,2,1))
  assert(queueSmelting(w,2,3,2))
  const old=structuredClone(common)
  const copperBefore=structuredClone(copper)
  const quote=upgradeQuote(w,'forge',1)!
  assert.match(quote.label,/철 제련소/)
  assert(applyConfirmedUpgrade(w,quote))
  assert.equal(iron.kind,1)
  assert.equal(iron.queue[0].count,2)
  assert.deepEqual(common,old)
  assert.deepEqual(copper,copperBefore)
  const saved=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert.deepEqual(saved.oreForges,w.oreForges)
  assert.deepEqual(saved.forge,old)
  const copperOrder=copper.queue[0]
  assert(cancelForgeOrder(w,copperOrder))
  assert.equal(w.stock[2],20)
  assert.equal(copper.queue.length,0)
  assert.equal(iron.queue[0].count,2)
  assert.deepEqual(common,old)
  delete w.oreForges
  assert.deepEqual(readGame({getItem:()=>JSON.stringify(w)}).world!.forge,old)
})

test('dedicated smiths stay at their own foundry and only flex crews can fill other seats',()=>{
  const w=funded(),common=construct(w,'general'),iron=construct(w,1),copper=construct(w,2)
  for(const forge of [common,iron,copper])forge.progress=forgeSizes[0].seconds
  const team=(key:'general'|0|1|2|undefined)=>w.teams.find(t=>t.job==='smelt'&&t.foundry===key)!
  const fixedIron=team(1),fixedCopper=team(2),flex=team(undefined),fixedCommon=team('general')
  for(let i=0;i<4;i++)addWorker(w,null)
  assert(moveWorkers(w,null,fixedIron.id,1))
  assert(moveWorkers(w,null,fixedCopper.id,1))
  assert(moveWorkers(w,null,flex.id,1))
  assert(!moveWorkers(w,null,fixedIron.id,1))
  assert(!moveWorkers(w,fixedCopper.id,fixedIron.id,1))
  assert.equal(workerSlotsAvailable(w,fixedIron.id,flex.id),0)
  const ironTeamB=addTeam(w,fixedIron.part,'smelt',1)!
  assert(moveWorkers(w,fixedIron.id,ironTeamB.id,1))
  assert(!changeTeamFoundry(w,ironTeamB,2))
  assert.equal(ironTeamB.foundry,1)
  assert(queueSmelting(w,1,2,1))
  let assigned=allocateForgeWorkstations(w)
  assert.equal(assigned.get(iron)![0].worker!.team,ironTeamB.id)
  assert.equal(assigned.get(copper)![0].worker!.team,fixedCopper.id)
  assert.equal(assigned.get(common)![0].worker!.team,flex.id)
  assert(moveWorkers(w,flex.id,fixedCommon.id,1))
  assert(changeTeamFoundry(w,fixedCommon,undefined))
  assert(!changeTeamFoundry(w,fixedCommon,0))
  const loaded=readGame({getItem:()=>JSON.stringify(w)}).world!
  assigned=allocateForgeWorkstations(loaded)
  assert.equal(assigned.get(forgeAt(loaded,1)!)![0].worker!.team,ironTeamB.id)
})

test('migration adds missing dedicated team cards once without moving old workers',()=>{
  const w=funded()
  construct(w,'general');construct(w,1)
  const flex=w.teams.find(t=>t.job==='smelt'&&t.foundry===undefined)!
  const existing=addWorker(w,flex.id)
  w.teams=w.teams.filter(t=>t.foundry===undefined)
  assert(initializeFoundryTeams(w))
  assert.equal(w.teams.filter(t=>t.foundry!==undefined).length,2)
  assert.equal(existing.team,flex.id)
  assert(!initializeFoundryTeams(w))
})

test('shown coal cost is identical to the amount reserved and refunded; stone uses no coal',()=>{
  const w=funded(),common=construct(w,'general'),iron=construct(w,1)
  for(const f of [common,iron])f.progress=forgeSizes[0].seconds
  const start=w.stock[3]
  assert(queueSmelting(w,1,1,1))
  assert.equal(w.stock[3],start-smeltingCoalCost(1))
  assert(queueSmelting(w,2,5))
  assert.equal(w.stock[3],start-smeltingCoalCost(1)-smeltingCoalCost(5))
  assert(cancelForgeOrder(w,common.queue[0]))
  assert.equal(w.stock[3],start-smeltingCoalCost(1))
  w.stock[4]=0
  assert(queueStone(w,1))
  assert.equal(w.stock[3],start-smeltingCoalCost(1))
})
