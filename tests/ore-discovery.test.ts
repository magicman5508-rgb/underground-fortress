import test from 'node:test'
import assert from 'node:assert/strict'
import {addBoreOrder,addMineOrder,addRoom,addTunnel,cancelOrder,cellCenter,createWorld,digPlanState,idAt,isDigOrder,setOrderPaused,takeOreDiscoveries,terrainFor,tick,type World} from '../src/world.ts'
import {balanceOreReserves,oreGround} from '../src/ore-ground.ts'

function setup(rulesVersion?:2,second?:number):World{
  const world=structuredClone(createWorld(()=>.35,rulesVersion))
  world.cells.forEach(cell=>cell.vein=null)
  const cells=[idAt(19,8),...(second===undefined?[]:[second])]
  for(const [i,id] of cells.entries())world.cells[id].vein=i
  world.veins=cells.map((anchor,id)=>({id,ore:id+1,size:1,initial:0,remaining:0,discovered:false,anchor}))
  world.oreBaseline=cells.map(()=>1)
  balanceOreReserves(world,terrainFor(world))
  return world
}
const through=(world:World,limit:number,stop:()=>boolean)=>{
  for(let i=0;i<limit*20;i++){
    if(stop())return true
    tick(world,.05)
  }
  return stop()
}
const shaft=(column:number,row:number)=>[cellCenter(idAt(column,5)),cellCenter(idAt(column,row))]

test('first contact announces one deposit, halts only that tunnel and waits for explicit mining',()=>{
  const world=setup(2)
  assert.ok(addTunnel(world,shaft(19,12),'w5'))
  assert.ok(addTunnel(world,shaft(16,12),'w6'))
  const [blocked,independent]=world.tunnels
  assert.ok(through(world,110,()=>world.veins[0].discovered))
  const order=world.orders.find(order=>order.id===blocked.id)
  assert.ok(order&&isDigOrder(order)&&order.waiting)
  assert.deepEqual(order.blockedBy,[0])
  assert.deepEqual(takeOreDiscoveries(world),[{orderId:blocked.id,veinId:0}])
  assert.deepEqual(takeOreDiscoveries(world),[])
  const started=independent.opened, paused=blocked.opened
  const before=world.time
  assert.ok(through(world,30,()=>independent.opened>started+20))
  assert.ok(world.time>before)
  assert.equal(blocked.opened,paused)
  assert.equal(world.veins[0].remaining,100)
  assert.equal(world.orders.some(order=>order.kind==='mine'),false)
  assert.deepEqual(takeOreDiscoveries(world),[])
  assert.ok(addMineOrder(world,0))
  assert.ok(through(world,40,()=>world.veins[0].remaining<100))
})

test('queued geometry alone is not discovery; the miner has to reach the room face',()=>{
  const world=setup(2,idAt(19,6))
  const cell=world.veins[1].anchor
  assert.ok(addRoom(world,[cell],'w6'))
  const room=world.orders[0]
  tick(world,.05)
  assert.equal(world.veins[1].discovered,false)
  assert.deepEqual(takeOreDiscoveries(world),[])
  assert.ok(through(world,30,()=>world.veins[1].discovered))
  assert.deepEqual(takeOreDiscoveries(world),[{orderId:room.id,veinId:1}])
  assert.ok(isDigOrder(room)&&room.waiting)
  assert.equal(world.cells[cell].roomProgress,0)
})

test('old rounds still auto-register sustained mining while existing manual bore remains usable in new rounds',()=>{
  const legacy=setup()
  assert.ok(addTunnel(legacy,shaft(19,11),'w5'))
  assert.ok(through(legacy,110,()=>legacy.veins[0].discovered))
  assert.ok(legacy.orders.some(order=>order.kind==='mine'))
  assert.deepEqual(takeOreDiscoveries(legacy),[])
  const world=setup(2,idAt(19,11))
  assert.ok(addTunnel(world,shaft(19,13),'w5'))
  const tunnel=world.tunnels[0]
  assert.ok(through(world,95,()=>world.veins[0].discovered))
  assert.ok(addBoreOrder(world,tunnel.id))
  const nav=oreGround(world,terrainFor(world)).veins[0][0]
  world.oreMined[nav]=99
  world.veins[0].remaining=1
  world.tribute=99
  assert.ok(through(world,200,()=>world.veins[1].discovered))
  assert.ok(world.orders.find(order=>order.id===tunnel.id&&isDigOrder(order)&&order.waiting))
  assert.equal(world.orders.some(order=>order.kind==='bore'),false)
  assert.equal(world.veins[1].remaining,100)
  assert.deepEqual(takeOreDiscoveries(world),[{orderId:tunnel.id,veinId:0},{orderId:tunnel.id,veinId:1}])
})

test('canceling a bore hides the dotted extension immediately without removing an open tunnel',()=>{
  const world=setup(2)
  assert.ok(addTunnel(world,shaft(19,12),'w5'))
  const [tunnel]=world.tunnels
  const dig=world.orders.find(isDigOrder)!
  assert.equal(digPlanState(dig,undefined),'digging')
  assert.ok(through(world,110,()=>world.veins[0].discovered))
  assert.equal(digPlanState(dig,undefined),undefined)
  assert.ok(addBoreOrder(world,dig.id))
  const bore=world.orders.find(o=>o.kind==='bore')!
  assert.equal(digPlanState(dig,bore),'boring')
  assert.ok(setOrderPaused(world,bore.id,true))
  assert.equal(digPlanState(dig,bore),'paused')
  const opened=tunnel.opened
  assert.ok(cancelOrder(world,bore.id))
  assert.equal(digPlanState(dig,world.orders.find(o=>o.kind==='bore')),undefined)
  assert.ok(world.orders.includes(dig))
  assert.ok(tunnel.opened>0)
  assert.equal(tunnel.opened,opened)
  assert.ok(addBoreOrder(world,dig.id))
  assert.equal(digPlanState(dig,world.orders.find(o=>o.kind==='bore')),'boring')
})
