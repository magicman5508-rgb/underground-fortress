import test from 'node:test'
import assert from 'node:assert/strict'
import {addBoreOrder,addTunnel,assignMineOrder,cellCenter,createCampaignWorld,createWorld,idAt,terrainFor,tick} from '../src/world.ts'
import {balanceOreReserves} from '../src/ore-ground.ts'
import {miningTutorialCopy,miningTutorialVein,obstructedTutorialOrder,reenableTutorial,tutorialMineTeam} from '../src/tutorial-mining.ts'
import {readGame} from '../src/save.ts'

function prepare(specialized=false){
  const world=structuredClone(specialized?createCampaignWorld(()=>.35):createWorld(()=>.35,2))
  for(const cell of world.cells)cell.vein=null
  const anchor=idAt(19,8)
  world.cells[anchor].vein=0
  world.veins=[{id:0,ore:1,size:1,initial:0,remaining:0,discovered:false,anchor}]
  world.oreBaseline=[1]
  balanceOreReserves(world,terrainFor(world))
  assert.ok(addTunnel(world,[cellCenter(idAt(19,5)),cellCenter(idAt(19,12))],specialized?'all':'w5'))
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

test('guided map tap chooses a reachable iron crew, while discovery and preview do not queue work',()=>{
  const world=prepare(true)
  assert.equal(tutorialMineTeam(world,0),undefined)
  discover(world)
  const iron=world.teams.find(team=>team.job==='iron')!
  const orders=structuredClone(world.orders)
  assert.equal(tutorialMineTeam(world,0)?.id,iron.id)
  assert.deepEqual(world.orders,orders)
  assert.ok(assignMineOrder(world,0,'t'+iron.id))
  assert.equal(world.miningTutorial,'done')
  assert.equal(tutorialMineTeam(world,0),undefined)
  assert.equal(world.orders.filter(order=>order.kind==='mine').length,1)
})

test('guided tap is disabled when the lesson is skipped, the crew is busy, or there is no worker or path',()=>{
  const world=prepare(true)
  discover(world)
  const iron=world.teams.find(team=>team.job==='iron')!
  world.tutorial='skipped'
  assert.equal(tutorialMineTeam(world,0),undefined)
  delete world.tutorial
  world.orders.push({id:99,vein:1,kind:'mine',target:'t'+iron.id})
  assert.equal(tutorialMineTeam(world,0),undefined)
  world.orders.pop()
  const worker=world.workers.find(worker=>worker.team===iron.id)!
  const original=worker.at
  worker.at=terrainFor(world).id({x:2800,y:1000})
  assert.equal(tutorialMineTeam(world,0),undefined)
  worker.at=original;worker.team=null
  assert.equal(tutorialMineTeam(world,0),undefined)
})
