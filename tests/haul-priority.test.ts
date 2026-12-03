import test from 'node:test'
import assert from 'node:assert/strict'
import {addWorker,cellCenter,createWorld,depot,idAt,soilResource,storageCaps,terrainFor,tick} from '../src/world.ts'
import {warehouseTarget} from '../src/warehouse.ts'
import {readGame,writeRound} from '../src/save.ts'

function fixture(){
  const world=createWorld(()=>.35)
  const worker=world.workers[2]
  world.workers=[worker]
  const terrain=terrainFor(world)
  const origin=cellCenter(depot)
  const offset=(dx:number,dy:number)=>terrain.id({x:origin.x+dx,y:origin.y+dy})
  return {world,worker,terrain,offset}
}

test('automatic hauling breaks stocked-bay ties by traversable path rather than straight line',()=>{
  const {world,worker,terrain,offset}=fixture()
  world.stock[soilResource]=warehouseTarget(storageCaps[soilResource])
  world.stock[4]=warehouseTarget(storageCaps[4])
  // Soil is visually close to the depot but only reachable around the long L-shaped tunnel.
  const arc=Array.from({length:5},(_,j)=>offset(60,(j+1)*6))
  const back=Array.from({length:8},(_,j)=>offset(54-j*6,30))
  terrain.openNodes([...arc,...back])
  const soil=world.cells[idAt(12,6)],stone=world.cells[idAt(10,5)]
  soil.site=offset(12,30)
  soil.pile[soilResource]=10
  stone.site=offset(-48,0)
  stone.pile[4]=10
  assert.ok(terrain.routes(worker.at).has(soil.site))
  tick(world,.05)
  assert.equal(worker.next,offset(-6,0))
})

test('a chosen material takes precedence, but full or unreachable preferred piles fall back to nearest',()=>{
  for(const condition of ['available','full','unreachable'] as const){
    const {world,worker,offset}=fixture()
    world.teams[1].haulPriority=soilResource
    world.stock[soilResource]=warehouseTarget(storageCaps[soilResource])
    const rock=world.cells[idAt(12,5)],soil=world.cells[idAt(13,5)]
    rock.site=worker.at
    rock.pile[4]=10
    soil.site=condition==='unreachable'?offset(60,60):offset(60,0)
    soil.pile[soilResource]=10
    if(condition==='full')world.stock[soilResource]=storageCaps[soilResource]
    tick(world,.05)
    if(condition==='available'){
      assert.equal(worker.next,offset(6,0))
      assert.equal(worker.load,null)
    }else{
      assert.equal(worker.next,null)
      assert.equal(worker.load?.type,4)
    }
  }
})

test('tribute beats explicit preferences and the closest site; ore for missing ingots also qualifies',()=>{
  const {world,worker,offset}=fixture()
  const near=world.cells[depot],far=world.cells[idAt(14,5)]
  near.site=worker.at
  far.site=offset(60,0)
  near.pile[4]=10
  far.pile[soilResource]=10
  world.teams[1].haulPriority=4
  tick(world,.05)
  assert.equal(worker.next,offset(6,0))
  worker.next=null;worker.step=0
  world.tribute=2
  world.ingots[2]=5
  world.stock[3]=10
  far.pile[soilResource]=0
  far.pile[1]=10
  tick(world,.05)
  assert.equal(worker.next,offset(6,0))
})

test('automatic hauling fills the bay farthest below its target once the tribute is covered',()=>{
  const {world,worker,offset}=fixture()
  const soil=world.cells[depot],rock=world.cells[idAt(14,5)]
  soil.site=worker.at;soil.pile[soilResource]=10
  rock.site=offset(60,0);rock.pile[4]=10
  world.stock[soilResource]=30
  tick(world,.05)
  assert.equal(worker.next,offset(6,0))
})

test('equally close stocked bays share turns without re-reserving capacity',()=>{
  const {world,worker}=fixture()
  const cell=world.cells[depot]
  cell.site=worker.at
  cell.pile[soilResource]=30
  cell.pile[4]=30
  world.stock[soilResource]=warehouseTarget(storageCaps[soilResource])
  world.stock[4]=warehouseTarget(storageCaps[4])
  tick(world,.05)
  assert.equal(worker.load?.type,soilResource)
  tick(world,.05)
  tick(world,.05)
  assert.equal(worker.load?.type,4)
  tick(world,.05)
  tick(world,.05)
  assert.equal(worker.load?.type,soilResource)
  tick(world,.05)

  world.teams[1].haulPriority=4
  const second=addWorker(world,world.teams[1].id)
  world.stock[4]=storageCaps[4]-1
  tick(world,.05)
  assert.deepEqual(worker.load,{type:4,count:1})
  assert.equal(second.load?.type,soilResource)
  tick(world,.05)
  assert.equal(world.stock[4],storageCaps[4])
})

test('incoming cargo fills the last tribute shortfall and a full bay reports why a pile waits',()=>{
  const {world,worker}=fixture()
  const other=addWorker(world,world.teams[1].id)
  const cell=world.cells[depot]
  cell.site=worker.at
  cell.pile[soilResource]=10
  cell.pile[4]=10
  world.stock[soilResource]=29
  other.load={type:soilResource,count:1}
  tick(world,.05)
  assert.equal(worker.load?.type,4)
  assert.equal(world.stock[soilResource],30)
  tick(world,.05)
  cell.pile[soilResource]=0
  world.stock[4]=storageCaps[4]
  tick(world,.05)
  assert.equal(worker.status,'창고 부족 · 입고 대기')
  assert.ok(cell.pile[4]>0)
})

test('forge orders already reserved do not trigger a second round of priority transport',()=>{
  const {world,worker}=fixture()
  world.tribute=2
  world.ingots[2]=5
  world.forge={anchor:idAt(20,5),progress:25,work:5,queue:[{type:1,count:10}]}
  const cell=world.cells[depot]
  cell.site=worker.at;cell.pile[1]=10;cell.pile[4]=10
  world.stock[1]=2
  tick(world,.05)
  assert.equal(worker.load?.type,4)
})

test('explicit priorities survive save and old teams default to automatic',()=>{
  const {world}=fixture()
  const memory=new Map<string,string>()
  const storage={setItem:(k:string,v:string)=>void memory.set(k,v),getItem:(k:string)=>memory.get(k)??null}
  writeRound(storage,world)
  assert.equal(readGame(storage).world?.teams[1].haulPriority,undefined)
  world.teams[1].haulPriority=4
  writeRound(storage,world)
  assert.equal(readGame(storage).world?.teams[1].haulPriority,4)
})
