import test from 'node:test'
import assert from 'node:assert/strict'
import {forgeLot,forgeSizes} from '../src/facilities.ts'
import {upgradeQuote,applyConfirmedUpgrade} from '../src/upgrade-confirm.ts'
import {createCampaignWorld,soilResource} from '../src/world.ts'
import {warehouseLevel,warehouseCombinedCapacity} from '../src/warehouse.ts'

test('warehouse preview is read-only, counts only spendable materials and rejects a repeated confirmation',()=>{
  const world=createCampaignWorld(()=>.2)
  world.stock[soilResource]=100
  world.stock[4]=12
  const before=warehouseCombinedCapacity(world)
  const quote=upgradeQuote(world,'warehouse')!
  assert.equal(warehouseLevel(world),1)
  assert.equal(world.stock[soilResource],100)
  assert.match(quote.effect,new RegExp('총 저장 한도 '+before+'개 → '))
  world.stock[soilResource]=quote.soil+29 // One short after reserving first tribute.
  assert.equal(upgradeQuote(world,'warehouse')?.soilShort,1)
  assert.equal(applyConfirmedUpgrade(world,quote),false)
  assert.equal(warehouseLevel(world),1)
  assert.equal(world.stock[4],12)
  world.stock[soilResource]=100
  assert.equal(applyConfirmedUpgrade(world,quote),true)
  assert.equal(warehouseLevel(world),2)
  assert.equal(world.stock[soilResource],100-quote.soil)
  assert.equal(world.stock[4],12-quote.stone)
  assert.equal(applyConfirmedUpgrade(world,quote),false)
})

test('forge confirmation refuses a changed site or ongoing construction and preserves the queue',()=>{
  const world=createCampaignWorld(()=>.2)
  world.stock[soilResource]=120
  world.stock[4]=12
  const queue=[{type:1,count:2,pending:1}]
  const anchor=forgeLot(world)!
  world.forge={anchor,progress:forgeSizes[0].seconds,queue,work:4}
  const quote=upgradeQuote(world,'forge')!
  assert.match(quote.effect,/1명 → 2명/)
  assert.equal(world.stock[4],12)
  world.forge.anchor+=1
  assert.equal(applyConfirmedUpgrade(world,quote),false)
  world.forge.anchor=anchor
  assert.equal(applyConfirmedUpgrade(world,quote),true)
  assert.equal(world.forge.upgrading,true)
  assert.equal(world.forge.queue,queue)
  assert.equal(world.forge.work,4)
  assert.equal(world.stock[4],12-quote.stone)
  assert.equal(applyConfirmedUpgrade(world,quote),false)
})

test('later warehouse quotes charge only stone and spendable iron, without spending tribute iron',()=>{
  const w=createCampaignWorld(()=>.35)
  w.warehouseLevel=5
  w.tribute=3
  w.stock[soilResource]=0
  w.stock[4]=24
  w.ingots[1]=0
  const quote=upgradeQuote(w,'warehouse')!
  assert.equal(quote.soil,0)
  assert.equal(quote.stone,24)
  assert.equal(quote.iron,5)
  assert.equal(quote.ironShort,5)
  assert.equal(applyConfirmedUpgrade(w,quote),false)
  w.ingots[1]=100
  assert.equal(applyConfirmedUpgrade(w,quote),true)
  assert.equal(w.ingots[1],95)
  assert.equal(w.stock[soilResource],0)
  assert.equal(w.stock[4],0)
  assert.equal(applyConfirmedUpgrade(w,quote),false)
})
