import test from 'node:test'
import assert from 'node:assert/strict'
import {recruitRevealTimeline,revealPhases} from '../src/recruit-cinematic.ts'

test('recruitment choreography holds the actual card longer for rarer pulls without changing the first reveal beat',()=>{
  const base=recruitRevealTimeline(0,1)
  assert.deepEqual(base.map(cue=>cue.phase),[...revealPhases])
  assert.deepEqual(base.map(cue=>cue.at),[0,1100,2900,3900,5800])
  assert.equal(recruitRevealTimeline(2,5).at(-1)?.at,6350)
  assert.equal(recruitRevealTimeline(3,1).at(-1)?.at,6900)
  assert.equal(recruitRevealTimeline(4,5).at(-1)?.at,8350)
  assert.equal(recruitRevealTimeline(4,1).find(cue=>cue.phase==='portrait')?.at,3900)
})

test('reduced motion schedules no delay, even for mythic five-card draws',()=>{
  assert.deepEqual(recruitRevealTimeline(4,5,true).map(cue=>cue.at),[0,0,0,0,0])
})
