import test from 'node:test'
import assert from 'node:assert/strict'
import {availableForgePlots} from '../src/facilities.ts'
import {buildHousing,canRemoveHousing,housingCapacity,housingFits,housingPlot,housingReady,housingSurfacePlots,housingTypes,removeHousing} from '../src/organization.ts'
import {readGame} from '../src/save.ts'
import {createCampaignWorld,idAt,soilResource,surface,tick} from '../src/world.ts'

const supply=(world:ReturnType<typeof createCampaignWorld>)=>{
  world.stock[soilResource]=100;world.stock[4]=24;world.ingots[1]=12
}
test('a completed rooftop supports another rendered lodging, not an overhang, and save data preserves it',()=>{
  const world=createCampaignWorld(()=>.35)
  supply(world)
  const ground=idAt(25,surface),roof=idAt(25,surface-1)
  assert.equal(housingFits(world,roof,0),false)
  assert.ok(buildHousing(world,ground,0))
  const base=world.housing[0]
  assert.equal(housingFits(world,roof,0),false)
  assert.ok(!housingSurfacePlots(world,0).includes(roof))
  base.progress=housingTypes[0].seconds
  assert.ok(housingSurfacePlots(world,0).includes(roof))
  assert.equal(housingFits(world,idAt(26,surface-1),0),false)
  assert.equal(housingFits(world,roof,1),false)
  assert.ok(buildHousing(world,roof,0))
  assert.equal(housingFits(world,roof,0),false)
  const upper=world.housing[1]
  assert.equal(upper.anchor,ground)
  assert.equal(housingPlot(upper),roof)
  assert.equal(housingCapacity(world),14)
  assert.equal(canRemoveHousing(world,base.id),false)
  assert.equal(removeHousing(world,base.id),false)
  assert.ok(!availableForgePlots(world).includes(ground))
  const saved=readGame({getItem:()=>JSON.stringify(world)}).world!
  for(let i=0;i<1500&&!housingReady(saved.housing[1]);i++)tick(saved,.05)
  assert.ok(housingReady(saved.housing[1]))
  assert.equal(housingCapacity(saved),18)
  assert.equal(housingPlot(saved.housing[1]),roof)
  assert.ok(housingFits(saved,idAt(25,surface-2),0))
  assert.ok(removeHousing(saved,upper.id))
  assert.ok(removeHousing(saved,base.id))
  assert.equal(housingCapacity(saved),10)
})

test('rooftops must cover the entire footprint at the same height',()=>{
  const world=createCampaignWorld(()=>.35)
  supply(world)
  const flat=(x:number)=>idAt(x,surface)
  const roof=idAt(25,surface-1)
  assert.ok(buildHousing(world,flat(25),0))
  assert.ok(buildHousing(world,flat(27),0))
  world.housing[0].progress=housingTypes[0].seconds
  assert.equal(housingFits(world,roof,2),false)
  world.housing[1].progress=housingTypes[0].seconds
  assert.ok(housingFits(world,roof,2))
  assert.ok(buildHousing(world,roof,2))
  assert.equal(housingFits(world,roof,0),false)
  assert.ok(world.housing.slice(0,2).every(h=>!canRemoveHousing(world,h.id)))
})
