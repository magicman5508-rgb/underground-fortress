import test from 'node:test'
import assert from 'node:assert/strict'
import {addPart,addTeam,efficiency,ensureSmeltingOrganization,moveWorkers,releaseExcessSmeltingWorkers,removePart,teamSize,workerSlotsAvailable} from '../src/organization.ts'
import {allocateForgeWorkstations,availableForgePlots,buildForge,forgeConstructionTarget,forgeCrewCapacity,forgeProductionTiming,forgeLot,forgeReady,forgeSize,forgeSizes,forgeSupplyCounts,queueSmelting,requiresForgeCrew,smeltingWorkers,surfaceFits} from '../src/facilities.ts'
import {upgradeQuote} from '../src/upgrade-confirm.ts'
import {readGame} from '../src/save.ts'
import {addWorker,createCampaignWorld,createWorld,soilResource,tick,type World} from '../src/world.ts'

const advance=(world:World,seconds:number,stop=()=>false)=>{
  for(let i=0;i<seconds*10&&!stop();i++)tick(world,.1)
}
function readyForge(world:World,kind:number){
  world.stock[soilResource]=80
  world.stock[4]=forgeSizes[kind].cost.stone
  assert.ok(buildForge(world,availableForgePlots(world,kind)[0],kind))
  const forge=world.forge!
  advance(world,110,()=>forgeReady(forge))
  assert.ok(forgeReady(forge))
  assert.equal(forgeSize(forge),forgeSizes[kind])
  return forge
}
test('small, medium and large forges cap workers physically present and produce with staffed capacity',()=>{
  for(const [kind,size] of forgeSizes.entries()){
    const w=createCampaignWorld(()=>.31)
    const forge=readyForge(w,kind)
    assert.equal(surfaceFits(w,forge.anchor+size.width-1,1),false)
    w.stock[1]=20;w.stock[3]=20
    assert.ok(queueSmelting(w,1,12))
    advance(w,16)
    assert.equal(forge.work,0)
    assert.equal(w.ingots[1],0)
    const supply=w.teams.find(t=>t.job==='forgeSupply')!
    const miningTeams=w.teams.filter(team=>team.job==='iron'||team.job==='coal')
    for(const source of miningTeams)assert.ok(moveWorkers(w,source.id,supply.id,1))
    advance(w,150,()=>forgeSupplyCounts(w).delivered===12)
    assert.equal(forgeSupplyCounts(w).delivered,12)
    for(const target of miningTeams)assert.ok(moveWorkers(w,supply.id,target.id,1))
    const team=w.teams.find(t=>t.job==='smelt')!
    assert.equal(teamSize(w,team.id),0)
    for(const source of [...miningTeams.map(t=>t.id),6,7].slice(0,size.crew))assert.ok(moveWorkers(w,source,team.id,1))
    assert.equal(smeltingWorkers(w).length,size.crew)
    assert.equal(moveWorkers(w,6,team.id,1),false)
    advance(w,25,()=>w.workers.filter(worker=>worker.status==='제련 중').length===size.crew)
    const atForge=w.workers.filter(worker=>worker.status==='제련 중')
    assert.equal(atForge.length,size.crew)
    assert.equal(new Set(atForge.map(worker=>worker.at)).size,size.crew)
    assert.ok(atForge.every(worker=>worker.team===team.id))
    assert.equal(w.workers.filter(worker=>worker.status==='제련소 작업 자리 대기').length,0)
    const before=w.ingots[1]
    advance(w,30)
    assert.equal(w.ingots[1]-before,size.crew)
    const paid=Math.floor(12-forge.queue.reduce((count,o)=>count+o.count,0))
    assert.equal(w.ingots[1],paid)
  }
})

test('migration retains a built small forge and queued work and never resumes without smelting staff',()=>{
  const old=createWorld(()=>.32,2)
  const forge=readyForge(old,0)
  old.stock[1]=10;old.stock[3]=10
  assert.ok(queueSmelting(old,1,3))
  tick(old,5)
  assert.equal(forge.work,5)
  const w=readGame({getItem:()=>JSON.stringify(old)}).world!
  const before=structuredClone(w.forge)
  const workers=structuredClone(w.workers)
  ensureSmeltingOrganization(w)
  assert.deepEqual(w.forge,before)
  assert.deepEqual(w.workers,workers)
  const part=w.parts.find(p=>p.role==='smelt')!
  assert.equal(w.teams.filter(t=>t.part===part.id).length,1)
  ensureSmeltingOrganization(w)
  assert.equal(w.parts.filter(p=>p.role==='smelt').length,1)
  assert.ok(removePart(w,part.id))
  const loaded=readGame({getItem:()=>JSON.stringify(w)}).world!
  ensureSmeltingOrganization(loaded)
  assert.equal(loaded.parts.some(p=>p.role==='smelt'),false)
  assert.ok(requiresForgeCrew(loaded))
  tick(loaded,18)
  assert.equal(loaded.forge!.work,5)
  assert.ok(addPart(loaded,'smelt'))
})


test('two smithing teams share capacity, while moving existing smelters does not consume a new seat',()=>{
  const w=createCampaignWorld(()=>.23),part=w.parts.find(p=>p.role==='smelt')!
  const first=w.teams.find(t=>t.part===part.id)!,second=addTeam(w,part.id,'smelt')!
  assert.equal(forgeCrewCapacity(w),0)
  assert.equal(moveWorkers(w,5,first.id,1),false)
  w.forge={anchor:forgeLot(w)!,kind:2,progress:forgeSizes[2].seconds,queue:[],work:0}
  assert.equal(forgeCrewCapacity(w),4)
  assert(moveWorkers(w,6,first.id,2))
  assert(moveWorkers(w,7,second.id,2))
  assert.equal(workerSlotsAvailable(w,first.id),0)
  assert.equal(moveWorkers(w,5,first.id,1),false)
  assert.equal(moveWorkers(w,5,second.id,1),false)
  assert(moveWorkers(w,first.id,second.id,1))
  assert.equal(smeltingWorkers(w).length,4)
  assert(moveWorkers(w,second.id,null,1))
  assert(moveWorkers(w,5,first.id,1))
  assert.equal(smeltingWorkers(w).length,4)
})

test('release of a legacy surplus keeps the workers, cargo, queue and stocks',()=>{
  const w=createCampaignWorld(()=>.23),team=w.teams.find(t=>t.job==='smelt')!
  w.forge={anchor:forgeLot(w)!,kind:2,progress:forgeSizes[2].seconds,queue:[{type:1,count:3}],work:1}
  const ready=Array.from({length:4},()=>addWorker(w,team.id))
  const surplus=addWorker(w,team.id);surplus.load={type:1,count:2}
  const headcount=w.workers.length,stocks=[...w.stock],forge=structuredClone(w.forge)
  assert.equal(releaseExcessSmeltingWorkers(w),1)
  assert.deepEqual(smeltingWorkers(w),ready)
  assert.equal(surplus.team,null)
  assert.deepEqual(surplus.load,{type:1,count:2})
  assert.equal(w.workers.length,headcount)
  assert.deepEqual(w.stock,stocks)
  assert.deepEqual(w.forge,forge)
  assert.equal(releaseExcessSmeltingWorkers(w),0)
})

test('upgrades beyond large add real staffed workstations to common and dedicated foundries',()=>{
  const w=createCampaignWorld(()=>.23)
  w.tribute=2
  const team=w.teams.find(t=>t.job==='smelt')!
  const common=w.forge={anchor:forgeLot(w)!,kind:2,level:4,progress:35,queue:[{type:1,count:5}],work:0}
  assert.equal(forgeCrewCapacity(w),5)
  const quote=upgradeQuote(w,'forge')!
  assert.match(quote.effect,/5명 → 6명/)
  assert.match(quote.effect,/제작 속도/)
  for(let i=0;i<6;i++)addWorker(w,null)
  assert(moveWorkers(w,null,team.id,5))
  assert(!moveWorkers(w,null,team.id,1))
  const stations=allocateForgeWorkstations(w).get(common)!
  assert.equal(stations.filter(s=>s.worker).length,5)
  for(const {worker,at} of stations){worker!.at=at;worker!.next=null}
  assert(Math.abs(forgeProductionTiming(w,false,common)!.secondsPerUnit-30/(5*1.15*efficiency(w,team.id,{kind:'smelt'})))<1e-9)
  const iron={anchor:availableForgePlots(w,2,1)[0],kind:2,level:5,progress:0,queue:[{type:1,count:2}],work:0}
  iron.progress=forgeConstructionTarget(iron)
  w.oreForges={1:iron}
  assert.equal(forgeCrewCapacity(w),11)
  assert(moveWorkers(w,null,team.id,1))
  const plan=allocateForgeWorkstations(w)
  assert(plan.get(iron)!.some(s=>s.worker))
  assert.equal(new Set([...plan.values()].flatMap(rows=>rows.flatMap(s=>s.worker?[s.worker.id]:[]))).size,6)
  assert.equal(forgeCrewCapacity(readGame({getItem:()=>JSON.stringify(w)}).world!),11)
})
