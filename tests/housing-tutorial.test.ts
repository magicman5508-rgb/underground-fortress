import test from 'node:test'
import assert from 'node:assert/strict'
import {buildHousing,hireWorkers,housingReady,housingSurfacePlots,housingTutorialStep,housingTutorialTeam,housingTypes,moveWorkers} from '../src/organization.ts'
import {advanceClock,offerEarlyTribute,stageTribute,timeRemaining,tributeReserve} from '../src/expedition.ts'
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

test('first manual payment waits until all three housing steps, including across a reload',()=>{
  let w=createCampaignWorld(()=>.35)
  w.starterExpansion={};w.stock[soilResource]=42;w.stock[4]=6
  assert.equal(offerEarlyTribute(w),false)
  assert.equal(w.stock[soilResource],42)
  assert(buildHousing(w,housingSurfacePlots(w,0)[0],0))
  assert.equal(offerEarlyTribute(w),false)
  assert(hireWorkers(w,1))
  assert.equal(offerEarlyTribute(w),false)
  w=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert(moveWorkers(w,null,housingTutorialTeam(w)!.id,1))
  assert(offerEarlyTribute(w))
  assert.equal(w.tribute,1)
  assert.equal(w.stock[soilResource],0)
  assert((w.recruitTickets??0)>0)
})

test('the housing lock does not block the deadline or a deliberately skipped lesson',()=>{
  for(const skip of [true,false]){
    const w=createCampaignWorld(()=>.35)
    w.starterExpansion={};w.stock[soilResource]=30
    if(skip){
      w.tutorial='skipped'
      assert(offerEarlyTribute(w))
    }else{
      assert.equal(offerEarlyTribute(w),false)
      assert(advanceClock(w,timeRemaining(w)))
    }
    assert.equal(w.tribute,1)
    assert.equal(w.over,false)
  }
})

test('an ordinary already-built lodging can satisfy the build step without a second building',()=>{
  const w=createCampaignWorld(()=>.35)
  w.starterExpansion={};w.stock[soilResource]=42;w.stock[4]=5
  assert.equal(housingTutorialStep(w),undefined)
  assert(buildHousing(w,housingSurfacePlots(w,0)[0],0))
  assert.equal(housingTutorialStep(w),undefined)
  w.housing[0].progress=housingTypes[0].seconds
  w.stock[4]=2
  assert.equal(housingTutorialStep(w),'housing-hire')
  assert(hireWorkers(w,1))
  assert.equal(housingTutorialStep(w),'housing-assign')
  assert(moveWorkers(w,null,housingTutorialTeam(w)!.id,1))
  assert(offerEarlyTribute(w))
})
