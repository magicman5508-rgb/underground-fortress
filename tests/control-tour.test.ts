import test from 'node:test'
import assert from 'node:assert/strict'
import {controlTour,firstShiftTarget,shouldExplainControls} from '../src/control-tour.ts'
import {createCampaignWorld} from '../src/world.ts'
import {readGame} from '../src/save.ts'

test('each introduction targets a distinct control present in the real game',()=>{
  const ids=controlTour.map(step=>step.id)
  assert.equal(new Set(ids).size,ids.length)
  assert.deepEqual(ids.slice(0,3),['pan','dig','ore-mine'])
  assert.ok(ids.includes('expedition')&&ids.includes('recruit')&&ids.includes('saveMenu'))
  for(const {name,tip} of controlTour){assert.ok(name);assert.ok(tip)}
})

test('the controls tour only starts on an unplayed first day; skipping saves separately from the first-shift tasks',()=>{
  const fresh={day:1,over:false,tribute:0,hasTunnel:false}
  assert.equal(shouldExplainControls(fresh),true)
  for(const patch of [{hasTunnel:true},{over:true},{tribute:1},{day:2},{tutorial:'skipped'},{tutorialIntro:true as const}]){
    assert.equal(shouldExplainControls({...fresh,...patch}),false)
  }
  const world=createCampaignWorld(()=>.35)
  world.tutorialIntro=true
  const loaded=readGame({getItem:()=>JSON.stringify(world)}).world!
  assert.equal(loaded.tutorialIntro,true)
  assert.equal(loaded.tutorial,undefined)
})

test('guided play lights a single actionable control and leaves the canvas clear while sketching',()=>{
  assert.equal(firstShiftTarget('dig',false,false),'dig')
  assert.equal(firstShiftTarget('aim',false,false),undefined)
  assert.equal(firstShiftTarget('aim',true,false),'apply')
  assert.equal(firstShiftTarget('collect',false,true),'work')
  assert.equal(firstShiftTarget('collect',false,false),'dig')
  assert.equal(firstShiftTarget('check',false,true),'tribute-summary')
  assert.equal(firstShiftTarget('offer',false,false),'tribute-summary')
})
