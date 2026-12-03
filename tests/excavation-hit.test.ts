import test from 'node:test'
import assert from 'node:assert/strict'
import {cancelOrder,createCampaignWorld,terrainFor,type DigOrder} from '../src/world.ts'
import {excavationHit,tunnelPlans} from '../src/excavation-hit.ts'
import {pointOn,trace,type Point} from '../src/tunnel.ts'

function fixture(){
  const world=createCampaignWorld(()=>.5)
  const plan=(id:number,points:Point[],opened:number)=>{
    const tunnel={id,path:trace(points),opened}
    const order:DigOrder={id,cells:[],kind:'tunnel',target:'all'}
    world.tunnels.push(tunnel);world.orders.push(order)
    return {tunnel,order}
  }
  return {world,plan}
}

test('picks the closest remaining curved plan between its rendered dots, using screen-space tolerance',()=>{
  const {world,plan}=fixture()
  const first=plan(100,[{x:700,y:230},{x:760,y:245},{x:805,y:330}],25)
  plan(101,[{x:700,y:255},{x:754,y:259},{x:800,y:360}],0)
  const point=pointOn(first.tunnel.path,37)
  assert.equal(excavationHit(world,point,1),100)
  assert.equal(excavationHit(world,{x:700,y:230},1),undefined)
  assert.equal(excavationHit(world,{x:700,y:269},.5),101)
  assert.equal(excavationHit(world,{x:700,y:269},2),undefined)
})

test('ignores completed and invisible ore-blocked plans; can select paused and bore-approved plans',()=>{
  const {world,plan}=fixture()
  const {tunnel,order}=plan(200,[{x:700,y:230},{x:780,y:230}],16)
  assert.equal(excavationHit(world,{x:740,y:230},1),200)
  order.paused=true
  assert.equal(excavationHit(world,{x:740,y:230},1),200)
  order.waiting=true
  assert.equal(excavationHit(world,{x:740,y:230},1),undefined)
  world.orders.push({kind:'bore',id:201,digId:200,target:'all'})
  assert.equal(excavationHit(world,{x:740,y:230},1),200)
  tunnel.opened=80
  assert.equal(excavationHit(world,{x:740,y:230},1),undefined)
})

test('cancel erases the selected plan and linked bore without touching another line or already excavated terrain',()=>{
  const {world:fixtureWorld,plan}=fixture()
  fixtureWorld.veins=[];for(const cell of fixtureWorld.cells)cell.vein=null
  const selected=plan(300,[{x:702,y:216},{x:702,y:380}],70)
  plan(301,[{x:702,y:216},{x:778,y:370}],0)
  selected.order.waiting=true
  fixtureWorld.orders.push({id:302,kind:'bore',digId:300,target:'all'})
  const world=structuredClone(fixtureWorld)
  const tapped={x:702,y:320}
  assert.equal(excavationHit(world,tapped,1),300)
  const ground=terrainFor(world),opened=ground.id({x:702,y:270})
  assert.ok(ground.open[opened])
  assert.ok(cancelOrder(world,300))
  assert.deepEqual(world.orders.map(o=>o.id),[301])
  assert.deepEqual([...tunnelPlans(world)].map(o=>o.order.id),[301])
  assert.equal(excavationHit(world,tapped,1),undefined)
  assert.equal(world.tunnels.find(t=>t.id===300)?.opened,70)
  assert.ok(terrainFor(world).open[opened])
  const restored=structuredClone(world)
  assert.ok(terrainFor(restored).open[opened])
})
