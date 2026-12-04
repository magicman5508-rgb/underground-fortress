import test from 'node:test'
import assert from 'node:assert/strict'
import {createCampaignWorld,createWorld} from '../src/world.ts'
import {addPart,addTeam,appoint,changeTeamJob,efficiency,haulCapacity,newOfficer,nextPartName,nextTeamName,shownTeamEffects,teamJob} from '../src/organization.ts'
import {readGame,writeRound} from '../src/save.ts'

test('organization presets select valid real jobs and assign unique sequential labels without changing old teams',()=>{
  const world=createWorld(()=>.3,2)
  world.teams[0].name='내가 지은 팀'
  const goldA=addTeam(world,1,'gold')!
  const goldB=addTeam(world,1,'gold')!
  assert.equal(goldA.name,'금광채굴팀')
  assert.equal(goldB.name,'금광채굴팀 2')
  assert.equal(teamJob(world,goldB),'gold')
  assert.equal(nextTeamName(world,'gold'),'금광채굴팀 3')
  assert.equal(addTeam(world,2,'gold'),undefined)
  assert.equal(nextPartName(world,'mine'),'광산 B파트')
  const tunnels=addPart(world,'dig')!
  assert.equal(tunnels.name,'터널굴착파트')
  assert.equal(addTeam(world,tunnels.id,'iron'),undefined)
  const dig=addTeam(world,tunnels.id,'dig')!
  assert.equal(teamJob(world,dig),'dig')
  assert.equal(dig.name,'터널굴착팀')
  assert.equal(changeTeamJob(world,dig,'build'),false)
  assert.ok(changeTeamJob(world,goldB,'coal'))
  assert.equal(goldB.name,'석탄채굴팀')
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

test('existing preset names migrate without changing ids, organization assignments or custom labels',()=>{
  const w=createCampaignWorld(()=>.2)
  const a=w.teams.find(t=>t.job==='haul')!
  a.name='운반 A팀'
  const b=addTeam(w,a.part,'haul')!
  b.name='운반 B팀'
  const custom=addTeam(w,a.part,'haul')!
  custom.name='야간 A팀'
  const officer=w.officers[0]
  officer.position=`part:${a.part}`
  const loaded=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert.deepEqual(loaded.teams.filter(t=>t.job==='haul').map(t=>[t.id,t.name]),[[a.id,'운반팀'],[b.id,'운반팀 2'],[custom.id,'야간 A팀']])
  assert.equal(loaded.officers[0].position,officer.position)
  assert.deepEqual(loaded.workers.map(p=>p.team),w.workers.map(p=>p.team))
})
