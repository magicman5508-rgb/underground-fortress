import test from 'node:test'
import assert from 'node:assert/strict'
import {addTunnel,cellCenter,createCampaignWorld,idAt,tick} from '../src/world.ts'
import {autoWorkerTools,craft,equip,toolMultiplier,type Pickaxe} from '../src/expedition.ts'
import {addTeam,moveWorkers} from '../src/organization.ts'
import {readGame} from '../src/save.ts'

const tool=(id:number,material:number,perk:number,value=8):Pickaxe=>({id,material,rarity:0,perks:[{id:perk,value}]})

test('real tools equip once on an eligible ordinary worker, prioritizing the right specialty',()=>{
  const world=createCampaignWorld(()=>.35)
  const iron=addTeam(world,1,'iron')!
  const worker=world.workers.find(w=>w.team===5)!
  worker.team=iron.id
  const digger=world.workers.find(w=>w.team===6)!
  const tools=[tool(world.serial++,0,4,50),tool(world.serial++,0,0,40)]
  world.pickaxes.push(...tools)
  assert.equal(autoWorkerTools(world).get(worker.id)?.id,tools[0].id)
  assert.equal(autoWorkerTools(world).get(digger.id)?.id,tools[1].id)
  assert.ok(world.workers.filter(w=>w.team===7||w.team===8).every(w=>!autoWorkerTools(world).has(w.id)))
  assert.equal(new Set([...autoWorkerTools(world).values()].map(pick=>pick.id)).size,2)
  const read=readGame({getItem:()=>JSON.stringify(world)}).world!
  assert.deepEqual([...autoWorkerTools(read)], [...autoWorkerTools(world)])
  assert.ok(moveWorkers(world,iron.id,7,1))
  assert.equal(autoWorkerTools(world).has(worker.id),false)
  assert.equal(autoWorkerTools(world).size,2)
})

test('crafting automatically allocates the tool, while legacy officer assignments are retained until released',()=>{
  const world=createCampaignWorld(()=>.35)
  world.stock[4]=4
  assert.equal(craft(world,0,()=>.3),false)
  world.forge={anchor:idAt(22,5),progress:25,queue:[],work:0}
  assert.ok(craft(world,0,()=>.3))
  assert.equal(world.pickaxes.length,0)
  const id=world.forge!.queue[0].pickaxe!.id
  assert.equal(world.stock[4],0)
  assert.equal(autoWorkerTools(world).size,0)
  const crew=world.teams.find(team=>team.job==='smelt')!
  assert.ok(moveWorkers(world,6,crew.id,1))
  for(let i=0;i<600;i++)tick(world,.05)
  assert.equal(world.pickaxes.length,0)
  const supply=world.teams.find(team=>team.job==='forgeSupply')!
  assert.ok(moveWorkers(world,7,supply.id,1))
  for(let i=0;i<2000&&!world.pickaxes.length;i++)tick(world,.05)
  const crafted=world.pickaxes[0]
  assert.equal(crafted?.id,id)
  assert.equal(autoWorkerTools(world).size,1)
  assert.ok(equip(world,world.officers[0],crafted.id))
  assert.equal(autoWorkerTools(world).size,0)
  const read=readGame({getItem:()=>JSON.stringify(world)}).world!
  assert.equal(read.officers[0].pickaxe,crafted.id)
  assert.equal(autoWorkerTools(read).size,0)
  assert.ok(equip(read,read.officers[0],null))
  assert.equal(autoWorkerTools(read).size,1)
})

test('a worker actually excavates faster with the automatically equipped pickaxe',()=>{
  const basic=createCampaignWorld(()=>.3)
  const equipped=structuredClone(basic)
  const pick=tool(equipped.serial++,3,0,50)
  equipped.pickaxes.push(pick)
  const shaft=[cellCenter(idAt(19,5)),cellCenter(idAt(19,7))]
  for(const w of [basic,equipped]){
    assert.ok(addTunnel(w,shaft,'t6'))
    for(let i=0;i<110;i++)tick(w,.05)
  }
  assert.ok(basic.tunnels[0].opened>0)
  assert.ok(equipped.tunnels[0].opened>basic.tunnels[0].opened)
  assert.equal(toolMultiplier(tool(9,0,7,60),false,4,false,false),1.05)
})
