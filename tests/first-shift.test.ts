import test from 'node:test'
import assert from 'node:assert/strict'
import {firstShift} from '../src/first-shift.ts'
import {payTribute,tributeReport} from '../src/expedition.ts'
import {addTunnel,createCampaignWorld,starterPassage,tick} from '../src/world.ts'

test('first shift goes from the first excavation to payment through real hauling',()=>{
  for(const seed of [.11,.23,.37,.71,.9]){
    const world=createCampaignWorld(()=>seed)
    const stage=(digging=true)=>firstShift({
      over:world.over,tribute:world.tribute,hasTunnel:world.tunnels.length>0,digging,report:tributeReport(world),
    })
    assert.equal(stage(false),'dig')
    assert.equal(stage(),'aim')
    const a=starterPassage[0]
    for(const dir of [-1,1])assert(addTunnel(world,[a,{x:a.x,y:a.y+35},{x:a.x+dir*100,y:a.y+58}],'all'))
    assert.equal(stage(),'collect')
    for(let i=0;i<2500&&stage()==='collect';i++)tick(world,.2)
    assert.equal(stage(),'offer')
    assert((tributeReport(world).resources[0].staged??0)>0)
    assert(payTribute(world))
    assert.equal(world.tribute,1)
    assert.equal(stage(),undefined)
  }
})

test('finished rounds show no tutorial even if their last saved tribute was affordable',()=>{
  const world=createCampaignWorld(()=>.23)
  world.over=true
  assert.equal(firstShift({over:world.over,tribute:0,hasTunnel:false,digging:false,
    report:{day:5,resources:[{name:'흙',required:30,available:30,missing:0}]}}),undefined)
})
