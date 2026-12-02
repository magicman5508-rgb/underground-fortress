import test from 'node:test'
import assert from 'node:assert/strict'
import {addWorker,cellCenter,createWorld,depot,idAt,soilResource,storageCaps,terrainFor,tick} from '../src/world.ts'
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

test('automatic hauling picks the shortest traversable path, not the nearest straight line or unpaid tribute',()=>{
  const {world,worker,terrain,offset}=fixture()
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

test('equally close resources share pickup turns and in-flight cargo reserves the remaining cap',()=>{
  const {world,worker}=fixture()
  const cell=world.cells[depot]
  cell.site=worker.at
  cell.pile[soilResource]=30
  cell.pile[4]=30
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
  assert.equal(world.stock[soilResource],18)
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
