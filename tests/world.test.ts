import {tunnelDigReading} from '../src/production-rates.ts'
import {newOfficer} from '../src/organization.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {activeTunnelRate,setOrderPaused,addMineOrder,addRoom,addTunnel,cellCenter,createWorld,digRate,hire,idAt,neighbors,soilResource,terrainFor,tick,veinAt,xAt,yAt} from '../src/world.ts'
import {depositHit,depositLayout} from '../src/deposits.ts'
import {depletionStage,distanceFromEntrance,entranceClearance} from '../src/geology.ts'
import {distance,pointOn,supportFactor,trace} from '../src/tunnel.ts'
import {buildAltar,craft,currentDay,dayLength,discoverRelic,equip,hasRelic,payTribute,pickaxeBonus,resurrect,rollPickaxe,setRelic,smelt,snapshot,timeRemaining,tributeSchedule} from '../src/expedition.ts'

function seeded(seed:number) {
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/2**32
  }
}
function advance(world:ReturnType<typeof createWorld>,seconds:number){
  for(let i=0;i<Math.round(seconds/.05);i++)tick(world,.05)
}
function path(...points:number[][]){
  return points.map(([x,y])=>cellCenter(idAt(x,y)))
}
// The survey describes this entire belt. The player does not need to read the seed.
const openingSoil=[[0,0],[-6,62],[-13,87],[16,108],[55,105],[84,103],[102,85]].map(([x,y])=>{
  const start=cellCenter(idAt(19,5))
  return {x:start.x+x,y:start.y+y}
})
function ironSurvey(world:ReturnType<typeof createWorld>){
  const start=cellCenter(idAt(19,5)), ore=cellCenter(world.veins[0].anchor)
  return [start,{x:start.x,y:start.y+94},{x:ore.x,y:ore.y-40},ore,{x:ore.x,y:ore.y+42}]
}

test('repeatable starter payroll and tribute, randomized connected finite veins with greater gold reserves',()=>{
  const a=createWorld(seeded(1)), b=createWorld(seeded(2))
  assert.equal(a.workers.length,4)
  assert.ok(a.workers.every(w=>!('profile' in w)&&!('pickaxe' in w)))
  assert.deepEqual(a.officers,b.officers)
  assert.equal(a.officers[0].profile.rarity,0)
  assert.deepEqual(a.workers,b.workers)
  assert.deepEqual(a.workers.map(w=>w.team),[3,3,4,null])
  assert.deepEqual(a.stock,b.stock)
  assert.deepEqual(a.stock,[0,0,0,5,0,0,0])
  assert.equal(a.tribute,b.tribute)
  assert.notDeepEqual(a.cells.map(c=>c.vein),b.cells.map(c=>c.vein))
  for(const vein of a.veins){
    const queue=[vein.anchor], seen=new Set(queue)
    for(const cell of queue)for(const near of neighbors(cell)){
      if(seen.has(near)||veinAt(a,near)!==vein||(xAt(near)!==xAt(cell)&&yAt(near)!==yAt(cell)))continue
      seen.add(near);queue.push(near)
    }
    assert.equal(seen.size,vein.size)
    assert.equal(vein.discovered,false)
    assert.ok(vein.initial>0&&vein.initial%100===0)
  }
  assert.ok(a.veins.filter(v=>v.ore===0).length<a.veins.filter(v=>v.ore===1).length)
  for(const world of [a,b])world.cells.forEach((cell,id)=>{
    if(cell.vein!==null)assert.ok(distanceFromEntrance(id)>=entranceClearance)
  })
})

test('the trace keeps off-grid coordinates and rounds tight turns without moving its endpoints',()=>{
  const start={x:701.25,y:233.8},bend={x:709.6,y:260.2},end={x:753.1,y:261.45}
  const curve=trace([start,bend,end])
  assert.deepEqual(pointOn(curve,0),{...start,distance:0})
  assert.deepEqual(pointOn(curve,999),curve.at(-1))
  assert.equal(curve.at(-1)?.x,end.x)
  assert.equal(curve.at(-1)?.y,end.y)
  assert.ok(!curve.some(p=>p.x===bend.x&&p.y===bend.y))
  assert.ok(curve.every((p,i)=>i===0||distance(p,curve[i-1])<=6.001))
  assert.ok(curve.at(-1)!.distance<distance(start,bend)+distance(bend,end))
})

test('a face advances gradually, needs a worker nearby and stops when cancelled',()=>{
  const world=createWorld(seeded(3)), terrain=terrainFor(world)
  const start=cellCenter(idAt(19,6))
  const end={x:start.x+22.5,y:start.y+70}
  assert.equal(addTunnel(world,[{x:800,y:330},end],'all'),false)
  assert.ok(addTunnel(world,[start,{x:start.x+9,y:start.y+28},end],'t3'))
  const [tunnel]=world.tunnels
  advance(world,1)
  assert.equal(tunnel.opened,0)
  assert.equal(terrain.has(end),false)
  advance(world,4)
  assert.ok(tunnel.opened>0&&tunnel.opened<40)
  const tip=pointOn(tunnel.path,tunnel.opened)
  assert.equal(terrain.has(tip),true)
  assert.equal(terrain.has(end),false)
  assert.ok(world.workers.some(w=>w.status.includes('선두')&&distance(terrain.point(w.at),tip)<17))
  const opened=tunnel.opened
  world.orders=[]
  advance(world,4)
  assert.equal(tunnel.opened,opened)
  assert.equal(terrain.has(tip),true)
  assert.ok(digRate(23)<digRate(7)&&digRate(7)===36/24)
})

test('helpers speed up the same front with diminishing returns, and a second path can advance',()=>{
  const rate=(workers:number)=>{
    const world=createWorld(seeded(5)), terrain=terrainFor(world)
    const coords=path([19,6],[19,8],[20,9])
    world.housing.push({kind:0,id:world.serial++,anchor:idAt(12,6),progress:25})
    world.stock[4]=2;assert.ok(hire(world))
    const miners=world.workers.filter(w=>w.team!==4)
    miners.forEach((w,i)=>{w.team=i<workers?3:null;w.at=terrain.id(coords[0])})
    assert.ok(addTunnel(world,coords,'t3'))
    advance(world,1)
    const tunnel=world.tunnels[0],sample=activeTunnelRate(world,tunnel.id)!
    assert.equal(sample.helpers,workers-1)
    assert.equal(sample.speed,sample.depthRate*sample.leadFactor*sample.crewFactor)
    const reading=tunnelDigReading(world,tunnel)
    assert.equal(reading.base,'24초/칸')
    assert.match(reading.crew,new RegExp('^'+workers+'명'))
    assert.ok(reading.actual)
    assert.equal(tunnelDigReading(world,tunnel,true).actual,undefined)
    assert.ok(setOrderPaused(world,tunnel.id,true))
    assert.equal(tunnelDigReading(world,tunnel).actual,undefined)
    return tunnel.opened
  }
  const solo=rate(1),pair=rate(2),trio=rate(3)
  assert.ok(pair>solo&&trio>pair)
  assert.ok(trio-pair<pair-solo)
  assert.ok(supportFactor(50)<1.61)
  const world=createWorld(seeded(5)),terrain=terrainFor(world)
  assert.ok(addTunnel(world,path([19,6],[18,8]),'t3'))
  assert.ok(addTunnel(world,path([19,6],[20,8]),'t3'))
  for(let i=0;i<660;i++){
    tick(world,.05)
    for(const worker of world.workers){
      assert.equal(terrain.open[worker.at],1)
      if(worker.next!==null){
        assert.equal(terrain.open[worker.next],1)
        assert.ok(distance(terrain.point(worker.at),terrain.point(worker.next))<9)
      }
    }
  }
  assert.ok(world.tunnels.every(t=>t.opened>18))
})

test('rooms keep rectangular corners and a saved tunnel restores its accessible prefix only',()=>{
  const world=createWorld(seeded(6))
  const coords=path([19,6],[20,7],[21,9])
  const room=[idAt(18,6),idAt(18,7),idAt(19,6),idAt(19,7)]
  assert.ok(addRoom(world,room,'w5'))
  assert.ok(addTunnel(world,coords,'w6'))
  advance(world,9)
  const saved=JSON.parse(JSON.stringify(world))
  assert.equal(saved.version,7)
  assert.ok(saved.tunnels[0].opened>0&&saved.tunnels[0].opened<saved.tunnels[0].path.at(-1).distance)
  const terrain=terrainFor(saved)
  assert.ok(terrain.has(pointOn(saved.tunnels[0].path,saved.tunnels[0].opened)))
  assert.ok(!terrain.has(coords.at(-1)!))
  assert.deepEqual(terrain.open,terrainFor(world).open)
  advance(saved,145)
  for(const id of room)assert.equal(saved.cells[id].room,true)
  for(const id of room){
    const {x,y}=cellCenter(id)
    assert.ok(terrain.has({x:x-15,y:y-15})&&terrain.has({x:x+15,y:y+15}))
  }
})

test('four starters make the first tribute from soil in 24 randomized maps at 1x',()=>{
  let earliest=Infinity,latest=0
  for(let seed=1;seed<=24;seed++){
    const world=createWorld(seeded(Math.imul(seed,2654435761)>>>0))
    assert.equal(world.workers.length,4)
    assert.ok(addTunnel(world,openingSoil,'t3'))
    const hauler=world.workers[2]
    hauler.team=null
    advance(world,28)
    assert.equal(world.stock[soilResource],0)
    assert.ok(world.cells.some(cell=>cell.pile[soilResource]>0))
    assert.equal(payTribute(world),false)
    hauler.team=4
    while(!world.over&&world.stock[soilResource]<30)tick(world,.05)
    assert.ok(!world.over,'seed '+seed)
    assert.ok(world.time<175)
    earliest=Math.min(earliest,world.time)
    latest=Math.max(latest,world.time)
    const stocked=world.stock[soilResource]
    assert.ok(payTribute(world))
    assert.equal(world.tribute,1)
    assert.equal(world.stock[soilResource],stocked-30)
    assert.deepEqual(tributeSchedule[1],{day:8,soil:50,ingots:[0,5,0]})
  }
  console.log('First tribute soil stock ready across 24 seeds at game seconds',earliest.toFixed(2),'to',latest.toFixed(2))
})

test('unpaid tribute stops simulation at day five, with simultaneous ticks and restart isolated',()=>{
  const world=createWorld(seeded(10))
  advance(world,4*dayLength-.05)
  assert.equal(world.over,false)
  assert.ok(timeRemaining(world)!>0)
  tick(world,.05)
  assert.equal(currentDay(world),5)
  assert.equal(world.over,true)
  const frozen=structuredClone(world)
  advance(world,40)
  assert.deepEqual(world,frozen)
  assert.equal(payTribute(world),false)
  assert.equal(smelt(world,1,1),false)
  const restart=createWorld(seeded(11))
  assert.equal(restart.workers.length,4)
  assert.equal(restart.tribute,0)
  assert.equal(currentDay(restart),1)
  assert.notDeepEqual(restart.veins,world.veins)
})

test('legacy snapshot is independent of the run and only one resurrection is possible',()=>{
  const old=createWorld(seeded(12))
  old.officers[0].profile.slot=1
  old.officers[0].profile.attempts=3
  const legacy=JSON.parse(JSON.stringify(snapshot(old.officers[0])))
  old.officers[0].profile.perks[0].value=99
  const world=createWorld(seeded(13))
  assert.ok(world.officers.every(w=>!w.legacy))
  assert.equal(resurrect(world,legacy),false)
  world.stock[4]=6
  world.ingots[1]=2
  assert.equal(buildAltar(world),true)
  world.ingots[2]=2
  assert.equal(resurrect(world,legacy),true)
  assert.equal(resurrect(world,legacy),false)
  const revived=world.officers[1]
  assert.equal(revived.legacy,true)
  assert.equal(revived.profile.slot,1)
  assert.equal(revived.profile.attempts,3)
  assert.notEqual(revived.profile.perks[0].value,99)
  revived.profile.perks[0].value=50
  assert.notEqual(legacy.profile.perks[0].value,50)
})

test('officer equipment, three unique perks, optional dream mineral and capped relics',()=>{
  const world=createWorld(()=>0)
  assert.ok(world.veins.some(v=>v.ore===5&&yAt(v.anchor)>=26))
  assert.ok(tributeSchedule.every(t=>t.ingots.length===3))
  for(const [rarity,[draw,min,max]] of [[0,1,8],[.7,5,15],[.93,10,25],[.99,20,40],[.9999,35,60]].entries()){
    for(const edge of [0,.999999]){
      let first=true
      const result=rollPickaxe(1,0,()=>{if(first){first=false;return draw}return edge})
      assert.equal(result.rarity,rarity)
      assert.equal(new Set(result.perks.map(p=>p.id)).size,3)
      assert.ok(result.perks.every(p=>p.value===(edge===0?min:max)))
    }
  }
  world.stock[4]=4
  assert.equal(craft(world,0,()=>0),true)
  const pick=world.pickaxes[0], worker=world.officers[0]
  assert.ok(equip(world,worker,pick.id))
  assert.equal(equip(world,newOfficer(world,'후보',structuredClone(worker.profile)),pick.id),false)
  assert.ok(pickaxeBonus(world,worker,true,-1,false,false)>1.05)
  for(let id=0;id<4;id++)discoverRelic(world,id)
  for(let id=0;id<3;id++)assert.ok(setRelic(world,id,true))
  assert.equal(setRelic(world,3,true),false)
  assert.ok(setRelic(world,0,false))
  assert.ok(setRelic(world,3,true))
  assert.equal(hasRelic(world,3),true)
  const next=createWorld()
  assert.deepEqual(next.pickaxes,[])
  assert.deepEqual(next.relics,[])
})

test('personal orders stay restricted and a worker can still be hired normally',()=>{
  const world=createWorld(seeded(42))
  const worker=world.workers[1]
  assert.ok(addTunnel(world,path([19,6],[19,7]),'w'+worker.id))
  worker.team=null
  advance(world,15)
  assert.equal(world.tunnels[0].opened,0)
  worker.team=3
  advance(world,38)
  assert.equal(world.tunnels[0].opened,36)
  world.stock[4]=2
  assert.equal(hire(world),false)
  world.housing.push({kind:0,id:world.serial++,anchor:idAt(12,6),progress:25})
  assert.ok(hire(world))
  assert.equal(world.workers.length,5)
})

test('a second earth tunnel and a separate iron face can meet the mixed day-eight tribute',()=>{
  const world=createWorld(seeded(37))
  assert.ok(addTunnel(world,ironSurvey(world),'t3'))
  while(!world.over&&world.stock[soilResource]<30)tick(world,.05)
  assert.ok(payTribute(world))
  world.workers[3].team=3
  const start=cellCenter(idAt(19,5))
  const dirt=[[-50,0],[-50,105],[-110,107],[-126,83],[-114,48]].map(([x,y])=>({x:start.x+x,y:start.y+y}))
  assert.ok(addTunnel(world,dirt,'w8'))
  while(!world.over&&(world.stock[soilResource]<50||world.stock[1]<5))tick(world,.05)
  assert.ok(!world.over)
  assert.ok(smelt(world,1,5))
  assert.ok(payTribute(world))
  assert.equal(world.tribute,2)
})

test('a v0.7.2 round can supply day-eight soil and iron ore without a forge',()=>{
  const world=createWorld(seeded(37),2),iron=world.veins[0]
  assert.ok(addTunnel(world,ironSurvey(world),'t3'))
  while(!world.over&&world.stock[soilResource]<30)tick(world,.05)
  assert.ok(payTribute(world))
  world.workers[3].team=3
  const start=cellCenter(idAt(19,5))
  const dirt=[[-50,0],[-50,105],[-110,107],[-126,83],[-114,48]].map(([x,y])=>({x:start.x+x,y:start.y+y}))
  assert.ok(addTunnel(world,dirt,'w8'))
  while(!world.over&&!iron.discovered)tick(world,.05)
  assert.ok(iron.discovered)
  assert.equal(world.orders.some(order=>order.kind==='mine'),false)
  assert.ok(addMineOrder(world,iron.id))
  while(!world.over&&(world.stock[soilResource]<50||world.stock[1]<5))tick(world,.05)
  assert.ok(!world.over)
  assert.deepEqual(world.ingots,[0,0,0])
  assert.equal(world.forge,undefined)
  assert.ok(payTribute(world))
  assert.equal(world.tribute,2)
})

test('nearby rock shows clues before excavation reveals the solid deposit',()=>{
  const world=createWorld(seeded(12)), iron=world.veins[0]
  assert.ok(addTunnel(world,ironSurvey(world),'t3'))
  let hinted=false
  for(let i=0;i<2900&&!iron.discovered;i++){
    if(i%10===0){
      const clues=depositLayout(world).patches.filter(p=>p.vein===iron)
      assert.ok(clues.every(p=>p.kind==='hint'))
      hinted ||= clues.length>0
    }
    tick(world,.05)
  }
  assert.ok(hinted&&iron.discovered)
  const layout=depositLayout(world)
  const body=layout.patches.filter(p=>p.vein===iron&&p.kind==='body')
  assert.ok(body.length>=1)
  assert.equal(depositHit(layout,body[0].at,3)?.id,iron.id)
  for(const [fraction,stage] of [[1,4],[.75,4],[.74,3],[.5,3],[.49,2],[.25,2],[.24,1],[.01,1],[0,0]]){
    assert.equal(depletionStage({...iron,initial:100,remaining:fraction*100}),stage)
  }
})


test('paused or unstaffed deep tunnels show the terrain penalty but no working rate',()=>{
  const world=createWorld(seeded(1),2,true)
  world.digProfile='strata'
  const tunnel={id:900,path:trace(path([19,22],[19,24])),opened:0}
  const info=tunnelDigReading(world,tunnel)
  assert.equal(info.base,'24초/칸')
  assert.match(info.depth,/^17칸 · −[0-9.]+%$/)
  assert.equal(info.crew,'대기')
  assert.equal(info.actual,undefined)
})
