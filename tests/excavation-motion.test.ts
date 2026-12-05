import test from 'node:test'
import assert from 'node:assert/strict'
import {excavationChips,excavationMotion,impactPhase} from '../src/excavation-motion.ts'

test('heavy swing winds up, hits the work face, and drops back to its rest pose',()=>{
  const at=(phase:number,facing=1)=>excavationMotion(phase/1.45,0,0,facing,'dig')
  assert(at(.50).angle<at(.28).angle)
  assert(at(.50,-1).angle>0)
  assert.equal(at(.55).impact,undefined)
  assert(Math.abs(at(impactPhase+.0001).angle)<.005)
  assert(at(impactPhase+.02).lean>1)
  assert(at(.98).impact!>.9)
  assert.equal(at(.997).impact,undefined)
  assert.deepEqual(excavationMotion(.81,40,1,1,'mine',true),{angle:1,lean:0,impact:undefined})
})

test('chips kick back from the face and fade with a deterministic small budget',()=>{
  for(const direction of [0,Math.PI/2,Math.PI]){
    const a=excavationChips(.3,9,direction),b=excavationChips(.9,9,direction)
    assert.equal(a.length,5)
    assert.deepEqual(a,excavationChips(.3,9,direction))
    for(let i=0;i<5;i++){
      assert(b[i].alpha<a[i].alpha)
      if(direction===0)assert(b[i].x<a[i].x)
      if(direction===Math.PI)assert(b[i].x>a[i].x)
    }
  }
})
