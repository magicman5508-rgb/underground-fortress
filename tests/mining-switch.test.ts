import test from 'node:test'
import assert from 'node:assert/strict'
import {addBoreOrder,addMineOrder,addTunnel,cellCenter,createCampaignWorld,idAt,setOrderTarget,terrainFor,tick,workerToolWork,type World} from '../src/world.ts'
import {balanceOreReserves} from '../src/ore-ground.ts'
import {addTeam,moveWorkers} from '../src/organization.ts'
import {readGame} from '../src/save.ts'
import {trace} from '../src/tunnel.ts'

function setup(){
  const w=structuredClone(createCampaignWorld(()=>.35))
  for(const cell of w.cells)cell.vein=null
  w.veins=[0,1,2].map(id=>{
    const anchor=idAt(21,8+id*2)
    w.cells[anchor].vein=id
    return {id,ore:1,size:1,initial:0,remaining:0,discovered:true,anchor}
  })
  w.oreBaseline=[1,1,1]
  const passage=(points:number[])=>{
    const path=trace(points.map(id=>cellCenter(id)))
    return {id:w.serial++,path,opened:path.at(-1)!.distance}
  }
  w.tunnels=[passage([idAt(19,5),idAt(19,12)]),...[8,10,12].map(y=>passage([idAt(19,y),idAt(21,y)]))]
  const terrain=terrainFor(w)
  balanceOreReserves(w,terrain)
  const team=w.teams.find(t=>t.job==='iron')!
  const other=addTeam(w,1,'iron')!
  const dig=w.teams.find(t=>t.job==='dig')!
  assert.ok(moveWorkers(w,dig.id,other.id,1))
  const a=w.workers.find(worker=>worker.team===team.id)!
  const b=w.workers.find(worker=>worker.team===other.id)!
  a.at=terrain.nearest(cellCenter(idAt(20,8)),8)!
  b.at=terrain.nearest(cellCenter(idAt(20,10)),8)!
  return {w,team,other,dig,a,b}
}
function advance(w:World,done:()=>boolean){
  for(let i=0;i<1200&&!done();i++)tick(w,.05)
  assert.ok(done())
}
const activeAt=(w:World,worker:World['workers'][number],vein:number)=>{
  const work=workerToolWork(worker)
  return work?.kind==='mine'&&w.orders.some(o=>o.kind==='mine'&&o.id===work.order&&o.vein===vein)
}

test('another sustained vein switches one team immediately, preserving already mined ore and the other team',()=>{
  const {w,team,other,dig,a,b}=setup()
  assert.ok(addMineOrder(w,0,'t'+team.id))
  assert.ok(addMineOrder(w,1,'t'+other.id))
  advance(w,()=>activeAt(w,a,0)&&activeAt(w,b,1))
  advance(w,()=>w.veins[0].remaining<w.veins[0].initial)
  assert.ok(addTunnel(w,[cellCenter(idAt(19,7)),cellCenter(idAt(18,7))],'t'+dig.id))
  const tunnel=w.orders.find(o=>o.kind==='tunnel')!
  tunnel.waiting=true
  assert.ok(addBoreOrder(w,tunnel.id))
  const bore=w.orders.find(o=>o.kind==='bore')!
  const oldRemaining=w.veins[0].remaining
  const beforeStock=w.stock.slice()
  const oldMined={...w.oreMined}
  assert.equal(addMineOrder(w,1,'t'+team.id),false)
  assert.ok(activeAt(w,a,0))
  assert.ok(addMineOrder(w,2,'t'+team.id))
  assert.equal(workerToolWork(a),undefined)
  assert.equal(a.mining,undefined)
  assert.ok(activeAt(w,b,1))
  assert.equal(w.orders.some(o=>o.kind==='mine'&&o.vein===0),false)
  assert.ok(w.orders.includes(bore)&&w.orders.includes(tunnel))
  assert.equal(w.veins[0].remaining,oldRemaining)
  assert.deepEqual(w.oreMined,oldMined)
  assert.deepEqual(w.stock,beforeStock)
  const loaded=readGame({getItem:()=>JSON.stringify(w)}).world!
  const miner=loaded.workers.find(worker=>worker.id===a.id)!
  advance(loaded,()=>activeAt(loaded,miner,2))
  assert.equal(loaded.veins[0].remaining,oldRemaining)
})

test('a team leaves an all-teams order without canceling it for other teams; the exclusion survives loading',()=>{
  const {w,team,other,a,b}=setup()
  assert.ok(addMineOrder(w,0))
  advance(w,()=>activeAt(w,a,0))
  assert.ok(addMineOrder(w,2,'t'+team.id))
  const shared=w.orders.find(order=>order.kind==='mine'&&order.vein===0)!
  assert.deepEqual(shared.excludedTeams,[team.id])
  const loaded=readGame({getItem:()=>JSON.stringify(w)}).world!
  const miner=loaded.workers.find(worker=>worker.id===a.id)!
  const remaining=loaded.workers.find(worker=>worker.id===b.id)!
  advance(loaded,()=>activeAt(loaded,miner,2)&&activeAt(loaded,remaining,0))
  assert.equal(remaining.team,other.id)
  assert.ok(setOrderTarget(loaded,shared.id,'t'+team.id))
  assert.equal(workerToolWork(miner),undefined)
  assert.equal(loaded.orders.some(o=>o.kind==='mine'&&o.vein===2),false)
  assert.equal(loaded.orders.find(o=>o.id===shared.id)?.target,'t'+team.id)
})
