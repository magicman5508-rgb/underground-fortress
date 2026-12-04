import assert from 'node:assert/strict'
import test from 'node:test'
import {SimulationFrames} from '../src/frame-budget.ts'

test('preserves 1×, 2× and 4× simulated time in ordinary frames',()=>{
  for(const speed of [1,2,4]){
    const frames=new SimulationFrames()
    let seconds=0
    for(let i=0;i<60;i++)frames.advance(1/60,speed,step=>{seconds+=step;return true},()=>0)
    assert(Math.abs(seconds-speed)<1e-9)
  }
})

test('a slow tick yields to rendering and carries bounded debt to later frames',()=>{
  const frames=new SimulationFrames()
  let wall=0,ticks=0
  for(let i=0;i<20;i++){
    const before=ticks
    frames.advance(.12,4,()=>{ticks++;wall+=10;return true},()=>wall)
    assert.equal(ticks-before,1)
  }
  const before=ticks
  frames.advance(0,4,()=>{ticks++;return true},()=>wall)
  assert.equal(ticks-before,5)
  frames.advance(0,4,()=>{ticks++;return true},()=>wall)
  assert.equal(ticks-before,8)
})

test('drops old round backlog and stops immediately at game over',()=>{
  const frames=new SimulationFrames()
  let calls=0
  frames.advance(.12,4,()=>{calls++;return false},()=>0)
  frames.advance(0,4,()=>{calls++;return true},()=>0)
  assert.equal(calls,1)
  frames.advance(.12,4,()=>true,()=>0)
  frames.reset()
  frames.advance(0,4,()=>{calls++;return true},()=>0)
  assert.equal(calls,1)
})
