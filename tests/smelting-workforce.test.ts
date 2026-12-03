import test from 'node:test'
import assert from 'node:assert/strict'
import {addPart,ensureSmeltingOrganization,moveWorkers,removePart,teamSize} from '../src/organization.ts'
import {availableForgePlots,buildForge,forgeReady,forgeSize,forgeSizes,forgeSupplyCounts,queueSmelting,requiresForgeCrew,smeltingWorkers,surfaceFits} from '../src/facilities.ts'
import {readGame} from '../src/save.ts'
import {createCampaignWorld,createWorld,soilResource,tick,type World} from '../src/world.ts'

const advance=(world:World,seconds:number,stop=()=>false)=>{
  for(let i=0;i<seconds*10&&!stop();i++)tick(world,.1)
}
function readyForge(world:World,kind:number){
  world.stock[soilResource]=50
  world.stock[4]=10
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
    for(const source of miningTeams)assert.ok(moveWorkers(w,source.id,team.id,1))
    for(const from of [6,7])assert.ok(moveWorkers(w,from,team.id,2))
    assert.equal(smeltingWorkers(w).length,6)
    advance(w,25,()=>w.workers.filter(worker=>worker.status==='제련 중').length===size.crew)
    const atForge=w.workers.filter(worker=>worker.status==='제련 중')
    assert.equal(atForge.length,size.crew)
    assert.equal(new Set(atForge.map(worker=>worker.at)).size,size.crew)
    assert.ok(atForge.every(worker=>worker.team===team.id))
    assert.equal(w.workers.filter(worker=>worker.status==='제련소 작업 자리 대기').length,6-size.crew)
    const before=w.ingots[1]
    advance(w,15)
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
