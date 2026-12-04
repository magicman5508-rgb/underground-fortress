import {miningAccess,teamsForOrder,type World} from './world.ts'
import {oreJobs,teamCanMine,teamJob} from './organization.ts'

export type MiningTutorialProgress=number|'done'
type TutorialWorld=Pick<World,'miningTutorial'|'tutorial'|'veins'|'orders'|'over'|'rulesVersion'>

function usableVein(world:TutorialWorld,id:number){
  const vein=world.veins[id]
  return vein?.id===id&&vein.discovered&&vein.remaining>0
}

// Record the first real discovery, even while guidance is disabled. The player
// can opt back in from the same save without manufacturing another discovery.
export function recordTutorialDiscovery(world:TutorialWorld,id:number){
  if(world.rulesVersion===2&&world.miningTutorial===undefined&&usableVein(world,id)){
    world.miningTutorial=world.orders.some(order=>order.kind==='mine')?'done':id
  }
}

export function miningTutorialVein(world:TutorialWorld){
  const recorded=world.miningTutorial
  if(world.over||world.tutorial==='skipped'||typeof recorded!=='number')return undefined
  if(usableVein(world,recorded))return recorded
  // A vein that was exhausted by a bore cannot take a sustained order.
  return world.veins.find(vein=>vein.discovered&&vein.remaining>0)?.id
}

// A guided tap can pick a safe team, but never interrupts existing mining
// assignments. If no such team exists the normal manual panel still works.
export function tutorialMineTeam(world:World,id:number){
  if(miningTutorialVein(world)!==id||world.orders.some(order=>order.kind==='mine'&&order.vein===id))return
  const vein=world.veins[id]
  const active=world.orders.filter(order=>order.kind==='mine')
  return teamsForOrder(world,'mine',vein.ore).flatMap(team=>{
    const workers=world.workers.filter(worker=>worker.team===team.id)
    if(!workers.length||active.some(order=>order.target==='t'+team.id||workers.some(worker=>order.target==='w'+worker.id)||
      order.target==='all'&&!order.excludedTeams?.includes(team.id)&&teamCanMine(world,team,world.veins[order.vein]?.ore)))return []
    const access=miningAccess(world,id,'t'+team.id)
    return access==='ready'||access==='full'?[{
      team,ready:access==='ready',exact:oreJobs[teamJob(world,team)??'mixed']===vein.ore
    }]:[]
  }).sort((a,b)=>Number(b.ready)-Number(a.ready)||Number(b.exact)-Number(a.exact))[0]?.team
}

export function completeMiningTutorial(world:TutorialWorld){
  if(world.rulesVersion===2)world.miningTutorial='done'
}

export function reenableTutorial(world:TutorialWorld){
  if(world.over)return false
  if(world.tutorial==='skipped')delete world.tutorial
  // Earlier saves did not record a first discovery. A deliberate opt-in can
  // resume from a known vein, but must not reset an already earned objective.
  if(world.rulesVersion===2&&world.miningTutorial===undefined){
    if(world.orders.some(order=>order.kind==='mine'))world.miningTutorial='done'
    else{
      const vein=world.veins.find(vein=>vein.discovered&&vein.remaining>0)
      if(vein)world.miningTutorial=vein.id
    }
  }
  return true
}

export const obstructedTutorialOrder=(world:TutorialWorld,id:number)=>world.orders.find(order=>
  (order.kind==='tunnel'||order.kind==='room')&&order.waiting&&order.blockedBy?.includes(id))

export function miningTutorialCopy(state:{
  access:'ready'|'full'|'no-worker'|'no-face'|'no-route';chosen:boolean;tunnelBlocked:boolean
}){
  if(state.access==='no-face'||state.access==='no-route'){
    return state.tunnelBlocked?'채굴터까지 길을 더 파거나, 작업 현황에서 ‘관통 채굴’으로 막힌 굴착을 이어가요.':
      '광맥 옆까지 열린 터널을 더 파야 채굴할 수 있어요.'
  }
  if(state.access==='no-worker')return '조직에서 이 광석을 맡을 채굴팀에 인부를 배치하세요.'
  if(!state.chosen)return '담당 채굴팀을 고른 뒤 ‘채굴 시작’을 누르세요.'
  return state.tunnelBlocked?'‘채굴 시작’은 광맥을 계속 캐는 명령이에요. 터널을 뚫는 ‘관통 채굴’과는 달라요.':
    '이 광석을 맡을 팀을 확인한 뒤 ‘채굴 시작’을 누르세요.'
}
