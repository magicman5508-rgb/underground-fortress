import assert from 'node:assert/strict'
import test from 'node:test'
import {altarItems,payTribute,spendable,stageTribute,tributeReport} from '../src/expedition.ts'
import {buildHousing,drawCards,housingSurfacePlots} from '../src/organization.ts'
import {altarSite,queueSmelting,upgradeForge} from '../src/facilities.ts'
import {upgradeWarehouse,warehouseStored} from '../src/warehouse.ts'
import {readGame} from '../src/save.ts'
import {carriedTribute,cellCenter,createCampaignWorld,depot,idAt,soilResource,surface,terrainFor,tick} from '../src/world.ts'
import {altarBadge} from '../src/tribute-art.ts'
import {DragonVisit,dragonArrival,dragonCollects,dragonDeparture,dragonVisitDuration,tributeFlight} from '../src/dragon-visit.ts'

test('reserved soil and metals stay unavailable to construction, recruitment and smelting',()=>{
  const w=createCampaignWorld(()=>.35)
  w.stock[6]=30;w.stock[4]=18;w.ingots[1]=4
  assert.equal(spendable(w,6),0)
  assert.equal(buildHousing(w,idAt(25,surface),0),false)
  assert.equal(upgradeWarehouse(w),false)
  w.stock[6]=42
  assert.equal(buildHousing(w,idAt(25,surface),0),true)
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
  assert.equal(tributeFlight(.9)?.phase,'arrival')
  assert.equal(tributeFlight(dragonArrival)?.phase,'perched')
  assert.deepEqual(tributeFlight(2.6),{phase:'perched',x:0,y:0,angle:0,fold:1,picked:false})
  assert.equal(tributeFlight(dragonCollects)?.picked,true)
  assert.equal(tributeFlight(4.3)?.phase,'perched')
  assert.equal(tributeFlight(dragonDeparture)?.phase,'departure')
  assert.ok(tributeFlight(5.6)!.y<0)
  assert.equal(tributeFlight(dragonVisitDuration),undefined)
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

test('a larger altar has a dedicated four-tile plot and keeps older neighboring buildings intact',()=>{
  const w=createCampaignWorld(()=>.35)
  assert.deepEqual(altarSite(w),{anchor:idAt(21,surface),width:4})
  assert.ok(!housingSurfacePlots(w,0).includes(idAt(24,surface)))
  w.housing.push({id:100,anchor:idAt(22,surface),kind:0,progress:25,surface:true})
  const before=structuredClone(w.housing)
  assert.notEqual(altarSite(w).anchor,idAt(21,surface))
  assert.equal(altarSite(w).width,4)
  assert.deepEqual(w.housing,before)
})

test('the altar badge distinguishes actual shortage, available delivery and staged goods; warehouse counts omit placed tribute',()=>{
  const w=createCampaignWorld(()=>.35)
  w.tribute=2;w.stock.fill(0);w.ingots=[0,7,3]
  assert.deepEqual(altarBadge(w).items.map(i=>[i.name,i.amount]),[['철괴',3],['구리괴',2]])
  assert.equal(altarBadge(w).kind,'short')
  assert.ok(stageTribute(w,{index:1,ingot:true,count:5}))
  assert.equal(warehouseStored(w),5)
  assert.equal(altarItems(w)[0].count,5)
  assert.equal(tributeReport(w).resources[0].missing,3)
  w.ingots[1]+=3;w.ingots[2]+=2
  assert.equal(altarBadge(w).kind,'waiting')
  assert.deepEqual(altarBadge(w).items.map(i=>[i.name,i.amount]),[['철괴',5],['구리괴',5]])
  assert.ok(stageTribute(w,{index:1,ingot:true,count:5}))
  assert.ok(stageTribute(w,{index:2,ingot:true,count:5}))
  assert.equal(warehouseStored(w),0)
  assert.equal(altarBadge(w).kind,'ready')
})


test('dragon visit is triggered only for new payments and uses elapsed real time',()=>{
  const timer=new DragonVisit(),firstRound={},nextRound={}
  const saved={at:340},payment={at:780}
  assert.equal(timer.sample(firstRound,saved,1),Infinity)
  assert.equal(timer.sample(firstRound,payment,2),0)
  payment.at+=40 // Changing the simulation clock has no bearing on the pose.
  assert.equal(tributeFlight(timer.sample(firstRound,payment,4.5))?.phase,'perched')
  assert.equal(tributeFlight(timer.sample(firstRound,payment,6.5))?.phase,'departure')
  assert.equal(timer.sample(nextRound,{at:423},9),Infinity)
})

test('reduced motion keeps the grounded pose without changing collection timing',()=>{
  assert.deepEqual(tributeFlight(.2,true),{phase:'perched',x:0,y:0,angle:0,fold:1,picked:false})
  assert.equal(tributeFlight(dragonCollects,true)?.picked,true)
  assert.equal(tributeFlight(dragonVisitDuration,true),undefined)
})
