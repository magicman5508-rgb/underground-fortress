import test from 'node:test'
import assert from 'node:assert/strict'
import {forgeProductionTiming,forgeProgressPercent,forgeUnitSeconds,forgeWorkstations} from '../src/facilities.ts'
import {coreOption} from '../src/recruit.ts'
import {readGame} from '../src/save.ts'
import {createCampaignWorld,createWorld,idAt,tick} from '../src/world.ts'

test('one staffed station takes 30 game seconds, and an old saved partial job keeps its percent',()=>{
  const world=createCampaignWorld(()=>.35)
  world.officers=[]
  world.forge={anchor:idAt(22,5),progress:25,queue:[{type:1,count:2}],work:7.5}
  const team=world.teams.find(t=>t.job==='smelt')!
  const worker=world.workers[0]
  worker.team=team.id
  worker.at=forgeWorkstations(world)[0].at

  const saved=readGame({getItem:()=>JSON.stringify(world)}).world!
  assert.equal(saved.forge!.work,7.5)
  assert.equal(forgeProgressPercent(saved.forge!.work),50)
  assert.deepEqual(forgeProductionTiming(saved),{secondsPerUnit:30,nextSeconds:15})
  tick(saved,14)
  assert.equal(saved.ingots[1],0)
  assert.ok(Math.abs(forgeProductionTiming(saved)!.nextSeconds-1)<1e-7)
  tick(saved,1)
  assert.equal(saved.ingots[1],1)
  tick(saved,29)
  assert.equal(saved.ingots[1],1)
  tick(saved,1)
  assert.equal(saved.ingots[1],2)
  assert.equal(forgeProductionTiming(saved),undefined)
})

test('live estimates use physically arrived smiths, appointment bonuses and forge upgrades, not travelers',()=>{
  const world=createCampaignWorld(()=>.35)
  const team=world.teams.find(t=>t.job==='smelt')!
  world.officers[0].position=`part:${team.part}`
  world.officers[0].profile.perks=[{id:coreOption.smelt,value:40}]
  world.forge={kind:2,level:4,anchor:idAt(22,5),progress:35,queue:[{type:1,count:2,pending:0}],work:3}
  const [first,second,traveler]=world.workers
  for(const smith of [first,second,traveler])smith.team=team.id
  const [a,b,c]=forgeWorkstations(world)
  first.at=a.at;second.at=b.at;traveler.at=c.at
  traveler.next=c.at+1
  const exact=30/(2.24*1.15)
  const timing=forgeProductionTiming(world)!
  assert.ok(Math.abs(timing.secondsPerUnit-exact)<1e-8)
  assert.ok(Math.abs(timing.nextSeconds-exact*.8)<1e-8)
  tick(world,1)
  assert.ok(Math.abs(world.forge.work-(3+2.24*1.15/2))<1e-8)
  assert.equal(forgeProductionTiming(world,true),undefined)
  world.forge.queue[0].pending=2
  assert.equal(forgeProductionTiming(world),undefined)
  world.forge.queue[0].pending=0
  world.ingots[1]=100
  assert.equal(forgeProductionTiming(world),undefined)
  world.ingots[1]=0
  for(const smith of [first,second,traveler])smith.team=null
  assert.equal(forgeProductionTiming(world),undefined)
  const old=createWorld(()=>.35,2)
  old.forge={anchor:idAt(22,5),progress:25,queue:[{type:1,count:1}],work:0}
  assert.equal(forgeUnitSeconds(old,1),15)
  assert.deepEqual(forgeProductionTiming(old),{secondsPerUnit:15,nextSeconds:15})
})
