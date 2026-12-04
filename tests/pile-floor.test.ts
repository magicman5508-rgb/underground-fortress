import test from 'node:test'
import assert from 'node:assert/strict'
import {floorPileMarks,PileFloor,visibleTunnelCore} from '../src/pile-floor.ts'
import {balanceOreReserves} from '../src/ore-ground.ts'
import {addMineOrder,addTunnel,activeMiningRates,cellCenter,createCampaignWorld,ground,idAt,soilResource,starterPassage,terrainFor,tick} from '../src/world.ts'
import {portion} from '../src/tunnel.ts'

test('flat and diagonal galleries place piles against their actual curved floor',()=>{
  const flat=new PileFloor([[{x:10,y:100},{x:200,y:100}]],[],20)
  const floor=flat.locate({x:70,y:100})
  assert.equal(floor.x,70)
  assert.ok(floor.y>100+visibleTunnelCore-2&&floor.y<=100+visibleTunnelCore)
  const slope=new PileFloor([[{x:20,y:90},{x:60,y:110},{x:100,y:146}]],[],20)
  const left=slope.locate({x:43,y:101}),right=slope.locate({x:85,y:132})
  assert.ok(left.y>110&&right.y-left.y>22)
})

test('a closed rock layer keeps a pile out of the disconnected gallery below',()=>{
  const cave=new PileFloor([[{x:50,y:100},{x:50,y:141}],[{x:30,y:195},{x:90,y:195}]],[],25)
  const pile=cave.locate({x:50,y:132})
  assert.ok(pile.y>146&&pile.y<158)
  const room=new PileFloor([],[{x:15,y:75,width:36,height:28}],20)
  assert.ok(room.locate({x:23,y:92}).y>100)
  assert.equal(room.locate({x:24,y:17}).y,19)
})

test('all packed resources get separate marks and clearing one is reflected without changing stock',()=>{
  const floor=new PileFloor([[{x:30,y:80},{x:95,y:80}]],[],20)
  const at=()=>({x:60,y:80})
  const counts=[1,2,3,0,5,0,14]
  const before=[...counts]
  const marks=floorPileMarks(floor,new Map([[19,counts]]),at)
  assert.deepEqual(marks.map(m=>m.type),[0,1,2,4,6])
  assert.deepEqual(marks.map(m=>m.count),[1,2,3,5,14])
  assert.equal(new Set(marks.map(m=>m.x)).size,marks.length)
  assert.deepEqual(counts,before)
  counts[1]=0
  assert.equal(floorPileMarks(floor,new Map([[19,counts]]),at).some(m=>m.type===1),false)
})

test('a real iron mining delivery produces a visible ore pile next to excavated dirt',()=>{
  const w=structuredClone(createCampaignWorld(()=>.35))
  w.officers=[]
  const anchor=idAt(19,8)
  w.cells.forEach(cell=>{cell.vein=null})
  w.cells[anchor].vein=0
  w.veins=[{id:0,ore:1,size:1,initial:0,remaining:0,discovered:false,anchor}]
  w.oreBaseline=[1]
  const terrain=terrainFor(w)
  balanceOreReserves(w,terrain)
  for(const worker of w.workers)if(worker.team===7)worker.team=null
  const start=cellCenter(idAt(19,5))
  assert(addTunnel(w,[start,cellCenter(idAt(19,12))],'t6'))
  for(let i=0;i<2000&&!w.veins[0].discovered;i++)tick(w,.05)
  assert(w.veins[0].discovered)
  assert(addMineOrder(w,0,'t5'))
  for(let i=0;i<1500&&!w.cells[anchor].pile[1];i++)tick(w,.05)
  assert(activeMiningRates(w).length>0)
  const sites=new Map<number,number[]>()
  for(const {site,pile} of w.cells)if(site!==null&&pile.some(Boolean)){
    const aggregate=sites.get(site)??pile.map(()=>0)
    pile.forEach((n,i)=>aggregate[i]+=n)
    sites.set(site,aggregate)
  }
  const floor=new PileFloor([starterPassage,...w.tunnels.map(t=>portion(t.path,0,t.opened))],[],ground)
  const marks=floorPileMarks(floor,sites,nav=>terrain.point(nav))
  assert(marks.some(m=>m.type===1&&m.count>0&&m.y>ground))
  assert(marks.some(m=>m.type===soilResource&&m.count>0))
  assert.equal(w.stock[1],0)
})
