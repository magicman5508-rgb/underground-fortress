import test from 'node:test'
import assert from 'node:assert/strict'
import {cellCenter,createCampaignWorld,depot,soilResource,storageCaps,terrainFor,tick} from '../src/world.ts'
import {readBackup,readGame,saveKey,backupKey,writeRound} from '../src/save.ts'
import {stockLimit,stockPercent,upgradeWarehouse,warehouseCapacity,warehouseLevel,warehouseTarget,warehouseTotal,warehouseUpgradeCost} from '../src/warehouse.ts'

test('warehouse upgrades consume their cost only once, add usable floors, and stop at the fourth',()=>{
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
    assert.deepEqual(warehouseUpgradeCost(w),cost)
    w.stock[soilResource]=cost.soil
    w.stock[4]=cost.stone
    w.stock[1]=12
    assert.equal(upgradeWarehouse(w),true)
    assert.equal(warehouseLevel(w),i+2)
    assert.equal(w.stock[soilResource],0)
    assert.equal(w.stock[4],0)
    assert.equal(w.stock[1],12)
    assert.equal(warehouseCapacity(w)[soilResource],Math.floor(165*(1+.5*(i+1))))
  }
  assert.equal(warehouseUpgradeCost(w),undefined)
  w.stock[soilResource]=150
  w.stock[4]=40
  assert.equal(upgradeWarehouse(w),false)
  assert.equal(w.stock[soilResource],150)
  assert.equal(w.stock[4],40)
})

test('warehouse floors survive active and backup saves without rewrites to old stock',()=>{
  const w=createCampaignWorld(()=>.35)
  w.stock[soilResource]=30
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
  memory.set(saveKey,JSON.stringify({...w,warehouseLevel:1000}))
  assert.equal(warehouseLevel(readGame(storage).world!),1)
  assert.deepEqual(readGame(storage).world?.stock,w.stock)
})

test('haulers stop at the base resource cap, collect after expansion, and retain excess instead of losing it',()=>{
  const w=createCampaignWorld(()=>.35)
  const worker=w.workers.find(worker=>w.teams.find(team=>team.id===worker.team)?.job==='haul')!
  w.workers=[worker]
  worker.at=terrainFor(w).id(cellCenter(depot))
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
