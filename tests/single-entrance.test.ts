import assert from 'node:assert/strict'
import test from 'node:test'
import {trace} from '../src/tunnel.ts'
import {addTunnel,buildTerrain,cellCenter,createCampaignWorld,gateHalfWidth,gateX,ground,idAt,soilResource,starterPassage,terrainFor,tunnelAllowed} from '../src/world.ts'
import {readGame} from '../src/save.ts'

test('the road remains walkable, but new tunnel paths cannot cross the surface outside the original gate',()=>{
  const w=createCampaignWorld(()=>.27)
  const road=cellCenter(idAt(14,5)),below=cellCenter(idAt(14,8))
  assert.equal(tunnelAllowed(w,[road,below]),false)
  assert.equal(addTunnel(w,[road,below],'t6'),false)
  assert.equal(addTunnel(w,[starterPassage[0],road,below],'t6'),false)
  assert(addTunnel(w,[starterPassage[0],starterPassage[1],below],'t6'))
  const terrain=terrainFor(w),surface=terrain.routes(terrain.id(starterPassage[0]))
  assert(surface.has(terrain.id(road)))
  assert(surface.has(terrain.id(starterPassage[1])))
})

test('a saved non-gate shaft is sealed at the surface without deleting the dug tunnel or supplies',()=>{
  const w=createCampaignWorld(()=>.27)
  const road=cellCenter(idAt(14,5)),deep=cellCenter(idAt(14,8))
  const path=trace([road,deep])
  const shaft={id:w.serial++,path,opened:path.at(-1)!.distance}
  w.tunnels.push(shaft)
  const terrain=buildTerrain(w,false)
  const shaftNode=terrain.id(deep)
  assert.equal(terrain.open[shaftNode],1)
  const roadMap=terrain.routes(terrain.id(road))
  assert(!roadMap.has(shaftNode))
  assert(roadMap.has(terrain.id(starterPassage[1])))
  for(const nav of roadMap.keys()){
    const point=terrain.point(nav)
    if(point.y>=terrain.surfaceY+6&&point.y<ground+6)assert(Math.abs(point.x-gateX)<=gateHalfWidth)
  }
  const worker=w.workers[0]
  worker.at=shaftNode
  worker.load={type:soilResource,count:3}
  worker.forgeCargo={order:95,type:1,count:1}
  w.cells[idAt(14,8)].site=shaftNode
  w.cells[idAt(14,8)].pile[soilResource]=4
  const saved=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert.deepEqual(saved.tunnels,[shaft])
  assert.deepEqual(saved.cells[idAt(14,8)].pile,w.cells[idAt(14,8)].pile)
  assert.deepEqual(saved.stock,w.stock)
  assert.deepEqual(saved.workers[0].load,worker.load)
  assert.deepEqual(saved.workers[0].forgeCargo,worker.forgeCargo)
  assert.equal(saved.workers[0].at,terrain.id(starterPassage[0]))
})

test('workers in a former side shaft connected underground keep their location and a path via the gate',()=>{
  const w=createCampaignWorld(()=>.27)
  w.veins=[]
  w.cells.forEach(cell=>{cell.vein=null})
  const oldMouth=cellCenter(idAt(14,5)),deep=cellCenter(idAt(14,8))
  const path=trace([oldMouth,deep,cellCenter(idAt(19,8)),starterPassage[1]])
  w.tunnels.push({id:w.serial++,path,opened:path.at(-1)!.distance})
  const deepNode=terrainFor(w).id(deep)
  const worker=w.workers[0]
  worker.at=deepNode
  const saved=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert.equal(saved.workers[0].at,deepNode)
  const terrain=terrainFor(saved),routes=terrain.routes(terrain.id(oldMouth))
  assert(routes.has(deepNode))
  let node=deepNode,bridged=false
  while(routes.get(node)!==node){
    const p=terrain.point(node)
    if(p.y>=ground&&p.y<ground+6){assert(Math.abs(p.x-gateX)<=gateHalfWidth);bridged=true}
    node=routes.get(node)!
  }
  assert(bridged)
})
