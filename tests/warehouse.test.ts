import test from 'node:test'
import assert from 'node:assert/strict'
import {cellCenter,createCampaignWorld,depot,idAt,origin,soilResource,storageCaps,terrainFor,tick} from '../src/world.ts'
import {trace} from '../src/tunnel.ts'
import {readBackup,readGame,saveKey,backupKey,writeRound} from '../src/save.ts'
import {buildUndergroundWarehouse,undergroundWarehouseCost,undergroundWarehousePlots,undergroundWarehouseReady,warehouseIngotCapacity,stockLimit,stockPercent,upgradeWarehouse,warehouseCapacity,warehouseLevel,warehouseTarget,warehouseTotal,warehouseUpgradeCost} from '../src/warehouse.ts'

test('warehouse upgrades consume their cost only once, add usable floors, and continue past the fourth',()=>{
  const w=createCampaignWorld(()=>.35)
  assert.equal(warehouseLevel(w),1)
  assert.deepEqual(warehouseCapacity(w),storageCaps)
  assert.equal(warehouseTotal(w),stockLimit)
  assert.deepEqual(storageCaps,[24,53,45,48,15,11,165])
  assert.equal(stockLimit,361)
  assert.equal(warehouseTarget(165),124)
  assert.equal(stockPercent(0,165),0)
  assert.equal(stockPercent(124,165),75)
  assert.equal(stockPercent(165,165),100)
  assert.equal(upgradeWarehouse(w),false)
  assert.equal(w.warehouseLevel,undefined)
  for(const [i,cost] of [{soil:18,stone:4},{soil:28,stone:7},{soil:40,stone:10}].entries()){
    assert.deepEqual(warehouseUpgradeCost(w),{...cost,iron:0})
    w.stock[soilResource]=cost.soil+30
    w.stock[4]=cost.stone
    w.stock[1]=12
    assert.equal(upgradeWarehouse(w),true)
    assert.equal(warehouseLevel(w),i+2)
    assert.equal(w.stock[soilResource],30)
    assert.equal(w.stock[4],0)
    assert.equal(w.stock[1],12)
    assert.equal(warehouseCapacity(w)[soilResource],Math.floor(165*(1+.5*(i+1))))
  }
  for(let next=5;next<=20;next++){
    const cost=warehouseUpgradeCost(w)!
    assert.ok(cost.stone<=warehouseCapacity(w)[4])
    assert.equal(cost.soil,0)
    w.ingots[1]=cost.iron

    w.stock[soilResource]=cost.soil+30
    w.stock[4]=cost.stone
    assert.equal(upgradeWarehouse(w),true)
    assert.equal(warehouseLevel(w),next)
    assert.equal(w.stock[4],0)
    assert.equal(warehouseCapacity(w)[soilResource],Math.floor(165*(1+.5*(next-1))))
  }
})

test('warehouse floors survive active and backup saves without rewrites to old stock',()=>{
  const w=createCampaignWorld(()=>.35)
  w.stock[soilResource]=60
  w.stock[4]=5
  upgradeWarehouse(w)
  const memory=new Map<string,string>()
  const storage={setItem:(k:string,v:string)=>void memory.set(k,v),getItem:(k:string)=>memory.get(k)??null}
  writeRound(storage,w)
  writeRound(storage,w,backupKey)
  assert.equal(warehouseLevel(readGame(storage).world!),2)
  assert.deepEqual(readBackup(storage)?.stock,w.stock)
  delete w.warehouseLevel
  memory.set(saveKey,JSON.stringify(w))
  assert.equal(warehouseLevel(readGame(storage).world!),1)
  assert.deepEqual(readGame(storage).world?.stock,w.stock)
  memory.set(saveKey,JSON.stringify({...w,warehouseLevel:-1000}))
  assert.equal(warehouseLevel(readGame(storage).world!),1)
  assert.deepEqual(readGame(storage).world?.stock,w.stock)
})

test('haulers stop at the base resource cap, collect after expansion, and retain excess instead of losing it',()=>{
  const w=createCampaignWorld(()=>.35)
  const worker=w.workers.find(worker=>w.teams.find(team=>team.id===worker.team)?.job==='haul')!
  w.workers=[worker]
  worker.at=terrainFor(w).id(cellCenter(depot))
  w.tributeAltar={stage:0,items:[{index:soilResource,ingot:false,count:30}]}
  const cell=w.cells[depot]
  cell.site=worker.at
  cell.pile[soilResource]=9
  w.stock[soilResource]=storageCaps[soilResource]
  tick(w,.05)
  assert.equal(worker.load,null)
  assert.equal(cell.pile[soilResource],9)
  w.stock[4]=4
  assert.equal(upgradeWarehouse(w),true)
  w.stock[soilResource]=warehouseCapacity(w)[soilResource]-1
  tick(w,.05)
  assert.deepEqual(worker.load,{type:soilResource,count:1})
  tick(w,.05)
  assert.equal(w.stock[soilResource],warehouseCapacity(w)[soilResource])
  assert.equal(cell.pile[soilResource],8)
  worker.load={type:soilResource,count:3}
  tick(w,.05)
  assert.equal(w.stock[soilResource],warehouseCapacity(w)[soilResource])
  assert.equal(cell.pile[soilResource],11)
})

test('a saved warehouse filled to the former limits gains space while retaining its inventory and floor',()=>{
  const formerCaps=[16,35,30,32,10,7,110]
  for(const level of [1,2,3,4]){
    const old=createCampaignWorld(()=>.35)
    old.warehouseLevel=level
    old.stock=formerCaps.map(cap=>Math.floor(cap*(1+.5*(level-1))))
    const w=readGame({getItem:()=>JSON.stringify(old)}).world!
    assert.equal(warehouseLevel(w),level)
    assert.deepEqual(w.stock,old.stock)
    assert.ok(warehouseCapacity(w).every((cap,i)=>cap>w.stock[i]))
  }
})

test('only connected excavated space supports an expensive underground depot; it works after completion and reload',()=>{
  let w=createCampaignWorld(()=>.35)
  w.veins=[]
  w.cells.forEach(cell=>cell.vein=null)
  const lot=idAt(20,8),isolated=idAt(29,9)
  const path=trace([cellCenter(origin),cellCenter(idAt(19,8)),cellCenter(idAt(22,8))])
  w.tunnels.push({id:w.serial++,path,opened:path.at(-1)!.distance})
  w.cells[isolated].room=true
  w=structuredClone(w)
  assert.ok(undergroundWarehousePlots(w).includes(lot))
  assert.ok(!undergroundWarehousePlots(w).includes(isolated))
  assert.ok(!undergroundWarehousePlots(w).includes(origin))
  const {soil,stone,iron}=undergroundWarehouseCost
  w.warehouseLevel=4
  w.stock[soilResource]=soil+30
  w.stock[4]=stone
  w.ingots[1]=iron-1
  const oldCap=warehouseCapacity(w)[1],oldIron=warehouseIngotCapacity(w)[1]
  assert.equal(buildUndergroundWarehouse(w,lot),false)
  w.ingots[1]=iron
  assert.equal(buildUndergroundWarehouse(w,lot),true)
  assert.deepEqual([w.stock[soilResource],w.stock[4],w.ingots[1]],[30,0,0])
  assert.ok(!undergroundWarehousePlots(w).includes(lot))
  assert.equal(warehouseCapacity(w)[1],oldCap)
  const loaded=readGame({getItem:()=>JSON.stringify(w)}).world!
  const underground=loaded.undergroundWarehouses![0]
  assert.deepEqual(underground,{anchor:lot,progress:0})
  for(let i=0;i<1500&&!undergroundWarehouseReady(underground);i++)tick(loaded,.05)
  assert.ok(undergroundWarehouseReady(underground))
  assert.equal(warehouseCapacity(loaded)[1],oldCap+storageCaps[1])
  assert.equal(warehouseIngotCapacity(loaded)[1],oldIron+100)
  const carrier=loaded.workers.find(worker=>worker.team===7)!
  carrier.at=terrainFor(loaded).id(cellCenter(lot));carrier.next=null
  carrier.load={type:1,count:2}
  tick(loaded,.05)
  assert.equal(carrier.load,null)
  assert.equal(loaded.stock[1],2)
  assert.deepEqual(readGame({getItem:()=>JSON.stringify(loaded)}).world?.undergroundWarehouses,[underground])
})
