import test from 'node:test'
import assert from 'node:assert/strict'
import {fields,options,rarities,recruit,train,trainingCost,resolveTraining} from '../src/recruit.ts'

test('10,000 equally likely rolls match all five rarity probabilities exactly',()=>{
  const counts=[0,0,0,0,0]
  for(let i=0;i<10000;i++) counts[recruit(()=>((i+.5)/10000)).rarity]++
  assert.deepEqual(counts,[7000,2300,600,99,1])
  assert.equal(recruit(()=>.99995).rarity,4)
  assert.equal(recruit(()=>.99995).rarity,4)
})
test('64 named options, five unique rolls and inclusive bounds for each tier',()=>{
  assert.equal(fields.length,8)
  assert.equal(new Set(options).size,64)
  for(const [index,roll] of [0,.7,.93,.99,.9999].entries()) for(const edge of [0,.999999]){
    let first=true
    const p=recruit(()=>{if(first){first=false;return roll}return edge})
    assert.equal(p.rarity,index)
    assert.equal(p.perks.length,5)
    assert.equal(new Set(p.perks.map(x=>x.id)).size,5)
    for(const perk of p.perks) assert.equal(perk.value,edge===0?rarities[index].min:rarities[index].max)
    assert.equal(p.traits.length,index===4?(edge===0?3:2):0)
  }
})
test('legendary and mythic guarantee a random shared field and can have all five in that field',()=>{
  for(const [roll,count] of [[.99,2],[.9999,3]]) for(let field=0;field<8;field++){
    let draw=0
    const p=recruit(()=>{draw++;return draw===1?roll:draw===2?(field+.5)/8:0})
    assert.ok(p.perks.slice(0,count).every(x=>Math.floor(x.id/8)===field))
  }
  for(const roll of [.99,.9999]){
    let first=true
    const p=recruit(()=>{if(first){first=false;return roll}return 0})
    assert.ok(p.perks.every(x=>x.id<8))
  }
})
test('training permanently locks one slot, charges for rejection and persists pending selection',()=>{
  let p=recruit(()=>.99995)
  const second=recruit(()=>0)
  const original=structuredClone(p)
  const inventory={stock:[0,0,0,0,10]}
  assert.equal(train(p,2,inventory,()=>0),true)
  assert.equal(inventory.stock[4],8)
  assert.equal(train(p,2,inventory,()=>0),false)
  p=JSON.parse(JSON.stringify(p))
  resolveTraining(p,false)
  assert.deepEqual(p.perks,original.perks)
  assert.equal(p.slot,2)
  assert.equal(trainingCost(p),3)
  assert.equal(trainingCost(second),2)
  assert.equal(train(p,1,inventory,()=>0),false)
  assert.equal(inventory.stock[4],8)
  assert.equal(train(p,2,inventory,()=>0),true)
  resolveTraining(p,true)
  assert.equal(inventory.stock[4],5)
  assert.equal(trainingCost(p),4)
  assert.deepEqual(p.traits,original.traits)
  assert.equal(new Set(p.perks.map(x=>x.id)).size,5)
  assert.deepEqual(p.perks.filter((_,i)=>i!==2),original.perks.filter((_,i)=>i!==2))
})
