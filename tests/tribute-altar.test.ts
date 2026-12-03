import assert from 'node:assert/strict'
import test from 'node:test'
import {altarItems,payTribute,spendable,stageTribute,tributeReport} from '../src/expedition.ts'
import {buildHousing,drawCards} from '../src/organization.ts'
import {queueSmelting,upgradeForge} from '../src/facilities.ts'
import {upgradeWarehouse} from '../src/warehouse.ts'
import {readGame} from '../src/save.ts'
import {carriedTribute,cellCenter,createCampaignWorld,depot,idAt,soilResource,surface,terrainFor,tick} from '../src/world.ts'
import {tributeFlight} from '../src/tribute-art.ts'

test('reserved soil and metals stay unavailable to construction, recruitment and smelting',()=>{
  const w=createCampaignWorld(()=>.35)
  w.stock[6]=30;w.stock[4]=18;w.ingots[1]=4
  assert.equal(spendable(w,6),0)
  assert.equal(buildHousing(w,idAt(23,surface),0),false)
  assert.equal(upgradeWarehouse(w),false)
  w.stock[6]=42
  assert.equal(buildHousing(w,idAt(23,surface),0),true)
  assert.equal(w.stock[6],30)
  w.tribute=1
  w.stock[1]=5
  w.forge={anchor:idAt(14,surface),progress:25,queue:[],work:0}
  assert.equal(queueSmelting(w,1,1),false)
  w.stock[1]++
  assert.equal(queueSmelting(w,1,1),true)
  w.tribute=2
  w.ingots=[2,10,5]
  assert.equal(drawCards(w,1),false)
  w.ingots=[2,11,6]
  assert.equal(drawCards(w,1),true)
  assert.deepEqual(w.ingots,[1,10,5])
})

test('haulers stage tribute ahead of a waiting pile and either ledger pays only once even after reload',()=>{
  const w=createCampaignWorld(()=>.35)
  w.officers=[]
  w.stock[6]=35
  const worker=w.workers.find(w=>w.team===7)!
  w.workers=[worker]
  worker.at=terrainFor(w).id(cellCenter(depot))
  w.cells[depot].site=worker.at;w.cells[depot].pile[4]=12
  tick(w,.05)
  assert.match(worker.status,/공물 운반/)
  assert.equal(carriedTribute(w,worker)?.index,soilResource)
  assert.equal(worker.load,null)
  assert.equal(w.stock[6],35)
  for(let i=0;i<100&&!altarItems(w).length;i++)tick(w,.05)
  const placed=altarItems(w)[0]?.count
  assert.ok(placed>0&&placed<30)
  assert.equal(w.stock[6],35-placed)
  assert.equal(tributeReport(w).resources[0].available,35)
  assert.equal(spendable(w,6),5)
  const saved=readGame({getItem:()=>JSON.stringify(w)}).world!
  assert.equal(altarItems(saved)[0]?.count,placed)
  assert.ok(payTribute(saved))
  assert.equal(saved.stock[6],5)
  assert.equal(saved.tribute,1)
  assert.equal(saved.tributeAltar,undefined)
  assert.deepEqual(saved.tributeCollected?.items,[{index:6,ingot:false,count:30}])
  assert.equal(payTribute(saved),false)
  assert.equal(tributeFlight(.9)?.picked,false)
  assert.equal(tributeFlight(2.5)?.picked,true)
  assert.equal(tributeFlight(3.6),undefined)
})

test('the deadline collects from both places and records exact missing amounts when short',()=>{
  for(const amount of [29,30,42,99]){
    const w=createCampaignWorld(()=>.35)
    w.workers=[]
    w.stock[6]=amount
    assert.ok(stageTribute(w,{index:soilResource,ingot:false,count:10}))
    tick(w,600)
    assert.equal(w.over,amount<30)
    if(amount<30){
      assert.equal(w.tributeFailure?.resources[0].available,29)
      assert.equal(w.tributeFailure?.resources[0].missing,1)
    }else assert.equal(w.stock[6],amount-30)
  }
})
