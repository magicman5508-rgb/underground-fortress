import test from 'node:test'
import assert from 'node:assert/strict'
import {dragonMotion,dragonSkinPoint} from '../src/dragon-motion.ts'
import {tributeFlight,dragonArrival,dragonCollects,dragonDeparture} from '../src/dragon-visit.ts'

const m=(t:number)=>dragonMotion(t,tributeFlight(t)!,false)
test('airborne wings flex with multiple beats independent of the tail and body',()=>{
  const values=Array.from({length:30},(_,i)=>m(.15+i*.04))
  assert(Math.max(...values.map(p=>p.wing))>.8)
  assert(Math.min(...values.map(p=>p.wing))<-.8)
  const up=values.find(p=>p.wing>.9)!,down=values.find(p=>p.wing<-.9)!
  const y=(v:number,p:typeof up)=>dragonSkinPoint('flight',.93,v,482,234,p).y
  assert(y(.15,up)-y(.15,down)>80)
  assert(Math.abs(y(.85,up)-y(.85,down))<24)
  assert.notEqual(m(dragonDeparture+.18).wing,m(dragonDeparture+.44).wing)
})

test('landing settles the shoulders without sliding the feet, then the head bows toward the offering',()=>{
  const at=dragonArrival+.125
  assert(m(at).drop>.25)
  assert(Math.abs(m(at+.66).drop)<.05)
  const head=(t:number)=>dragonSkinPoint('perched',.035,.875,422,156,m(t))
  assert(head(2.23).y-head(dragonCollects+.12).y>15)
  assert(head(dragonCollects+.12).y<head(4.36).y)
  for(const u of [.21,.38,.57]){
    const foot=(t:number)=>dragonSkinPoint('perched',u,1,422,156,m(t))
    assert.deepEqual(foot(at),foot(2.9))
  }
})

test('motion reduction leaves the dragon painting undeformed',()=>{
  const t=dragonArrival+.4,motion=dragonMotion(t,tributeFlight(t,true)!,true)
  assert.deepEqual(dragonSkinPoint('perched',.25,.75,400,160,motion),{x:-100,y:40})
})
