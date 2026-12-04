import type {World} from './world.ts'

export type OfficerTutorialState=
  | {step:'draw';ticketEnsured?:true}
  | {step:'appoint';officer:number}
  | {step:'done'}

export type OfficerTutorialStep='officer-draw'|'officer-appoint'

export function officerTutorialStep(world:World):OfficerTutorialStep|undefined{
  if(world.over||world.tutorial==='skipped'||world.tribute<1)return
  const state=world.officerTutorial
  if(state?.step==='draw')return 'officer-draw'
  if(state?.step==='appoint'){
    return world.officers.some(o=>o.id===state.officer)?'officer-appoint':'officer-draw'
  }
}

// Only the first paid tribute in a compatible starting journey opens this
// track. Do not turn previously paid rounds into tutorial-reward sources.
export function startOfficerTutorial(world:World){
  if(world.tribute!==1||world.starterBeds!==10||!world.specializedRoles||world.officerTutorial)return false
  world.officerTutorial={step:'draw'}
  ensureOfficerTutorialTicket(world)
  return true
}

// Treat already earned tickets as sufficient. Remember that the track made
// this check once so opening the UI, restoring, or replaying cannot mint more.
export function ensureOfficerTutorialTicket(world:World){
  if(officerTutorialStep(world)!=='officer-draw')return false
  const state=world.officerTutorial
  if(state?.step!=='draw'||state.ticketEnsured)return false
  state.ticketEnsured=true
  if((world.recruitTickets??0)>0)return false
  world.recruitTickets=1
  return true
}

export function recordOfficerTutorialDraw(world:World,officer:number,count:number){
  if(count!==1||officerTutorialStep(world)!=='officer-draw'||!world.officers.some(o=>o.id===officer))return false
  world.officerTutorial={step:'appoint',officer}
  return true
}

export function tutorialOfficerId(world:World){
  return officerTutorialStep(world)==='officer-appoint'&&world.officerTutorial?.step==='appoint'?world.officerTutorial.officer:undefined
}

export function finishOfficerTutorial(world:World,officer:number){
  if(tutorialOfficerId(world)!==officer)return false
  world.officerTutorial={step:'done'}
  return true
}

export function readOfficerTutorial(value:unknown):OfficerTutorialState|undefined{
  if(!value||typeof value!=='object'||!('step' in value))return
  if(value.step==='draw')return {step:'draw',...('ticketEnsured' in value&&value.ticketEnsured===true?{ticketEnsured:true as const}:{})}
  if(value.step==='done')return {step:'done'}
  if(value.step==='appoint'&&'officer' in value&&typeof value.officer==='number'&&Number.isSafeInteger(value.officer)&&value.officer>=0)
    return {step:'appoint',officer:value.officer}
}
