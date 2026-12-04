import test from 'node:test'
import assert from 'node:assert/strict'
import {addBoreOrder,addMineOrder,addRoom,addTunnel,cancelOrder,isDigOrder,orePileCapacity,oreProductionSeconds,setOrderPaused,buildTerrain,cellCenter,createWorld,digRate,ground,idAt,miningTarget,soilResource,soilUnitsPerLoad,terrainFor,tick,tunnelBlockers,type World} from '../src/world.ts'
import {distanceFromEntrance,entranceClearance} from '../src/geology.ts'
import {balanceOreReserves,oreGround,oreUnits,oreUnitsPerTile,solidOre} from '../src/ore-ground.ts'
import {dayLength,legacyKey,nextTribute,payTribute,tributeSchedule} from '../src/expedition.ts'
import {distance} from '../src/tunnel.ts'
import {readGame,saveKey} from '../src/save.ts'

const entrance=cellCenter(idAt(19,5))
function fixture(slots=1):World {
  const world=structuredClone(createWorld(()=>.35))
  world.cells.forEach(cell=>cell.vein=null)
  const anchor=idAt(19,8)
  world.cells[anchor].vein=0
  world.veins=[{id:0,ore:1,size:1,initial:0,remaining:0,discovered:false,anchor}]
  world.oreBaseline=[slots]
  balanceOreReserves(world,terrainFor(world))
  return world
}
const steps=(w:World,seconds:number)=>{
  for(let i=0;i<Math.round(seconds/.05);i++)tick(w,.05)
}
function until(world:World,limit:number,done:()=>boolean){
  for(let i=0;i<Math.round(limit/.05);i++){
    if(done())return true
    tick(world,.05)
  }
  return done()
}
const solidCount=(world:World)=>[...oreGround(world,terrainFor(world)).tiles].filter(([nav,tile])=>oreUnits(world,nav,tile)>0).length
const soilTotal=(world:World)=>world.stock[soilResource]+world.cells.reduce((sum,cell)=>sum+cell.pile[soilResource],0)
  +world.workers.reduce((sum,w)=>sum+(w.load?.type===soilResource?w.load.count:0),0)

test('a neutral miner takes 25 game seconds per unit and 100 units must be mined before a tile opens',()=>{
  const world=fixture(),terrain=terrainFor(world),ore=oreGround(world,terrain)
  const nav=ore.veins[0][0]
  const miner=world.workers[0]
  world.officers=[]
  world.workers[1].team=null
  world.workers[2].team=null
  world.tribute=99 // Leave enough simulated time for a full production campaign.
  assert.ok(addTunnel(world,[entrance,cellCenter(idAt(19,10))],'t3'))
  const tunnel=world.tunnels[0],dig=tunnel.id
  assert.ok(until(world,90,()=>miningTarget(miner)===nav))
  assert.equal(oreProductionSeconds,25)
  assert.equal(oreUnitsPerTile,100)
  assert.equal(world.veins[0].remaining,100)
  assert.equal(terrain.open[miner.at],1)
  assert.ok(distance(terrain.point(miner.at),terrain.point(nav))<=18.4)
  assert.ok(tunnelBlockers(world,tunnel).length>0)
  assert.ok(world.orders.some(o=>o.kind==='mine'&&o.vein===0))
  const opened=tunnel.opened
  steps(world,24.90)
  assert.equal(world.veins[0].remaining,100)
  steps(world,.05)
  assert.equal(world.veins[0].remaining,99)
  assert.equal(terrain.open[nav],0)
  assert.equal(oreUnits(world,nav,ore.tiles.get(nav)),99)
  assert.ok(until(world,190,()=>miner.status.includes('적치 공간 가득 참')))
  assert.equal(world.cells[world.veins[0].anchor].pile[1],orePileCapacity)
  steps(world,40)
  assert.equal(world.veins[0].remaining,100-orePileCapacity)
  world.workers[2].team=4
  let sold=0
  for(let i=0;i<12000&&world.veins[0].remaining;i++){
    tick(world,.25)
    if(world.stock[1]>=12){sold+=world.stock[1];world.stock[1]=0}
  }
  assert.ok(sold>0)
  assert.equal(world.veins[0].remaining,0)
  assert.equal(world.oreMined[nav],100)
  assert.equal(terrain.open[nav],1)
  assert.equal(tunnelBlockers(world,tunnel).length,0)
  assert.equal(tunnel.opened,opened)
  assert.ok(world.orders.some(o=>isDigOrder(o)&&o.id===dig&&o.waiting))
  assert.equal(sold+world.stock[1]+world.cells.reduce((n,c)=>n+c.pile[1],0)+world.workers.reduce((n,w)=>n+(w.load?.type===1?w.load.count:0),0),100)
})

test('two exposed production sites receive work instead of starving the later discovery',()=>{
  const world=structuredClone(fixture(4))
  const other=idAt(21,8)
  world.cells[other].vein=1
  world.veins.push({id:1,ore:2,size:1,initial:0,remaining:0,discovered:false,anchor:other})
  world.oreBaseline=[4,4]
  balanceOreReserves(world,terrainFor(world))
  world.tribute=1
  const east=cellCenter(idAt(21,5))
  assert.ok(addTunnel(world,[entrance,cellCenter(idAt(19,9))],'w5'))
  assert.ok(addTunnel(world,[east,cellCenter(idAt(21,9))],'w6'))
  assert.ok(until(world,220,()=>world.stock[1]>=2&&world.stock[2]>=2))
  assert.ok(world.orders.some(o=>o.kind==='mine'&&o.vein===0))
  assert.ok(world.orders.some(o=>o.kind==='mine'&&o.vein===1))
})

test('explicit bore work retains the geometry until its last units and then resumes the same tunnel',()=>{
  const world=fixture(),terrain=terrainFor(world),ore=oreGround(world,terrain)
  const nav=ore.veins[0][0]
  world.oreMined[nav]=98
  world.veins[0].remaining=2
  assert.ok(addTunnel(world,[entrance,cellCenter(idAt(19,10))],'t3'))
  const tunnel=world.tunnels[0]
  assert.ok(until(world,70,()=>world.orders.some(o=>isDigOrder(o)&&o.id===tunnel.id&&o.waiting)))
  const stopped=tunnel.opened
  const automatic=world.orders.find(o=>o.kind==='mine')!
  assert.ok(setOrderPaused(world,automatic.id,true))
  steps(world,26)
  assert.equal(world.veins[0].remaining,2)
  assert.equal(tunnel.opened,stopped)
  assert.equal(terrain.open[nav],0)
  assert.ok(addBoreOrder(world,tunnel.id))
  assert.ok(until(world,40,()=>world.veins[0].remaining===1))
  assert.equal(terrain.open[nav],0)
  assert.equal(tunnel.opened,stopped)
  assert.ok(until(world,42,()=>world.veins[0].remaining===0))
  assert.equal(terrain.open[nav],1)
  assert.ok(until(world,40,()=>tunnel.opened>stopped+12))
  assert.ok(world.workers.every(w=>terrain.open[w.at]===1&&(w.next===null||terrain.open[w.next]===1)))
})

test('an independent freehand detour and hauling advance while the main path is blocked',()=>{
  const world=fixture(),terrain=terrainFor(world)
  const end=cellCenter(idAt(19,10))
  assert.ok(addTunnel(world,[entrance,end],'w5'))
  assert.ok(addTunnel(world,[entrance,{x:entrance.x-46,y:entrance.y+49},{x:entrance.x-55,y:entrance.y+118},end],'w6'))
  assert.ok(until(world,70,()=>tunnelBlockers(world,world.tunnels[0]).length>0))
  const at=world.tunnels[1].opened
  const dirt=soilTotal(world)
  steps(world,13)
  assert.ok(world.tunnels[1].opened>at+5)
  assert.ok(soilTotal(world)>dirt)
  assert.ok(world.stock[soilResource]>0)
  assert.ok(until(world,100,()=>terrain.has(end)))
})

test('a blocked personal tunnel leaves its miner available for a team detour',()=>{
  const world=fixture()
  world.workers[1].team=null
  const end=cellCenter(idAt(19,10))
  assert.ok(addTunnel(world,[entrance,end],'w5'))
  const blocked=world.tunnels[0]
  assert.ok(until(world,75,()=>world.orders.some(o=>isDigOrder(o)&&o.waiting)))
  const before=blocked.opened
  assert.ok(addTunnel(world,[entrance,{x:entrance.x-50,y:entrance.y+50},{x:entrance.x-55,y:entrance.y+120},end],'all'))
  assert.ok(until(world,165,()=>terrainFor(world).has(end)))
  assert.equal(blocked.opened,before)
})

test('room excavation pauses, resumes and cancels without opening solid ore or restoring completed soil',()=>{
  const world=fixture(),terrain=terrainFor(world)
  const anchor=world.veins[0].anchor
  assert.ok(addRoom(world,[idAt(19,6),idAt(19,7),anchor],'t3'))
  const order=world.orders[0]
  steps(world,9)
  assert.ok(setOrderPaused(world,order.id,true))
  const snapshot=terrain.open.slice()
  steps(world,25)
  assert.deepEqual(terrain.open,snapshot)
  assert.ok(setOrderPaused(world,order.id,false))
  assert.ok(until(world,90,()=>world.veins[0].discovered))
  assert.ok(world.cells[idAt(19,7)].room)
  assert.equal(world.cells[anchor].room,false)
  assert.ok(cancelOrder(world,order.id))
  assert.equal(world.orders.some(o=>o.id===order.id),false)
  assert.ok(terrain.has(cellCenter(idAt(19,7))))
  const ore=oreGround(world,terrain)
  for(const nav of ore.cells.get(anchor)!)if(solidOre(world,ore,nav))assert.equal(terrain.open[nav],0)
})

test('earth uses exactly one fifth of the old rate and overlapping cuts generate no extra soil',()=>{
  for(const [depth,old] of [[7,4.8],[12,7],[21,9.5]])assert.equal(digRate(depth),36/(old*5))
  const world=fixture(), terrain=terrainFor(world)
  const course=[entrance,{x:entrance.x-59,y:entrance.y+44},{x:entrance.x-85,y:entrance.y+63}]
  const size=()=>terrain.open.reduce((sum,isOpen,nav)=>sum+(terrain.point(nav).y>=ground?isOpen:0),0)
  const start=size()
  assert.ok(addTunnel(world,course,'t3'))
  assert.ok(until(world,105,()=>world.orders.length===0))
  const groundNodes=size()-start
  assert.equal(soilTotal(world)*soilUnitsPerLoad+world.soilRemainder,groundNodes)
  const soil=soilTotal(world),remainder=world.soilRemainder
  assert.ok(addTunnel(world,course,'t3'))
  assert.ok(until(world,105,()=>world.orders.length===0))
  assert.equal(soilTotal(world),soil)
  assert.equal(world.soilRemainder,remainder)
  assert.ok(world.stock[soilResource]>0)
})

test('generated ore footprints stay outside the whole 150px safe zone and favor depth bands',()=>{
  for(let seed=1;seed<=20;seed++){
    let k=Math.imul(seed,2654435761)>>>0
    const world=createWorld(()=>{k=(Math.imul(k,1664525)+1013904223)>>>0;return k/2**32})
    assert.deepEqual(world.veins.slice(0,4).map(v=>v.ore),[1,3,2,0])
    world.cells.forEach((cell,id)=>{
      if(cell.vein===null)return
      const ore=world.veins[cell.vein].ore
      assert.ok(distanceFromEntrance(id)>=(ore===0||ore===5?600:ore===2?300:entranceClearance))
    })
    const iron=cellCenter(world.veins[0].anchor)
    assert.ok(distance(entrance,iron)<290)
  }
})

test('tribute uses warehouse stock, continues beyond day 20 and freezes the run if unpaid',()=>{
  const world=fixture()
  world.cells[idAt(19,6)].pile[soilResource]=30
  assert.equal(payTribute(world),false)
  for(const [index,due] of tributeSchedule.entries()){
    assert.equal(world.tribute,index)
    world.stock[soilResource]=due.soil
    world.ingots=[...due.ingots]
    assert.ok(payTribute(world))
    assert.equal(world.stock[soilResource],0)
    assert.deepEqual(world.ingots,[0,0,0])
  }
  assert.deepEqual(nextTribute(world),{day:23,soil:0,ingots:[7,40,33]})
  world.time=22*dayLength-.05
  tick(world,.05)
  assert.equal(world.over,true)
  assert.equal(world.time,22*dayLength)
})

test('saved work keeps pause, progress, ore reserves and open geometry, and cancelling leaves the tunnel',()=>{
  const world=fixture()
  assert.ok(addTunnel(world,[entrance,cellCenter(idAt(19,10))],'t3'))
  const digId=world.tunnels[0].id
  assert.ok(until(world,75,()=>world.orders.some(o=>isDigOrder(o)&&o.waiting)))
  const mineId=world.orders.find(o=>o.kind==='mine')!.id
  assert.ok(until(world,20,()=>world.workers.some(w=>(w.mining?.work??0)>2)))
  assert.ok(setOrderPaused(world,mineId,true))
  assert.ok(setOrderPaused(world,digId,true))
  const data=new Map([[saveKey,JSON.stringify(world)],[legacyKey,'historic worker']])
  const storage={getItem:(id:string)=>data.get(id)??null}
  const copy=readGame(storage).world!
  assert.deepEqual(copy,world)
  assert.deepEqual(terrainFor(copy).open,terrainFor(world).open)
  const opened=copy.tunnels[0].opened
  steps(copy,40)
  assert.equal(copy.veins[0].remaining,100)
  assert.equal(copy.tunnels[0].opened,opened)
  assert.ok(setOrderPaused(copy,mineId,false))
  assert.ok(until(copy,30,()=>copy.veins[0].remaining===99))
  assert.ok(addBoreOrder(copy,digId))
  assert.ok(cancelOrder(copy,digId))
  assert.equal(copy.orders.some(o=>o.kind==='bore'),false)
  assert.equal(copy.tunnels[0].opened,opened)
  assert.equal(data.get(legacyKey),'historic worker')
})

test('previous worker saves and legacies remain separate from v7',()=>{
  const oldKey='underground-fortress-v6'
  const previous=JSON.stringify({version:6,coins:377,workers:[{rarity:4}]})
  const oldLegacy='underground-fortress-legacy-v2'
  const data=new Map([[oldKey,previous],[oldLegacy,'historic officer']])
  const storage={getItem:(id:string)=>data.get(id)??null}
  const fresh=readGame(storage)
  assert.equal(fresh.world,null)
  assert.match(fresh.notice!,/새 회차/)
  assert.equal(data.get(oldKey),previous)
  assert.equal(data.get(oldLegacy),'historic officer')
  data.set(saveKey,'malformed')
  assert.ok(readGame(storage).protect)
})

test('a lean 10-unit tile still takes the same time per unit and opens exactly on the last unit',()=>{
  const world=structuredClone(fixture())
  world.oreRichness='lean'
  world.officers=[]
  world.workers[1].team=null
  world.workers[2].team=4
  world.tribute=99
  const terrain=terrainFor(world),ore=oreGround(world,terrain),nav=ore.veins[0][0]
  balanceOreReserves(world,terrain)
  assert.equal(world.veins[0].initial,10)
  assert.ok(addTunnel(world,[entrance,cellCenter(idAt(19,10))],'t3'))
  assert.ok(until(world,90,()=>miningTarget(world.workers[0])===nav))
  steps(world,24.90)
  assert.equal(world.veins[0].remaining,10)
  steps(world,.05)
  assert.equal(world.veins[0].remaining,9)
  assert.equal(terrain.open[nav],0)
  assert.ok(until(world,290,()=>world.veins[0].remaining===0))
  assert.equal(terrain.open[nav],1)
  assert.equal(world.oreMined[nav],10)
  const recovered=world.stock[1]+world.cells.reduce((n,c)=>n+c.pile[1],0)
    +world.workers.reduce((n,w)=>n+(w.load?.type===1?w.load.count:0),0)
  assert.equal(recovered,10)
})
