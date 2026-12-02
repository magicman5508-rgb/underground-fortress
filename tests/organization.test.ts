import test from 'node:test'
import assert from 'node:assert/strict'
import {addMineOrder,addRoom,addWorker,addTunnel,cellCenter,createWorld,idAt,terrainFor,tick,miningTarget,type World} from '../src/world.ts'
import {balanceOreReserves} from '../src/ore-ground.ts'
import {craft,equip,payTribute,resurrect,snapshot,smelt,tributeSchedule} from '../src/expedition.ts'
import {recruit,type Profile} from '../src/recruit.ts'
import {appoint,buildHousing,comparisons,crowdFactor,discardCards,dismiss,drawCards,efficiency,housingCapacity,
  housingReady,hireWorkers,keepCard,moveWorkers,newOfficer,officerAt,optionActive,removeHousing,removePart,
  removeTeam,reserveLimit,teamLimit,teamSize} from '../src/organization.ts'
import {readGame,saveKey} from '../src/save.ts'

const advance=(world:World,seconds:number)=>{
  for(let time=0;time<seconds*20;time++)tick(world,.05)
}
const profile=(value:number,id=17):Profile=>({
  ...recruit(()=>0),perks:[{id,value},...Array.from({length:4},(_,i)=>({id:40+i,value:0}))],
})

test('four interchangeable starting workers and one fixed officer; team movement and deletion retain manpower',()=>{
  const a=createWorld(()=>.3),b=createWorld(()=>.7)
  assert.equal(a.workers.length,4)
  assert.equal(housingCapacity(a),4)
  assert.equal(a.officers.length,1)
  assert.deepEqual(a.officers,b.officers)
  assert.ok(a.workers.every(w=>!('profile' in w)&&!('pickaxe' in w)&&!('rarity' in w)))
  assert.equal(efficiency(a,a.workers[0].team,{kind:'mine',ore:1}),efficiency(a,a.workers[1].team,{kind:'mine',ore:1}))
  assert.ok(moveWorkers(a,null,3,1))
  assert.equal(teamSize(a,3),3)
  assert.ok(moveWorkers(a,3,4,2))
  assert.equal(teamSize(a,4),3)
  const leader=newOfficer(a,'감독',profile(50))
  assert.ok(appoint(a,leader,'team:4'))
  assert.ok(addTunnel(a,[cellCenter(idAt(19,5)),cellCenter(idAt(19,7))],'t4'))
  assert.ok(removeTeam(a,4))
  assert.equal(a.workers.length,4)
  assert.equal(teamSize(a,null),3)
  assert.equal(leader.position,null)
  assert.ok(!a.orders.some(o=>o.target==='t4'))
  assert.ok(removePart(a,1))
  assert.equal(teamSize(a,null),4)
})

test('lodgings require a completed compatible room and construction labor; removing beds keeps employees',()=>{
  const w=createWorld(()=>.3),anchor=idAt(18,6)
  w.stock[4]=6;w.stock[6]=30
  assert.equal(buildHousing(w,anchor,0),false)
  assert.equal(hireWorkers(w,1),false)
  assert.ok(addRoom(w,[anchor,idAt(19,6)],'all'))
  advance(w,65)
  assert.ok(w.cells[anchor].room)
  assert.ok(buildHousing(w,anchor,0))
  assert.equal(buildHousing(w,anchor,0),false)
  assert.equal(housingCapacity(w),4)
  advance(w,42)
  assert.ok(housingReady(w.housing[0]))
  assert.equal(housingCapacity(w),8)
  assert.equal(hireWorkers(w,5),false)
  assert.ok(hireWorkers(w,1))
  assert.equal(teamSize(w,null),2)
  assert.ok(removeHousing(w,w.housing[0].id))
  assert.equal(housingCapacity(w),4)
  assert.equal(w.workers.length,5)
  assert.equal(hireWorkers(w,1),false)
})

test('four starters can earn the first tribute, a room, a lodging and an extra worker from actual excavation',()=>{
  const w=createWorld(()=>.3)
  assert.ok(moveWorkers(w,null,4,1))
  const anchor=idAt(17,6)
  assert.ok(addRoom(w,[anchor,idAt(18,6),idAt(19,6),idAt(20,6)],'t3'))
  advance(w,120)
  assert.ok(payTribute(w))
  assert.ok(buildHousing(w,anchor,0))
  advance(w,45)
  assert.ok(hireWorkers(w,1))
  assert.equal(w.workers.length,5)
  assert.equal(w.coins,85)
  assert.equal(w.ingots[0],0)
})

test('worker batches charge the same per-person fee and free beds without changing the officer roster',()=>{
  const w=createWorld(()=>.3)
  const room=[]
  for(let y=6;y<=7;y++)for(let x=17;x<=20;x++)room.push(idAt(x,y))
  assert.ok(addRoom(w,room,'all'))
  advance(w,135)
  w.coins=500;w.stock[6]=32;w.stock[4]=8;w.ingots[1]=5
  assert.ok(buildHousing(w,idAt(17,6),2))
  advance(w,82)
  assert.equal(housingCapacity(w),20)
  w.stock[4]=10
  assert.ok(hireWorkers(w,10))
  assert.equal(w.coins,180)
  assert.equal(w.stock[4],0)
  w.stock[4]=6
  assert.ok(hireWorkers(w,5))
  assert.equal(w.coins,80)
  assert.equal(teamSize(w,null),16)
  assert.equal(w.officers.length,1)
  assert.equal(hireWorkers(w,5),false)
})

test('slot exclusivity, transfer, vacancy and additive 10/30/50 weights with a 100 percent cap',()=>{
  const w=createWorld()
  w.officers[0].profile=profile(50)
  const part=newOfficer(w,'파트장',profile(50)),team=newOfficer(w,'팀장',profile(50))
  assert.ok(appoint(w,part,'part:1'))
  assert.ok(appoint(w,team,'team:3'))
  assert.equal(officerAt(w,'leader')?.id,w.officers[0].id)
  assert.equal(officerAt(w,'part:1')?.id,part.id)
  assert.equal(officerAt(w,'team:3')?.id,team.id)
  const iron={kind:'mine',ore:1} as const
  assert.equal(efficiency(w,3,iron),1.45)
  assert.equal(efficiency(w,4,iron),1.05)
  assert.ok(moveWorkers(w,3,4,1))
  assert.equal(efficiency(w,4,iron),1.05)
  assert.ok(appoint(w,team,'team:4'))
  assert.equal(efficiency(w,3,iron),1.2)
  assert.equal(efficiency(w,4,iron),1.3)
  assert.ok(appoint(w,team,null))
  assert.equal(efficiency(w,4,iron),1.05)
  assert.ok(appoint(w,part,null))
  assert.ok(appoint(w,w.officers[0],null))
  assert.equal(efficiency(w,3,iron),1)
  assert.equal(w.workers.length,4)
  assert.equal(w.officers.filter(o=>o.position===null).length,reserveLimit)
  for(const officer of w.officers){
    officer.profile.perks=[16,20,21,23,59].map(id=>({id,value:70}))
  }
  assert.ok(appoint(w,w.officers[0],'leader'))
  assert.ok(appoint(w,part,'part:1'))
  assert.ok(appoint(w,team,'team:3'))
  assert.equal(efficiency(w,3,{kind:'mine',ore:0,depth:8}),2)
  assert.equal(optionActive(40),false)
  const turf=[cellCenter(idAt(19,5)),cellCenter(idAt(19,7))]
  assert.ok(addTunnel(w,turf,'t3'))
  const work=w.orders[0]
  assert.ok(appoint(w,team,'leader'))
  assert.equal(w.officers.filter(o=>o.position==='leader').length,1)
  assert.equal(w.orders[0],work)
})

test('independent 1, 5 and 10 card draws cost one ingot of each per card; results persist without auto replacement',()=>{
  const w=createWorld(),founder=w.officers[0]
  w.ingots=[32,32,32]
  for(const count of [1,5,10,5,10] as const){
    const before=w.ingots.slice()
    let calls=0
    assert.ok(drawCards(w,count,()=>{calls++;return 0}))
    assert.equal(calls,count*11)
    assert.deepEqual(w.ingots,before.map(value=>value-count))
    assert.equal(w.cards.length,count)
    assert.ok(w.cards.every(card=>card.profile.rarity===0&&new Set(card.profile.perks.map(p=>p.id)).size===5))
    assert.equal(w.officers[0],founder)
    assert.equal(drawCards(w,1),false)
    const save=JSON.stringify(w)
    assert.deepEqual(readGame({getItem:key=>key===saveKey?save:null}).world?.cards,w.cards)
    const cost=w.ingots.slice()
    assert.ok(discardCards(w,w.cards.map(card=>card.id)))
    assert.deepEqual(w.ingots,cost)
  }
  assert.equal(drawCards(w,5),false)
  assert.ok(drawCards(w,1,()=>.99995))
  assert.equal(w.cards[0].profile.rarity,4)
  assert.ok(w.cards[0].profile.traits.length>=2)
})

test('replacement estimates use the actual team formula; locks, capacity and player choices protect the roster',()=>{
  const w=createWorld(),old=w.officers[0]
  old.profile=profile(10)
  w.ingots=[10,10,10]
  assert.ok(drawCards(w,5,()=>.2))
  const candidate=w.cards[0]
  candidate.profile=profile(50)
  const report=comparisons(w,candidate).find(c=>c.slot.id==='leader')!
  assert.equal(report.incumbent?.id,old.id)
  assert.equal(report.duty.label,'철 채굴')
  assert.ok(Math.abs(report.delta-(1.05/1.01-1))<1e-8)
  old.locked=true
  assert.equal(keepCard(w,candidate.id,'leader',true),false)
  assert.equal(dismiss(w,old),false)
  old.locked=false
  w.stock[4]=4
  assert.ok(craft(w,0,()=>.4))
  assert.ok(equip(w,old,w.pickaxes[0].id))
  assert.equal(keepCard(w,candidate.id,'leader',false),false)
  assert.ok(keepCard(w,candidate.id,'leader',true))
  assert.equal(w.pickaxes.length,1)
  assert.ok(w.officers.every(o=>o.pickaxe===null))
  for(const c of w.cards.slice(0,3))assert.ok(keepCard(w,c.id))
  assert.equal(keepCard(w,w.cards[0].id),false)
  assert.ok(keepCard(w,w.cards[0].id,'team:3'))
})

test('officer equipment only contributes its weighted share and revival keeps one locked officer without gear',()=>{
  const w=createWorld(),o=newOfficer(w,'채굴장',profile(0))
  assert.ok(appoint(w,o,'team:3'))
  w.stock[4]=4
  assert.ok(craft(w,0,()=>0))
  assert.ok(equip(w,o,w.pickaxes[0].id))
  const naked=efficiency(w,4,{kind:'dig'})
  const equipped=efficiency(w,3,{kind:'dig'})
  assert.ok(equipped>naked&&equipped-naked<.02)
  assert.ok(appoint(w,o,null))
  assert.equal(o.pickaxe,null)
  assert.equal(w.pickaxes.length,1)
  o.profile=recruit(()=>.99995)
  o.profile.slot=2;o.profile.attempts=4
  const legacy=snapshot(o)
  const next=createWorld()
  next.altar=true;next.ingots[2]=2
  assert.ok(resurrect(next,legacy))
  assert.equal(next.workers.length,4)
  assert.equal(next.officers[1].locked,true)
  assert.equal(next.officers[1].pickaxe,null)
  assert.equal(next.officers[1].position,null)
  assert.deepEqual(next.officers[1].profile,legacy.profile)
  assert.equal(resurrect(next,legacy),false)
})

test('crowding uses shared per-vein arrival ranks and combines with officer effects',()=>{
  assert.deepEqual([1,9,10,14,15,19,20,31].map(crowdFactor),[1,1,.7,.7,.5,.5,.3,.3])
  const w=structuredClone(createWorld(()=>.3))
  w.officers=[]
  w.workers=[]
  w.parts=[{id:1,name:'광산',role:'mine'}]
  w.teams=[{id:3,part:1,name:'동팀',job:'iron'},{id:4,part:1,name:'서팀',job:'iron'}]
  for(const cell of w.cells)cell.vein=null
  for(let x=14;x<27;x++){
    w.cells[idAt(x,8)].room=true
    w.cells[idAt(x,9)].vein=0
  }
  w.cells[idAt(19,6)].room=true;w.cells[idAt(19,7)].room=true
  w.veins=[{id:0,ore:1,anchor:idAt(19,9),size:13,initial:0,remaining:0,discovered:true}]
  balanceOreReserves(w,terrainFor(w))
  const officer=newOfficer(w,'철 감독',profile(50))
  assert.ok(appoint(w,officer,'team:3'))
  const nav=terrainFor(w).id(cellCenter(idAt(19,8)))
  for(let i=0;i<22;i++)addWorker(w,i%2?4:3).at=nav
  assert.ok(addMineOrder(w,0))
  advance(w,3)
  const miners=w.workers.filter(w=>miningTarget(w)!==undefined).sort((a,b)=>a.crowd!.serial-b.crowd!.serial)
  assert.ok(miners.length>=20)
  const before=miners.map(w=>w.mining!.work)
  tick(w,.05)
  for(const [index,worker] of miners.entries()){
    const expected=.05*crowdFactor(index+1)*(worker.team===3?1.25:1)
    assert.ok(Math.abs(worker.mining!.work-before[index]-expected)<1e-7)
  }
})

test('200 workers retain full simulation with team caps and compact roster state',()=>{
  const w=createWorld(()=>.3)
  w.teams=[]
  w.workers=[]
  for(let i=0;i<10;i++){
    const id=100+i
    w.teams.push({id,name:'팀 '+id,part:i<8?1:2,job:i<8?'dig':'haul'})
    for(let j=0;j<teamLimit;j++)addWorker(w,id)
  }
  const start=performance.now()
  for(let i=0;i<5;i++){
    const x=16+i
    assert.ok(addTunnel(w,[cellCenter(idAt(x,5)),cellCenter(idAt(x,8))],'t'+(100+i)))
  }
  advance(w,8)
  const elapsed=performance.now()-start
  console.log('200 workers, 160 ticks in '+Math.round(elapsed)+' ms')
  assert.equal(w.workers.length,200)
  assert.ok(w.tunnels.every(t=>t.opened>0))
  assert.ok(w.workers.every(w=>!('profile' in w)))
  assert.equal(moveWorkers(w,100,101,1),false)
  assert.equal(JSON.parse(JSON.stringify(w)).workers.length,200)
})

test('one card consumes only ingots left over after a gold tribute and cannot spend reserved inventory automatically',()=>{
  const w=createWorld()
  w.tribute=4
  const due=tributeSchedule[4]
  w.ingots=[...due.ingots]
  assert.ok(drawCards(w,1,()=>.6))
  assert.equal(payTribute(w),false)
  assert.ok(discardCards(w,w.cards.map(c=>c.id)))
  for(let i=0;i<3;i++){w.stock[i]=1;w.stock[3]=1;assert.ok(smelt(w,i,1))}
  assert.ok(payTribute(w))
  assert.equal(w.tribute,5)
})
