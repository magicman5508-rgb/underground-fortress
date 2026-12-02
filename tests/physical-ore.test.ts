import test from 'node:test'
import assert from 'node:assert/strict'
import {addRoom,addTunnel,buildTerrain,cellCenter,createWorld,digRate,ground,idAt,miningTarget,soilAt,soilResource,soilUnitsPerLoad,terrainFor,tick,tunnelBlockers,type World} from '../src/world.ts'
import {distanceFromEntrance,entranceClearance} from '../src/geology.ts'
import {oreGround,oreUnits,solidOre} from '../src/ore-ground.ts'
import {dayLength,legacyKey,nextTribute,payTribute,tributeSchedule} from '../src/expedition.ts'
import {distance,pointOn} from '../src/tunnel.ts'
import {readGame,saveKey,previousSaveKey} from '../src/save.ts'

const entrance=cellCenter(idAt(19,5))
function fixture():World {
  const world=structuredClone(createWorld(()=>.35))
  world.cells.forEach(cell=>cell.vein=null)
  const anchor=idAt(19,8)
  world.cells[anchor].vein=0
  world.veins=[{id:0,ore:1,size:1,initial:72,remaining:72,discovered:false,anchor}]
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

test('the drawn path stops at ore, miners stand in open air, and the same order resumes after mining',()=>{
  const world=fixture(),terrain=terrainFor(world)
  const ore=oreGround(world,terrain)
  assert.ok(addTunnel(world,[entrance,cellCenter(idAt(19,10))],'t3'))
  const tunnel=world.tunnels[0]
  const order=world.orders[0]
  assert.ok(until(world,65,()=>tunnelBlockers(world,tunnel).length>0))
  const stopped=tunnel.opened
  const before=world.veins[0].remaining
  const blocked=tunnelBlockers(world,tunnel)
  assert.ok(blocked.every(nav=>solidOre(world,ore,nav)&&!terrain.open[nav]))
  assert.ok(!terrain.has(cellCenter(idAt(19,8))))
  tick(world,.05)
  assert.equal(tunnel.opened,stopped)
  assert.ok(world.workers.some(w=>w.status.includes('광맥으로 굴착 중단')))
  assert.ok(until(world,12,()=>{
    const targets=world.workers.map(miningTarget).filter(nav=>nav!==undefined)
    assert.equal(new Set(targets).size,targets.length)
    return world.workers.some(w=>{
      const nav=miningTarget(w)
      return nav!==undefined&&terrain.open[w.at]===1&&distance(terrain.point(w.at),terrain.point(nav))<=18.4
    })
  }))
  assert.ok(until(world,10,()=>world.veins[0].remaining<before))
  const solid=solidCount(world)
  assert.ok(until(world,30,()=>solidCount(world)<solid))
  assert.equal([...ore.tiles].reduce((sum,[nav,tile])=>sum+oreUnits(world,nav,tile),0),world.veins[0].remaining)
  assert.ok(Object.entries(world.oreMined).some(([nav])=>terrain.open[+nav]===1))
  assert.ok(until(world,110,()=>tunnel.opened>stopped+45))
  assert.equal(tunnel.id,order.id)
  for(const [nav,tile] of ore.tiles)if(oreUnits(world,nav,tile)>0)assert.equal(terrain.open[nav],0)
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

test('a room order cannot fill through reserved ore before the tile is mined',()=>{
  const world=fixture(), terrain=terrainFor(world)
  const anchor=world.veins[0].anchor
  assert.ok(addRoom(world,[idAt(19,6),idAt(19,7),anchor],'t3'))
  assert.ok(until(world,100,()=>world.veins[0].discovered))
  assert.equal(world.cells[anchor].room,false)
  const ore=oreGround(world,terrain)
  for(const nav of ore.cells.get(anchor)!)if(solidOre(world,ore,nav))assert.equal(terrain.open[nav],0)
  assert.ok(until(world,150,()=>world.cells[anchor].room))
  assert.equal(world.veins[0].remaining,0)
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

test('save round-trip restores removed ore, routes, soil and tribute; legacy v3 is left intact',()=>{
  const world=fixture(), terrain=terrainFor(world)
  assert.ok(addTunnel(world,[entrance,cellCenter(idAt(19,10))],'t3'))
  const initialSolid=solidCount(world)
  assert.ok(until(world,85,()=>solidCount(world)<initialSolid))
  world.stock[soilResource]+=30
  assert.ok(payTribute(world))
  const data=new Map([[saveKey,JSON.stringify(world)],[legacyKey,'historic worker']])
  const storage={getItem:(id:string)=>data.get(id)??null}
  const copy=readGame(storage).world!
  assert.deepEqual(copy,world)
  assert.deepEqual(terrainFor(copy).open,terrain.open)
  assert.equal(solidCount(copy),solidCount(world))
  assert.equal(data.get(legacyKey),'historic worker')
  const old={...world,version:3,stock:world.stock.slice(0,6)}
  const oldJson=JSON.stringify(old)
  data.set(previousSaveKey,oldJson)
  data.delete(saveKey)
  const moved=readGame(storage)
  assert.ok(moved.world)
  assert.equal(moved.world.version,5)
  assert.deepEqual(moved.world.tunnels,world.tunnels)
  assert.deepEqual(moved.world.veins,world.veins)
  assert.deepEqual(buildTerrain(world,false).open,terrainFor(moved.world).open)
  assert.equal(data.get(previousSaveKey),oldJson)
  assert.equal(data.get(legacyKey),'historic worker')
  data.set(saveKey,'malformed')
  assert.equal(readGame(storage).protect,true)
})
