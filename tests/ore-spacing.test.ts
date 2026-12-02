import test from 'node:test'
import assert from 'node:assert/strict'
import {bypassColumns} from '../src/geology.ts'
import {oreAhead,oreGround,oreUnitsPerTile} from '../src/ore-ground.ts'
import {cellSize,createWorld,ground,neighbors,rows,terrainFor} from '../src/world.ts'

function seeded(seed:number){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)
}

test('new worlds use compact separate veins and retain useful ore across their districts',()=>{
  const cap=[4,5,4,6,0,2]
  for(let seed=1;seed<=24;seed++){
    const world=createWorld(seeded(seed*11939))
    assert.deepEqual(world.veins.slice(0,4).map(vein=>vein.ore),[1,3,2,0])
    const mass=[0,0,0,0,0,0]
    for(const vein of world.veins){
      assert.ok(vein.size<=cap[vein.ore])
      assert.ok(vein.initial>0&&vein.initial%oreUnitsPerTile===0)
      mass[vein.ore]+=vein.size
    }
    assert.ok(mass[0]>=20&&mass[1]>=50&&mass[2]>=45&&mass[3]>=75)
    world.cells.forEach((cell,id)=>{
      if(cell.vein!==null)assert.ok(neighbors(id).every(i=>world.cells[i].vein===null||world.cells[i].vein===cell.vein))
    })
  }
})

test('a full-width tunnel fits each reserved shaft without touching physical ore',()=>{
  for(const seed of [1,19,37,257,2026]){
    const world=createWorld(seeded(seed))
    const terrain=terrainFor(world),ore=oreGround(world,terrain)
    for(const column of bypassColumns){
      const x=(column+1)*cellSize
      assert.deepEqual(oreAhead(world,terrain,ore,{x,y:ground},{x,y:rows*cellSize-1}),[])
    }
  }
})
