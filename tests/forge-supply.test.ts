import test from 'node:test'
import assert from 'node:assert/strict'
import {forgeOrderReady,forgeSupplyCounts,queueSmelting,smeltingWorkers,supplyWorkers} from '../src/facilities.ts'
import {addTeam,ensureForgeSupplyOrganization,ensureSmeltingOrganization,moveWorkers,removeTeam} from '../src/organization.ts'
import {readGame,writeRound} from '../src/save.ts'
import {cellCenter,createCampaignWorld,createWorld,depot,idAt,soilResource,surface,terrainFor,tick,type World} from '../src/world.ts'

const advance=(world:World,seconds:number,stop=()=>false,speed=1)=>{
  for(let frame=0;frame<Math.ceil(seconds*20/speed)&&!stop();frame++)
    for(let sub=0;sub<speed;sub++)tick(world,.05)
}
const setup=(w=createCampaignWorld(()=>.35))=>{
  w.forge={anchor:idAt(22,surface),progress:25,queue:[],work:0}
  w.stock[0]=16;w.stock[1]=16;w.stock[2]=16;w.stock[3]=25
  w.stock[soilResource]=30
  return w
}
function roundtrip(w:World){
  let raw=''
  writeRound({setItem:(_,value)=>{raw=value}},w)
  return readGame({getItem:()=>raw}).world!
}

test('dedicated couriers load at the warehouse and unlock reserved inputs only after physical delivery',()=>{
  const w=setup()
  const supply=w.teams.find(team=>team.job==='forgeSupply')!
  const smelter=w.teams.find(team=>team.job==='smelt')!
  assert.equal(supply.part,w.teams.find(team=>team.job==='haul')?.part)
  assert.equal(supplyWorkers(w).length,0)
  assert.ok(moveWorkers(w,5,smelter.id,1))
  assert.ok(queueSmelting(w,1,5))
  assert.deepEqual([w.stock[1],w.stock[3]],[11,20])
  assert.deepEqual(forgeSupplyCounts(w),{waiting:5,inTransit:0,delivered:0})
  advance(w,30)
  const forge=w.forge!
  assert.equal(forge.work,0)
  assert.equal(queueSmelting(w,1,-1),false)
  assert.equal(w.ingots[1],0)
  assert.equal(smeltingWorkers(w)[0].status,'제련 자재 도착 대기')
  assert.ok(moveWorkers(w,7,supply.id,1))
  advance(w,20,()=>supplyWorkers(w).some(w=>!!w.forgeCargo))
  const porter=supplyWorkers(w)[0]
  assert.ok(porter.forgeCargo)
  assert.equal(porter.at,terrainFor(w).id(cellCenter(depot)))
  assert.equal(forgeOrderReady(forge.queue[0]),false)
  const amount=porter.forgeCargo.count
  assert.deepEqual(forgeSupplyCounts(w),{waiting:5-amount,inTransit:amount,delivered:0})
  advance(w,20,()=>forgeOrderReady(forge.queue[0]))
  assert.equal(porter.at,terrainFor(w).id(cellCenter(forge.anchor)))
  assert.equal(forgeSupplyCounts(w).delivered,amount)
  assert.equal(w.ingots[1],0)
  advance(w,100,()=>w.ingots[1]===5)
  assert.equal(w.ingots[1],5)
  assert.equal(forge.queue.length,0)
  assert.deepEqual([w.stock[1],w.stock[3]],[11,20])
})

test('in-flight bundles persist on 4x and finish without loss or pickup duplication after team deletion',()=>{
  let w=setup()
  const supply=w.teams.find(team=>team.job==='forgeSupply')!
  const smelter=w.teams.find(team=>team.job==='smelt')!
  assert.ok(moveWorkers(w,5,smelter.id,1))
  assert.ok(queueSmelting(w,1,6))
  assert.ok(queueSmelting(w,0,4))
  assert.ok(queueSmelting(w,1,2))
  assert.deepEqual([w.stock[0],w.stock[1],w.stock[3]],[12,8,13])
  assert.ok(moveWorkers(w,7,supply.id,2))
  advance(w,15,()=>supplyWorkers(w).every(worker=>!!worker.forgeCargo),4)
  const cargo=forgeSupplyCounts(w)
  assert.ok(cargo.inTransit>0&&cargo.waiting>0)
  const latest=structuredClone(w.forge)
  w=roundtrip(w)
  assert.deepEqual(w.forge,latest)
  assert.deepEqual(forgeSupplyCounts(w),cargo)
  assert.ok(moveWorkers(w,supply.id,6,1))
  assert.ok(removeTeam(w,supply.id))
  ensureForgeSupplyOrganization(w)
  assert.equal(w.teams.some(team=>team.job==='forgeSupply'),false)
  assert.equal(supplyWorkers(w).length,0)
  advance(w,45,()=>forgeSupplyCounts(w).inTransit===0,4)
  const after=forgeSupplyCounts(w)
  assert.equal(after.inTransit,0)
  assert.equal(after.waiting,cargo.waiting)
  assert.equal(after.delivered+w.ingots.reduce((sum,n)=>sum+n,0),cargo.delivered+cargo.inTransit)
  const replacement=addTeam(w,supply.part,'forgeSupply')!
  assert.ok(moveWorkers(w,null,replacement.id,1))
  assert.ok(moveWorkers(w,6,replacement.id,1))
  advance(w,220,()=>!w.forge!.queue.length,4)
  assert.deepEqual(w.ingots,[4,8,0])
  assert.deepEqual([w.stock[0],w.stock[1],w.stock[3]],[12,8,13])
  assert.deepEqual(forgeSupplyCounts(w),{waiting:0,inTransit:0,delivered:0})
})

test('pre-update reservations and partial smelting are delivered on migration, but newly reserved ore waits',()=>{
  let w=setup(createWorld(()=>.35,2))
  assert.ok(queueSmelting(w,1,1))
  tick(w,7)
  assert.equal(w.forge!.work,7)
  w=roundtrip(w)
  const people=structuredClone(w.workers)
  ensureSmeltingOrganization(w)
  ensureForgeSupplyOrganization(w)
  assert.deepEqual(w.workers,people)
  assert.ok(queueSmelting(w,1,2))
  assert.deepEqual(forgeSupplyCounts(w),{waiting:2,inTransit:0,delivered:1})
  assert.equal(w.forge!.work,7)
  assert.equal(w.forge!.queue.length,2)
  assert.equal(w.forge!.queue[0].id,undefined)
  assert.notEqual(w.forge!.queue[1].id,undefined)
  const team=w.teams.find(team=>team.job==='smelt')!
  assert.ok(moveWorkers(w,3,team.id,1))
  advance(w,55)
  assert.deepEqual(w.ingots,[0,1,0])
  assert.equal(w.forge!.work,0)
  assert.deepEqual(forgeSupplyCounts(w),{waiting:2,inTransit:0,delivered:0})
  assert.deepEqual([w.stock[1],w.stock[3]],[13,22])
})
