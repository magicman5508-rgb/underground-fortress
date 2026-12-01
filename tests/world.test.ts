import test from 'node:test'
import assert from 'node:assert/strict'
import {addOrder,createWorld,hire,idAt,neighbors,origin,segment,tick,veinAt,xAt,yAt,workDuration} from '../src/world.ts'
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
  const ids=points.map(([x,y])=>idAt(x,y))
  return [ids[0],...ids.slice(1).flatMap((id,i)=>segment(ids[i],id))]
}
// The survey describes this entire belt. The player does not need to read the seed.
const ironSurvey=path([19,5],[19,7],[20,8],[23,8],[23,9],[20,9])

test('repeatable starter payroll and tribute, randomized connected finite veins with greater gold reserves',()=>{
  const a=createWorld(seeded(1)), b=createWorld(seeded(2))
  assert.equal(a.workers.length,4)
  assert.ok(a.workers.every(w=>w.profile.rarity===0&&w.profile.perks.length===5&&w.pickaxe===null))
  assert.deepEqual(a.workers,b.workers)
  assert.deepEqual(a.workers.map(w=>w.team),[3,3,4,null])
  assert.deepEqual(a.stock,b.stock)
  assert.deepEqual(a.stock,[0,0,0,5,0,0])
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
    assert.ok(vein.initial>=(vein.ore===0?1200:360))
  }
  assert.ok(a.veins.filter(v=>v.ore===0).length<a.veins.filter(v=>v.ore===1).length)
  const gold=a.veins.find(v=>v.ore===0)!
  assert.ok(addOrder(a,path([xAt(gold.anchor),5],[xAt(gold.anchor),yAt(gold.anchor)]),'all'))
  advance(a,115)
  assert.ok(gold.discovered)
  assert.ok(gold.remaining<gold.initial&&gold.remaining>0)
})

test('single narrow face receives one worker and takes more than two seconds',()=>{
  const world=createWorld(seeded(3))
  const target=idAt(19,7)
  assert.equal(addOrder(world,[idAt(63,25)],'all'),false)
  for(const w of world.workers.slice(0,2))w.at=idAt(19,6)
  assert.ok(addOrder(world,[target],'t3'))
  assert.ok(addOrder(world,[target],'t3'))
  advance(world,1)
  assert.ok(world.cells[target].progress>=1&&world.cells[target].progress<1.5)
  advance(world,1)
  assert.equal(world.cells[target].open,false)
  advance(world,1)
  assert.equal(world.cells[target].open,true)
  assert.ok(workDuration(idAt(40,22),true)>workDuration(target,true))
})

test('two connected fronts can be worked in parallel while movement stays in open space',()=>{
  const world=createWorld(seeded(5))
  const entrance=idAt(19,6), left=idAt(18,6), right=idAt(20,6)
  for(const w of world.workers.slice(0,2))w.at=entrance
  assert.ok(addOrder(world,[left],'t3'))
  assert.ok(addOrder(world,[right],'t3'))
  advance(world,1)
  assert.ok(world.cells[left].progress>0&&world.cells[right].progress>0)
  for(let i=0;i<240;i++){
    tick(world,.05)
    for(const worker of world.workers){
      assert.ok(world.cells[worker.at].open)
      if(worker.next!==null){
        assert.ok(world.cells[worker.next].open)
        assert.ok(neighbors(worker.at).includes(worker.next))
      }
    }
  }
})

test('four starters make the first tribute with the 1x simulation, actual haulage and smelting',()=>{
  for(let seed=1;seed<=24;seed++){
    const world=createWorld(seeded(seed))
    assert.ok(addOrder(world,ironSurvey,'t3'))
    const hauler=world.workers[2]
    hauler.team=null
    advance(world,45)
    assert.ok(world.veins[0].discovered)
    assert.ok(world.veins[0].remaining<world.veins[0].initial)
    assert.ok(world.cells.some(c=>c.pile[1]>0))
    assert.equal(world.stock[1],0)
    assert.equal(smelt(world,1,5),false)
    hauler.team=4
    for(let i=0;world.stock[1]<5&&i<1900;i++)tick(world,.05)
    assert.ok(world.stock[1]>=5,'seed '+seed)
    assert.ok(world.time<140)
    assert.deepEqual(world.ingots,[0,0,0])
    assert.ok(smelt(world,1,5))
    assert.equal(world.stock[3],0)
    assert.ok(payTribute(world))
    assert.equal(world.tribute,1)
    assert.deepEqual(world.ingots,[0,0,0])
    assert.deepEqual(tributeSchedule[world.tribute],{day:8,ingots:[0,5,5]})
  }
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
  old.workers[0].profile.slot=1
  old.workers[0].profile.attempts=3
  const legacy=JSON.parse(JSON.stringify(snapshot(old.workers[0])))
  old.workers[0].profile.perks[0].value=99
  const world=createWorld(seeded(13))
  assert.ok(world.workers.every(w=>!w.legacy))
  assert.equal(resurrect(world,legacy),false)
  world.stock[4]=6
  world.ingots[1]=2
  assert.equal(buildAltar(world),true)
  world.ingots[2]=2
  assert.equal(resurrect(world,legacy),true)
  assert.equal(resurrect(world,legacy),false)
  const revived=world.workers[4]
  assert.equal(revived.legacy,true)
  assert.equal(revived.profile.slot,1)
  assert.equal(revived.profile.attempts,3)
  assert.notEqual(revived.profile.perks[0].value,99)
  revived.profile.perks[0].value=50
  assert.notEqual(legacy.profile.perks[0].value,50)
})

test('per-worker equipment, three unique perks, optional dream mineral and capped relics',()=>{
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
  const pick=world.pickaxes[0], worker=world.workers[0]
  assert.ok(equip(world,worker,pick.id))
  assert.equal(equip(world,world.workers[1],pick.id),false)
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
  const ore=idAt(19,7), worker=world.workers[1]
  assert.ok(addOrder(world,[origin,...segment(origin,ore)],'w'+worker.id))
  worker.team=null
  advance(world,15)
  assert.equal(world.cells[ore].open,false)
  worker.team=3
  advance(world,15)
  assert.equal(world.cells[ore].open,true)
  world.stock[4]=2
  assert.ok(hire(world))
  assert.equal(world.workers.length,5)
})

test('opening fuel can be replenished by hauling coal for the second tribute',()=>{
  const world=createWorld(seeded(37))
  assert.ok(addOrder(world,ironSurvey,'all'))
  advance(world,65)
  assert.ok(smelt(world,1,5))
  assert.ok(payTribute(world))
  world.orders=[]
  const coal=path([15,5],[15,9],[12,9],[12,10],[15,10],[15,11],[12,11])
  const copper=path([27,5],[27,10],[31,10],[31,11],[27,11],[27,12],[31,12])
  assert.ok(addOrder(world,coal,'w5'))
  assert.ok(addOrder(world,copper,'w6'))
  world.workers[3].team=4
  advance(world,200)
  assert.ok(world.stock[3]>=10)
  assert.ok(smelt(world,1,5))
  assert.ok(smelt(world,2,5))
  assert.ok(payTribute(world))
  assert.equal(world.tribute,2)
})

test('a generated dream seam can be excavated, carried and crafted into a mythic pickaxe',()=>{
  const world=createWorld(()=>0)
  const dream=world.veins.find(v=>v.ore===5)!
  const x=xAt(dream.anchor),y=yAt(dream.anchor)
  assert.ok(addOrder(world,path([x,5],[x,y]),'all'))
  advance(world,225)
  assert.equal(dream.discovered,true)
  assert.equal(world.stock[5],3)
  assert.equal(craft(world,4,()=>0),true)
  assert.equal(world.stock[5],2)
  assert.equal(world.pickaxes[0].rarity,4)
})
