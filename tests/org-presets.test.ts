import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld} from '../src/world.ts'
import {addPart,addTeam,appoint,changeTeamJob,efficiency,haulCapacity,newOfficer,nextPartName,nextTeamName,shownTeamEffects,teamJob} from '../src/organization.ts'
import {readGame,writeRound} from '../src/save.ts'

test('organization presets select valid real jobs and assign unique sequential labels without changing old teams',()=>{
  const world=createWorld(()=>.3,2)
  world.teams[0].name='내가 지은 팀'
  const goldA=addTeam(world,1,'gold')!
  const goldB=addTeam(world,1,'gold')!
  assert.equal(goldA.name,'금광채굴 A팀')
  assert.equal(goldB.name,'금광채굴 B팀')
  assert.equal(teamJob(world,goldB),'gold')
  assert.equal(nextTeamName(world,'gold'),'금광채굴 C팀')
  assert.equal(addTeam(world,2,'gold'),undefined)
  assert.equal(nextPartName(world,'mine'),'광산 B파트')
  const tunnels=addPart(world,'dig')!
  assert.equal(tunnels.name,'터널굴착파트')
  assert.equal(addTeam(world,tunnels.id,'iron'),undefined)
  const dig=addTeam(world,tunnels.id,'dig')!
  assert.equal(teamJob(world,dig),'dig')
  assert.equal(dig.name,'터널굴착 A팀')
  assert.equal(changeTeamJob(world,dig,'build'),false)
  assert.ok(changeTeamJob(world,goldB,'coal'))
  assert.equal(goldB.name,'석탄채굴 A팀')
  assert.equal(teamJob(world,goldB),'coal')
  assert.equal(world.workers[0].team,3)
  const storage=new Map<string,string>()
  writeRound({setItem:(key,value)=>storage.set(key,value)},world)
  const restored=readGame({getItem:key=>storage.get(key)??null}).world!
  assert.equal(restored.teams[0].name,'내가 지은 팀')
  assert.equal(teamJob(restored,restored.teams.find(t=>t.id===dig.id)),'dig')
})

test('visible effects respect job specialty and show only real extra hauling capacity',()=>{
  const world=createWorld(()=>.3,2)
  assert.equal(shownTeamEffects(world,world.teams[1]).some(x=>x.kind==='haul'),false)
  const gold=addTeam(world,1,'gold')!
  const oreLeader=newOfficer(world,'채굴장',{rarity:2,perks:[{id:16,value:30},{id:17,value:35}],
    traits:[],slot:null,attempts:0,pending:null})
  assert.ok(appoint(world,oreLeader,`team:${gold.id}`))
  const goldEffect=shownTeamEffects(world,gold).find(x=>x.kind==='mine')!
  assert.equal(goldEffect.label,'금 채굴')
  const actual=efficiency(world,gold.id,{kind:'mine',ore:0,depth:14})-1
  assert.equal(goldEffect.bonus,actual)
  const hauler=newOfficer(world,'운반장',{rarity:2,perks:[{id:60,value:34}],traits:[],slot:null,attempts:0,pending:null})
  assert.ok(appoint(world,hauler,'team:4'))
  const haul=shownTeamEffects(world,world.teams[1]).find(x=>x.kind==='haul')!
  assert.equal(haul.extraLoad,1)
  const amount=haulCapacity(world,efficiency(world,4,{kind:'haul',ore:0}))
  assert.equal(haul.extraLoad,amount-haulCapacity(world))
})
