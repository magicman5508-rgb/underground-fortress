import test from 'node:test'
import assert from 'node:assert/strict'
import {addBoreOrder,addMineOrder,addRoom,addTunnel,cellCenter,createCampaignWorld,createWorld,idAt,isDigOrder,setOrderTarget,soilResource,surface,teamsForOrder,terrainFor,tick,type World} from '../src/world.ts'
import {addTeam,buildHousing,changeTeamJob,housingCapacity,housingOccupancy,housingReady,teamSize} from '../src/organization.ts'
import {balanceOreReserves,oreGround,tileReserve} from '../src/ore-ground.ts'
import {readGame} from '../src/save.ts'

const advance=(w:World,max:number,done=()=>false)=>{
  for(let i=0;i<max*20&&!done();i++)tick(w,.05)
}
const tunnel=[cellCenter(idAt(19,5)),cellCenter(idAt(19,12))]
const openingSoil=[[0,0],[-6,62],[-13,87],[16,108],[55,105],[84,103],[102,85]]
  .map(([x,y])=>({x:tunnel[0].x+x,y:tunnel[0].y+y}))

test('new campaigns start with one miner per ore and preserve rosters and housing for both older round types',()=>{
  const w=createCampaignWorld(()=>.3)
  assert.deepEqual(w.parts.map(part=>part.role),['mine','dig','haul','build','smelt'])
  assert.deepEqual(w.teams.filter(team=>team.part===1).map(team=>[team.job,teamSize(w,team.id)]),
    [['iron',1],['coal',1],['copper',1],['gold',1]])
  assert.deepEqual(w.teams.filter(team=>team.part!==1).map(team=>teamSize(w,team.id)),[2,2,2,0,0])
  assert.equal(new Set(w.workers.map(worker=>worker.at)).size,10)
  assert.ok(w.workers.every(worker=>terrainFor(w).open[worker.at]))
  assert.equal(w.workers.length,housingCapacity(w))
  assert.equal(housingCapacity(w),10)
  assert.equal(w.officers.length,1)
  assert.equal(new Set([...w.parts,...w.teams,...w.workers,...w.officers].map(x=>x.id)).size,25)
  assert.equal(addTeam(w,1,'mixed'),undefined)
  assert.equal(addTeam(w,1,'dig'),undefined)
  assert.equal(changeTeamJob(w,w.teams[0],'dig'),false)
  const old=createWorld(()=>.3,2)
  assert.deepEqual(readGame({getItem:()=>JSON.stringify(old)}).world,old)
  assert.equal(housingCapacity(old),4)
  assert.equal(old.teams[0].job,'mixed')
  assert.ok(addTunnel(old,openingSoil,'t3'))
  const prior=createWorld(()=>.3,2,true,true)
  const restored=readGame({getItem:()=>JSON.stringify(prior)}).world!
  assert.deepEqual(restored,prior)
  assert.equal(housingCapacity(restored),8)
  assert.equal(prior.teams[0].job,'mine')
  const saved=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert.equal(saved.specializedRoles,true)
  assert.equal(housingCapacity(saved),10)
})

test('tunnel and room orders reject non-digging teams and only diggers excavate even on an all-team order',()=>{
  const w=createCampaignWorld(()=>.3)
  assert.deepEqual(teamsForOrder(w,'tunnel').map(t=>t.id),[6])
  assert.equal(addTunnel(w,openingSoil,'t5'),false)
  assert.equal(addRoom(w,[idAt(19,6)],'t8'),false)
  assert.ok(addTunnel(w,openingSoil,'all'))
  assert.equal(setOrderTarget(w,w.orders[0].id,'t5'),false)
  const diggers=w.workers.filter(worker=>worker.team===6)
  for(const worker of diggers)worker.team=null
  advance(w,16)
  assert.equal(w.tunnels[0].opened,0)
  for(const worker of diggers)worker.team=6
  advance(w,130,()=>w.stock[soilResource]+(w.tributeAltar?.items.find(x=>x.index===soilResource)?.count??0)>=30)
  assert.ok(w.tunnels[0].opened>0)
  assert.ok(w.stock[soilResource]+(w.tributeAltar?.items.find(x=>x.index===soilResource)?.count??0)>=30)
  assert.ok(w.workers.filter(worker=>worker.team===5).every(worker=>!worker.status.includes('굴착')))
  assert.ok(w.workers.filter(worker=>worker.team===8).every(worker=>!worker.status.includes('굴착')))
})

test('when a digger finds ore, only mining crews remove it and the same tunnel crew can continue',()=>{
  const w=structuredClone(createCampaignWorld(()=>.35))
  for(const cell of w.cells)cell.vein=null
  const anchor=idAt(19,8)
  w.cells[anchor].vein=0
  w.veins=[{id:0,ore:1,size:1,initial:0,remaining:0,discovered:false,anchor}]
  w.oreBaseline=[1]
  balanceOreReserves(w,terrainFor(w))
  assert.ok(addTunnel(w,tunnel,'t6'))
  advance(w,100,()=>w.veins[0].discovered)
  const order=w.orders.find(isDigOrder)!
  assert.ok(order.waiting)
  assert.equal(addMineOrder(w,0,'t6'),false)
  assert.deepEqual(teamsForOrder(w,'mine',1).map(t=>t.id),[5])
  assert.ok(addBoreOrder(w,order.id))
  assert.equal(w.orders.find(o=>o.kind==='bore')?.target,'all')
  assert.equal(setOrderTarget(w,order.id,'t6'),true)
  assert.equal(w.orders.find(o=>o.kind==='bore')?.target,'all')
  const opened=w.tunnels[0].opened
  const miners=w.workers.filter(worker=>worker.team===5)
  for(const worker of miners)worker.team=null
  const remain=w.veins[0].remaining
  advance(w,55)
  assert.equal(w.veins[0].remaining,remain)
  assert.equal(w.tunnels[0].opened,opened)
  for(const worker of miners)worker.team=5
  advance(w,70,()=>w.veins[0].remaining<remain)
  assert.ok(w.veins[0].remaining<remain)
  assert.equal(w.tunnels[0].opened,opened)
  assert.ok(w.workers.some(worker=>worker.team===5&&worker.status.includes('채굴')))
  // Simulate near exhaustion of the blocking material so the handoff can
  // be exercised without running a full production simulation.
  const tiles=oreGround(w,terrainFor(w)).veins[0]
  for(const tile of tiles)w.oreMined[tile]=tileReserve(w)-1
  w.veins[0].remaining=tiles.length
  advance(w,170,()=>w.tunnels[0].opened>opened+6)
  assert.ok(w.tunnels[0].opened>opened+6)
  assert.equal(order.waiting,false)
  assert.ok(w.workers.some(worker=>worker.team===6&&worker.status.includes('굴착')))

})

test('only construction specialists build surface lodging and the first new lodging starts unoccupied',()=>{
  const w=createCampaignWorld(()=>.3)
  const builders=w.workers.filter(worker=>worker.team===8)
  for(const worker of builders)worker.team=null
  w.stock[soilResource]=50;w.stock[4]=8
  assert.ok(buildHousing(w,idAt(25,surface),0))
  advance(w,40)
  assert.equal(w.housing[0].progress,0)
  for(const worker of builders)worker.team=8
  advance(w,65,()=>housingReady(w.housing[0]))
  assert.ok(housingReady(w.housing[0]))
  assert.equal(housingCapacity(w),14)
  assert.equal(housingOccupancy(w,w.housing[0].id),0)
})

test('a sustained order only sends the chosen mining crew and keeps that assignment after saving',()=>{
  const w=structuredClone(createCampaignWorld(()=>.35))
  const anchor=idAt(19,8)
  w.cells.forEach(cell=>cell.vein=null)
  w.cells[anchor].vein=0
  w.veins=[{id:0,ore:1,size:1,initial:0,remaining:0,discovered:false,anchor}]
  w.oreBaseline=[1]
  balanceOreReserves(w,terrainFor(w))
  const ironTeam=addTeam(w,1,'iron')!
  const coalTeam=addTeam(w,1,'coal')!
  assert.ok(ironTeam&&coalTeam)
  const miner=w.workers.find(worker=>worker.team===5)!
  miner.team=ironTeam.id
  assert.ok(addTunnel(w,tunnel,'t6'))
  advance(w,100,()=>w.veins[0].discovered)
  assert.ok(w.veins[0].discovered)
  assert.deepEqual(teamsForOrder(w,'mine',1).map(team=>team.id),[5,ironTeam.id])
  assert.equal(addMineOrder(w,0,'t'+coalTeam.id),false)
  assert.equal(addMineOrder(w,0,'t7'),false)
  assert.equal(addMineOrder(w,0,'t9999'),false)
  assert.ok(addMineOrder(w,0,'t'+ironTeam.id))
  assert.equal(addMineOrder(w,0,'t5'),false)
  const order=w.orders.find(order=>order.kind==='mine')!
  assert.equal(setOrderTarget(w,order.id,'t'+coalTeam.id),false)
  const loaded=readGame({getItem:()=>JSON.stringify(w)}).world!
  const oldReserve=loaded.veins[0].remaining
  advance(loaded,65,()=>loaded.veins[0].remaining<oldReserve)
  assert.ok(loaded.veins[0].remaining<oldReserve)
  assert.equal(loaded.orders.find(order=>order.kind==='mine')?.target,'t'+ironTeam.id)
  assert.ok(loaded.workers.find(worker=>worker.id===miner.id)?.status.includes('채굴'))
  assert.ok(loaded.workers.filter(worker=>worker.team===5).every(worker=>!worker.status.includes('채굴')))
})

test('older mixed crews can still take new ore assignments, but haul crews cannot',()=>{
  const w=createWorld(()=>.35,2)
  const vein=w.veins[0]
  vein.discovered=true
  assert.equal(addMineOrder(w,vein.id,'t4'),false)
  assert.ok(addMineOrder(w,vein.id,'t3'))
  assert.equal(setOrderTarget(w,w.orders[0].id,'t4'),false)
  assert.equal(w.orders[0].target,'t3')
})
