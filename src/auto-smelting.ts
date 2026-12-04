import {forgeAt,forgeLoad,forgeOutputFull,forgeReady,queueSmelting,queueStone,smeltingCoalCost,smeltingWorkers,teamFoundry} from './facilities.ts'
import {spendable} from './expedition.ts'
import type {World} from './world.ts'

// Keep a small buffer, including any manual orders, rather than hoarding coal
// and ore that may be needed by the other foundries or future tribute stages.
const autoQueueLimit=2
const schedule=[1,2,0] as const
export const validAutoSmeltCursor=(value:unknown):value is typeof schedule[number]=>schedule.some(key=>key===value)

export function reserveAutoSmelting(world:World){
  if(world.rulesVersion!==2||world.over||(!world.autoSmelt&&!world.autoStone))return 0
  const available=new Set(smeltingWorkers(world).map(worker=>teamFoundry(world.teams.find(team=>team.id===worker.team))))
  if(!available.size)return 0
  let reserved=0
  const stone=world.stoneForge
  if(world.autoStone&&stone&&forgeReady(stone)&&forgeLoad(stone)<autoQueueLimit&&(available.has(undefined)||available.has('stone'))){
    if(queueStone(world,1,'stone'))reserved++
  }
  if(!world.autoSmelt||!world.oreForges||spendable(world,3)<smeltingCoalCost(1))return reserved
  const start=Math.max(0,world.autoSmeltNext===undefined?0:schedule.indexOf(world.autoSmeltNext))
  for(let i=0;i<schedule.length;i++){
    const index=(start+i)%schedule.length,key=schedule[index]
    const forge=forgeAt(world,key)
    if(!forge||!forgeReady(forge)||(!available.has(undefined)&&!available.has(key))
      ||forgeLoad(forge)>=autoQueueLimit||forgeOutputFull(world,{type:key,count:1},forge))continue
    // The manual reservation path checks spendable stock and uses the normal
    // transport and production queue, so activation cannot spend tribute twice.
    if(!queueSmelting(world,key,1,key))continue
    reserved++
    world.autoSmeltNext=schedule[(index+1)%schedule.length]
  }
  return reserved
}
