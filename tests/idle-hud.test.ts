import test from 'node:test'
import assert from 'node:assert/strict'
import {idleActivity,teamActivity,waitingTeamsFirst,workerWaiting} from '../src/team-activity.ts'
import {createCampaignWorld,type Worker} from '../src/world.ts'

test('the map summary shows unassigned workers and only waiting teams, with partial counts',()=>{
  const world=createCampaignWorld(()=>.35)
  const [mine,dig,haul,build]=world.teams
  const inTeam=(id:number)=>world.workers.filter(worker=>worker.team===id)
  const [waiting]=inTeam(mine.id)
  const working=inTeam(world.teams.find(team=>team.job==='coal')!.id)[0]
  working.team=mine.id
  for(const worker of world.workers.filter(w=>w.team===10||w.team===11))worker.status='채굴 중'
  waiting.status='작업 명령 대기'
  working.status='채굴 중'
  for(const worker of inTeam(dig.id))worker.status='광맥으로 굴착 중단 · 관통 채굴 대기'
  for(const worker of inTeam(haul.id))worker.status='적치장으로 이동'
  for(const worker of inTeam(build.id))worker.status='숙소 건설 중'
  inTeam(build.id)[0].team=null
  assert.deepEqual(idleActivity(world),{
    unassigned:1,
    teams:[
      {id:mine.id,name:mine.name,workers:2,waiting:1},
      {id:dig.id,name:dig.name,workers:2,waiting:2},
    ],
  })
})

test('a stale waiting status cannot hide moving or loaded workers; real constraints do count',()=>{
  const worker={status:'대기',next:null,load:null} as Pick<Worker,'status'|'next'|'load'|'forgeCargo'>
  assert.ok(workerWaiting(worker))
  assert.ok(workerWaiting({...worker,status:'제련 자재 도착 대기'}))
  assert.ok(workerWaiting({...worker,status:'광석 적치 공간 가득 참 · 운반 대기'}))
  assert.ok(!workerWaiting({...worker,next:42}))
  assert.ok(!workerWaiting({...worker,load:{type:1,count:1}}))
  assert.ok(!workerWaiting({...worker,forgeCargo:{order:1,type:1,count:1}}))
  assert.ok(!workerWaiting({...worker,status:'굴착 지원'}))
  assert.ok(!workerWaiting({...worker,status:'관통 채굴 중'}))
  assert.ok(!workerWaiting({...worker,status:'숙소 건설 중'}))
})


test('expanded activity uses the compact waiting tally and prioritizes full and partial waiting',()=>{
  const world=createCampaignWorld(()=>.35)
  const [mine,dig,haul,build]=world.teams
  const members=(id:number)=>world.workers.filter(worker=>worker.team===id)
  for(const worker of world.workers.filter(w=>[5,9,10,11].includes(w.team!)))worker.status='채굴 중'
  members(dig.id)[0].status='작업 명령 대기'
  members(dig.id)[1].status='굴착 중'
  for(const worker of members(haul.id))worker.status='수거할 적치물 없음'
  for(const worker of members(build.id))worker.status='숙소 건설 중'
  const teams=teamActivity(world)
  const highlighted=waitingTeamsFirst(teams).filter(team=>team.waiting>0)
  assert.deepEqual(highlighted.map(({id,waiting,workers})=>[id,waiting,workers]),[
    [haul.id,2,2],[dig.id,1,2],
  ])
  assert.equal(highlighted[0].status,'적치물 대기')
  assert.deepEqual(teams.filter(team=>team.waiting>0).map(({id,waiting})=>[id,waiting]),
    idleActivity(world).teams.map(({id,waiting})=>[id,waiting]))
  assert.equal(waitingTeamsFirst(teams)[2].id,mine.id)
  assert.ok(teams.filter(team=>!team.workers).every(team=>!team.waiting))
})
