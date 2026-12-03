import test from 'node:test'
import assert from 'node:assert/strict'
import {teamActivity} from '../src/team-activity.ts'
import {createCampaignWorld,createWorld} from '../src/world.ts'
import {addTeam} from '../src/organization.ts'

test('field report lists each team separately and counts mixed statuses',()=>{
  const w=createCampaignWorld(()=>.35)
  w.workers[0].status='지속 채굴 중'
  w.workers[1].status='지속 채굴 중'
  w.workers[2].status='굴착 중 · 선두'
  w.workers[3].status='굴착 지원'
  w.workers[4].status='창고로 운반'
  w.workers[5].status='수거할 적치물 없음'
  const otherTeam=addTeam(w,1,'iron')!
  assert.deepEqual(teamActivity(w).map(({name,workers,status})=>[name,workers,status]),[
    ['철광채굴 A팀',1,'채굴 중'],
    ['터널굴착 A팀',2,'굴착 중 1명 · 굴착 지원 1명'],
    ['운반 A팀',2,'운반 중 1명 · 적치물 대기 1명'],
    ['시설건설 A팀',2,'작업 대기'],
    ['석탄채굴 A팀',1,'채굴 중'],
    ['구리광채굴 A팀',1,'작업 대기'],
    ['금광채굴 A팀',1,'작업 대기'],
    ['제련 A팀',0,'인원 없음'],
    ['제련보급 A팀',0,'인원 없음'],
    [otherTeam.name,0,'인원 없음'],
  ])
})
test('older rounds still report actual teams and identify an ore blockage as waiting, not excavating',()=>{
  const w=createWorld(()=>.35,2)
  w.workers[0].status='광맥으로 굴착 중단 · 관통 채굴 대기'
  w.workers[1].status='광맥으로 굴착 중단'
  assert.deepEqual(teamActivity(w).map(({name,workers,status})=>[name,workers,status]),[
    ['굴착팀',2,'광맥 앞 대기'],['제1운반팀',1,'작업 대기'],
  ])
})
