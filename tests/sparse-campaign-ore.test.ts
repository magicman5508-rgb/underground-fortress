import test from 'node:test'
import assert from 'node:assert/strict'
import {bypassColumns} from '../src/geology.ts'
import {oreAhead,oreGround,oreUnitsPerTile} from '../src/ore-ground.ts'
import {readGame} from '../src/save.ts'
import {addTunnel,cellCenter,cellSize,createCampaignWorld,createWorld,ground,idAt,rows,terrainFor,tick,type World} from '../src/world.ts'

function seeded(seed:number){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
}
const oreCount=(world:World)=>world.veins.filter(vein=>vein.ore!==5).length
const volume=(world:World)=>world.veins.reduce((sum,vein)=>sum+vein.initial,0)
test('real new campaigns remove about one third of the common veins, preserving priority sites and retained geometry',()=>{
  let oldTotal=0,newTotal=0,oldVolume=0,newVolume=0
  for(let seed=1;seed<=36;seed++){
    const key=Math.imul(seed,2654435761)>>>0
    const old=createWorld(seeded(key),2,true)
    const next=createCampaignWorld(seeded(key))
    oldTotal+=oreCount(old);newTotal+=oreCount(next);oldVolume+=volume(old);newVolume+=volume(next)
    assert.ok(oreCount(next)/oreCount(old)>=.60&&oreCount(next)/oreCount(old)<=.70)
    assert.deepEqual(next.veins.slice(0,4),old.veins.slice(0,4))
    for(const [newId,vein] of next.veins.entries()){
      const previous=old.veins.find(saved=>saved.anchor===vein.anchor)!
      assert.ok(previous)
      assert.deepEqual(vein,{...previous,id:newId})
      assert.equal(vein.initial%oreUnitsPerTile,0)
    }
    // A remaining vein never shifts to fill empty space left by a removed one.
    for(const [cellId,cell] of next.cells.entries()){
      if(cell.vein===null)continue
      assert.equal(next.veins[cell.vein].anchor,old.veins[old.cells[cellId].vein!].anchor)
    }
    if(seed<=8){
      const terrain=terrainFor(next),ore=oreGround(next,terrain)
      for(const column of bypassColumns){
        const x=(column+1)*cellSize
        assert.deepEqual(oreAhead(next,terrain,ore,{x,y:ground},{x,y:rows*cellSize-1}),[])
      }
    }
  }
  assert.ok(1-newTotal/oldTotal>=.30&&1-newTotal/oldTotal<=.40)
  console.log('Campaign ore across 36 seeds:',oldTotal,'→',newTotal,'veins;',oldVolume,'→',newVolume,'ore units')
})
test('a rare dream vein survives thinning, and an older saved layout plus depletion survive loading',()=>{
  const old=createWorld(()=>0,2,true)
  const next=createCampaignWorld(()=>0)
  const rare=next.veins.find(vein=>vein.ore===5)
  assert.ok(rare)
  assert.deepEqual(rare,{...old.veins.find(vein=>vein.ore===5),id:rare.id})
  const nav=oreGround(old,terrainFor(old)).veins[0][0]
  old.oreMined[nav]=9
  old.veins[0].remaining-=9
  const loaded=readGame({getItem:()=>JSON.stringify(old)}).world!
  assert.deepEqual(loaded.veins,old.veins)
  assert.deepEqual(loaded.cells,old.cells)
  assert.deepEqual(loaded.oreMined,old.oreMined)
})
test('the starter iron can still be found by a real excavation crew in a sparse campaign',()=>{
  const campaign=createCampaignWorld(seeded(37)),iron=campaign.veins[0]
  const start=cellCenter(idAt(19,5)),ore=cellCenter(iron.anchor)
  assert.ok(addTunnel(campaign,[start,{x:start.x,y:start.y+94},{x:ore.x,y:ore.y-40},ore,{x:ore.x,y:ore.y+42}],'t6'))
  for(let i=0;i<3200&&!iron.discovered;i++)tick(campaign,.05)
  assert.equal(iron.discovered,true)
})
