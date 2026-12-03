import test from 'node:test'
import assert from 'node:assert/strict'
import {Terrain} from '../src/terrain.ts'

function reference(terrain:Terrain,start:number){
  const {columns,rows,open}=terrain
  const previous=new Map([[start,start]]), queue=[start]
  for(let i=0;i<queue.length;i++){
    const id=queue[i],x=id%columns,y=Math.floor(id/columns)
    for(const dy of [-1,0,1])for(const dx of [-1,0,1]){
      if(!(dx||dy)||x+dx<0||x+dx>=columns||y+dy<0||y+dy>=rows)continue
      const next=id+dy*columns+dx
      if(!open[next]||previous.has(next)||dx&&dy&&(!open[id+dx]||!open[id+dy*columns]))continue
      previous.set(next,id);queue.push(next)
    }
  }
  return [...previous]
}

test('fast routes preserve path choice and order across repeated searches and terrain changes',()=>{
  let rng=203841
  const rand=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/0x100000000)
  for(let i=0;i<25;i++){
    const terrain=new Terrain(90,72,0)
    terrain.open.forEach((_,id)=>{terrain.open[id]=Number(rand()>.3)})
    const first=terrain.routes(0)
    const original=[...first]
    for(let j=0;j<16;j++){
      const start=Math.floor(rand()*terrain.open.length)
      assert.deepEqual([...terrain.routes(start)],reference(terrain,start))
      terrain.openNodes([Math.floor(rand()*terrain.open.length)])
    }
    assert.deepEqual([...first],original)
  }
})
