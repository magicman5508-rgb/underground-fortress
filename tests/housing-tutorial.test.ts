import test from 'node:test'
import assert from 'node:assert/strict'
import {buildHousing,hireWorkers,housingReady,housingSurfacePlots,housingTutorialStep,housingTutorialTeam,moveWorkers} from '../src/organization.ts'
import {stageTribute,tributeReserve} from '../src/expedition.ts'
import {readGame} from '../src/save.ts'
import {addWorker,createCampaignWorld,soilResource} from '../src/world.ts'

test('tutorial protects tribute dirt and waits for stone for both the first house and one hire',()=>{
  const w=createCampaignWorld(()=>.35)
  w.starterExpansion={}
  w.stock[soilResource]=41;w.stock[4]=6
  assert.equal(tributeReserve(w,soilResource),30)
  assert.equal(housingTutorialStep(w),undefined)
  w.stock[soilResource]=42;w.stock[4]=5
  assert.equal(housingTutorialStep(w),undefined)
  w.stock[4]=6
  assert.equal(housingTutorialStep(w),'housing-build')
  assert(stageTribute(w,{index:soilResource,ingot:false,count:30}))
  assert.equal(w.stock[soilResource],12)
  assert.equal(housingTutorialStep(w),'housing-build')
  assert(buildHousing(w,housingSurfacePlots(w,0)[0],0))
  assert(housingReady(w.housing[0]))
  assert.equal(w.stock[soilResource],0)
  assert.equal(w.tributeAltar?.items[0].count,30)
  assert.equal(w.stock[4],2)
  assert.equal(housingTutorialStep(w),'housing-hire')
})

test('one paid hire is tracked across saves and joins the actual tunnel team; subsequent house builds are normal',()=>{
  let w=createCampaignWorld(()=>.35)
  w.starterExpansion={};w.stock[soilResource]=80;w.stock[4]=12
  assert(buildHousing(w,housingSurfacePlots(w,0)[0],0))
  addWorker(w,null) // Another unassigned older worker must not take the tutorial slot.
  assert(hireWorkers(w,1))
  const id=w.workers.at(-1)!.id
  w=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert.equal(w.starterExpansion?.worker,id)
  assert.equal(housingTutorialStep(w),'housing-assign')
  const team=housingTutorialTeam(w)!
  assert(moveWorkers(w,null,team.id,1))
  assert.equal(w.workers.find(x=>x.id===id)?.team,team.id)
  assert.equal(w.starterExpansion?.assigned,true)
  assert.equal(housingTutorialStep(w),undefined)
  assert(buildHousing(w,housingSurfacePlots(w,0)[0],0))
  assert.equal(w.housing[1].progress,0)
})

test('skipping hides the prompt and does not make an ordinary build instant',()=>{
  const w=createCampaignWorld(()=>.35)
  w.starterExpansion={};w.stock[soilResource]=60;w.stock[4]=9;w.tutorial='skipped'
  assert.equal(housingTutorialStep(w),undefined)
  delete w.tutorial
  assert.equal(housingTutorialStep(w),'housing-build')
  w.tutorial='skipped'
  assert(buildHousing(w,housingSurfacePlots(w,0)[0],0))
  assert.equal(w.housing[0].progress,0)
})
