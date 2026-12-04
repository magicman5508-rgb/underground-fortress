import test from 'node:test'
import assert from 'node:assert/strict'
import {addBoreOrder,addTunnel,assignMineOrder,cellCenter,createWorld,idAt,terrainFor,tick} from '../src/world.ts'
import {balanceOreReserves} from '../src/ore-ground.ts'
import {miningTutorialCopy,miningTutorialVein,obstructedTutorialOrder,reenableTutorial} from '../src/tutorial-mining.ts'
import {readGame} from '../src/save.ts'

function prepare(){
  const world=structuredClone(createWorld(()=>.35,2))
  for(const cell of world.cells)cell.vein=null
  const anchor=idAt(19,8)
  world.cells[anchor].vein=0
  world.veins=[{id:0,ore:1,size:1,initial:0,remaining:0,discovered:false,anchor}]
  world.oreBaseline=[1]
  balanceOreReserves(world,terrainFor(world))
  assert.ok(addTunnel(world,[cellCenter(idAt(19,5)),cellCenter(idAt(19,12))],'w5'))
  return world
}
const reload=(w:ReturnType<typeof prepare>)=>readGame({getItem:()=>JSON.stringify(w)}).world!
function discover(w:ReturnType<typeof prepare>){
  for(let i=0;!w.veins[0].discovered&&i<2300;i++)tick(w,.05)
  assert.ok(w.veins[0].discovered)
}

test('first actual ore discovery records a pending lesson, and bore alone never completes it',()=>{
  const world=prepare()
  assert.equal(miningTutorialVein(world),undefined)
  discover(world)
  assert.equal(world.miningTutorial,0)
  assert.equal(miningTutorialVein(world),0)
  const dig=obstructedTutorialOrder(world,0)
  assert.equal(dig?.id,world.tunnels[0].id)
  assert.ok(!world.orders.some(o=>o.kind==='mine'))
  assert.ok(addBoreOrder(world,dig!.id))
  assert.equal(miningTutorialVein(world),0)
  const saved=reload(world)
  assert.equal(miningTutorialVein(saved),0)
  assert.equal(assignMineOrder(saved,0,'t99'),false)
  assert.equal(miningTutorialVein(saved),0)
  assert.ok(assignMineOrder(saved,0,'all'))
  assert.equal(saved.miningTutorial,'done')
  assert.equal(miningTutorialVein(reload(saved)),undefined)
})

test('skip hides the ore lesson and deliberate re-enable restores it without changing tickets or existing work',()=>{
  const world=prepare()
  world.tutorial='skipped'
  world.recruitTickets=4
  discover(world)
  assert.equal(world.miningTutorial,0)
  assert.equal(miningTutorialVein(world),undefined)
  const loaded=reload(world), orders=JSON.stringify(loaded.orders)
  assert.ok(reenableTutorial(loaded))
  assert.equal(loaded.tutorial,undefined)
  assert.equal(miningTutorialVein(loaded),0)
  assert.equal(loaded.recruitTickets,4)
  assert.equal(JSON.stringify(loaded.orders),orders)
  loaded.tutorial='done'
  assert.equal(miningTutorialVein(loaded),0)
  assert.ok(assignMineOrder(loaded,0,'all'))
  assert.ok(reenableTutorial(loaded))
  assert.equal(loaded.miningTutorial,'done')
})

test('contextual guidance distinguishes selecting teams, paths, sustained mining and bore work',()=>{
  assert.match(miningTutorialCopy({access:'ready',chosen:false,tunnelBlocked:false}),/팀을 고른 뒤/)
  assert.match(miningTutorialCopy({access:'no-worker',chosen:false,tunnelBlocked:false}),/조직에서/)
  assert.match(miningTutorialCopy({access:'no-route',chosen:true,tunnelBlocked:true}),/관통 채굴/)
  assert.match(miningTutorialCopy({access:'ready',chosen:true,tunnelBlocked:true}),/명령이에요.+달라요/)
})
