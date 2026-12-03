import test from 'node:test'
import assert from 'node:assert/strict'
import {buildHousing,canAffordHousing,hireWorkers,housingBuildCost,housingCapacity,workerHireCost} from '../src/organization.ts'
import {addWorker,createCampaignWorld,createWorld,idAt,soilResource,surface} from '../src/world.ts'

test('batch recruitment charges each new worker at their own tier without partial spending',()=>{
  const w=createCampaignWorld(()=>.35)
  for(let i=0;i<3;i++)w.housing.push({id:w.serial++,anchor:30+i*4,kind:2,surface:true,progress:70})
  while(w.workers.length<18)addWorker(w,null)
  assert.equal(workerHireCost(w,5),2*2+3*4)
  w.stock[4]=15
  assert.equal(hireWorkers(w,5),false)
  assert.equal(w.workers.length,18)
  assert.equal(w.stock[4],15)
  w.stock[4]=16
  assert.equal(hireWorkers(w,5),true)
  assert.equal(w.workers.length,23)
  assert.equal(w.stock[4],0)
  while(w.workers.length<39)addWorker(w,null)
  assert.equal(workerHireCost(w,5),4+4*6)
  assert.equal(workerHireCost(w,0),0)
  const mixed=createWorld(()=>.35,2)
  assert.equal(workerHireCost(mixed,5),5)
})

test('specialist lodging costs match availability and debit, preserving the occupied building rules',()=>{
  const w=createCampaignWorld(()=>.35)
  const place=idAt(24,surface)
  assert.deepEqual(housingBuildCost(w,0),{soil:12,stone:4,iron:0})
  assert.deepEqual(housingBuildCost(w,1),{soil:24,stone:8,iron:3})
  assert.deepEqual(housingBuildCost(w,2),{soil:42,stone:14,iron:7})
  w.stock[soilResource]=54;w.stock[4]=8;w.ingots[1]=2
  assert.equal(canAffordHousing(w,1),false)
  assert.equal(buildHousing(w,place,1),false)
  assert.deepEqual([w.stock[soilResource],w.stock[4],w.ingots[1]],[54,8,2])
  w.ingots[1]=3
  assert.equal(canAffordHousing(w,1),true)
  assert.equal(buildHousing(w,place,1),true)
  assert.deepEqual([w.stock[soilResource],w.stock[4],w.ingots[1]],[30,0,0])
  assert.equal(housingCapacity(w),10)
  w.housing[0].progress=45
  assert.equal(housingCapacity(w),18)
  const mixed=createWorld(()=>.35,2)
  assert.equal(housingBuildCost(mixed,0).stone,2)
})
