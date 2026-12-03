import test from 'node:test'
import assert from 'node:assert/strict'
import {forgeCrewStatus} from '../src/forge-crew.ts'
import {forgeWorkstations} from '../src/facilities.ts'
import {warehouseIngotCapacity} from '../src/warehouse.ts'
import {createCampaignWorld,idAt,tick} from '../src/world.ts'

test('forge roster reports only workers at their own real stations, not travelers, haulers or overflow',()=>{
  const world=createCampaignWorld(()=>.3)
  world.forge={kind:1,anchor:idAt(22,5),progress:42,queue:[],work:0}
  const team=world.teams.find(t=>t.job==='smelt')!
  const [first,second,overflow,visitor]=world.workers
  for(const smith of [first,second,overflow])smith.team=team.id
  const [one,two]=forgeWorkstations(world)
  first.at=one.at
  second.at=two.at
  second.next=two.at+1
  visitor.at=overflow.at=two.at
  first.status='굴착 중'
  second.status=visitor.status=overflow.status='제련 중'
  assert.deepEqual(forgeCrewStatus(world),[
    {state:'idle',worker:{id:first.id,name:first.name}},
    {state:'vacant'},
  ])
  second.next=null
  second.at=one.at
  assert.equal(forgeCrewStatus(world)[1].state,'vacant')
  second.at=two.at
  assert.deepEqual(forgeCrewStatus(world).map(slot=>slot.worker?.id),[first.id,second.id])
  tick(world,.05)
  assert.equal(first.status,'제련 예약 대기')
  assert.equal(second.status,'제련 예약 대기')
  assert.equal(overflow.status,'제련소 작업 자리 대기')
  world.forge.progress=41
  assert.deepEqual(forgeCrewStatus(world),[])
})

test('an arrived blacksmith reports queue, material, storage and global pause states immediately',()=>{
  const world=createCampaignWorld(()=>.3)
  world.forge={anchor:idAt(22,5),progress:25,queue:[],work:0}
  const worker=world.workers[0]
  worker.team=world.teams.find(t=>t.job==='smelt')!.id
  worker.at=forgeWorkstations(world)[0].at
  const action={type:1,count:1,pending:1}
  world.forge.queue.push(action)
  assert.equal(forgeCrewStatus(world)[0].state,'materials')
  action.pending=0
  assert.equal(forgeCrewStatus(world)[0].state,'working')
  assert.equal(forgeCrewStatus(world,true)[0].state,'paused')
  world.ingots[1]=warehouseIngotCapacity(world)[1]
  assert.equal(forgeCrewStatus(world)[0].state,'storage')
})
