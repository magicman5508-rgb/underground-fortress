import {finishOfficerTutorial,tutorialOfficerId} from './tutorial-officer.ts'
import {
  coversTeam,efficiency,haulCapacity,matchDuty,officerWorkEffect,organizationCap,
  positionWeight,positions,samples,teamJob,type Officer,type Position,type WorkContext,
} from './organization.ts'
import type {Team,World} from './world.ts'

export type AutoSeat={position:Position|null;officerId:number;from:Position|null}
type Measure={team:Team;label:string;context:WorkContext;sample:number;multiplier:number}
const visibleDelta=.0005
const maxEfficiency=1+organizationCap

function contextMeasures(world:World){
  return world.teams.map(team=>({
    team,
    measures:samples.flatMap<Measure>(({label,context},sample)=>matchDuty(teamJob(world,team),context)
      ?[{team,label,context,sample,multiplier:efficiency(world,team.id,context)}]:[]),
  }))
}

/** Improve the current lineup using replacements, moves and two-way swaps.
 * Score the entire affected crew, including effects lost in the old seat. */
export function planAutoAppointment(world:World,fillForOfficer?:number):AutoSeat[]{
  if(world.over)return []
  const people=world.officers.filter(o=>!o.locked).sort((a,b)=>a.id-b.id)
  const locked=world.officers.filter(o=>o.locked&&o.position!==null)
  const lockedSeats=new Set(locked.map(o=>o.position))
  const slots=positions(world).map(slot=>slot.id).filter(id=>!lockedSeats.has(id))
  if(!slots.length||!people.length)return []
  const perks=(o:Officer)=>samples.map(({context})=>officerWorkEffect(world,o,context))
  const bonuses=people.map(perks),fixed=locked.map(perks)
  const sizes=new Map<number,number>()
  for(const w of world.workers)if(w.team!==null)sizes.set(w.team,(sizes.get(w.team)??0)+1)
  const groups=contextMeasures(world).map(({team,measures})=>({
    measures,
    crew:Math.sqrt(Math.max(1,sizes.get(team.id)??0)),
    base:measures.map(m=>1+locked.reduce((sum,o,i)=>coversTeam(o.position,team)
      ?sum+positionWeight(o.position)*fixed[i][m.sample]:sum,0)),
    seats:slots.flatMap((p,i)=>coversTeam(p,team)?[i]:[]),
  }))
  const weights=slots.map(positionWeight)
  const affected=slots.map((_,i)=>groups.flatMap((g,k)=>g.seats.includes(i)?[k]:[]))
  const assignments=slots.map(p=>people.findIndex(o=>o.position===p))
  const calculate=(k:number,a=-1,nextA=-1,b=-1,nextB=-1)=>{
    const {measures,crew,base,seats}=groups[k]
    let primary=0,walking=0,n=0,moves=0
    for(let j=0;j<measures.length;j++){
      const {sample,context}=measures[j]
      let value=base[j]
      for(const seat of seats){
        const person=seat===a?nextA:seat===b?nextB:assignments[seat]
        if(person>=0)value+=weights[seat]*bonuses[person][sample]
      }
      value=Math.min(maxEfficiency,value)
      if(context.kind==='move'){walking+=value-1;moves++}
      else{
        primary+=context.kind==='haul'?haulCapacity(world,value)/haulCapacity(world)-1:value-1
        n++
      }
    }
    return crew*(primary/Math.max(1,n)+.24*walking/Math.max(1,moves))
  }
  const current=groups.map((_,i)=>calculate(i))
  const shared=affected.map((list,a)=>affected.map((other,b)=>b>a?[...new Set([...list,...other])]:[]))
  for(let pass=0;pass<slots.length*2;pass++){
    const used=new Set(assignments)
    const reserves=people.flatMap((_,i)=>used.has(i)?[]:[i])
    let best=visibleDelta,a=-1,b=-1,next=-1
    const consider=(i:number,person:number,j=-1)=>{
      const indexes=j<0?affected[i]:shared[i][j]
      let gain=0
      for(const k of indexes)gain+=calculate(k,i,person,j,assignments[i])-current[k]
      if(gain>best+1e-10){best=gain;a=i;b=j;next=person}
    }
    for(let i=0;i<slots.length;i++){
      for(const person of reserves)consider(i,person)
      for(let j=i+1;j<slots.length;j++)if(assignments[i]>=0||assignments[j]>=0)
        consider(i,assignments[j],j)
    }
    if(a<0)break
    if(b>=0)assignments[b]=assignments[a]
    assignments[a]=next
    for(const k of b<0?affected[a]:shared[a][b])current[k]=calculate(k)
  }
  // A fair one-card roll can legitimately have no measurable bonus. In
  // that case the lesson can still show a real appointment, but only into
  // a seat the optimizer leaves empty, and never by evicting anyone.
  if(fillForOfficer!==undefined&&tutorialOfficerId(world)===fillForOfficer){
    const person=people.findIndex(o=>o.id===fillForOfficer&&o.position===null)
    if(person>=0&&!assignments.includes(person)){
      const seat=assignments.findIndex((occupant,i)=>occupant<0&&!world.officers.some(o=>o.position===slots[i]))
      if(seat>=0)assignments[seat]=person
    }
  }
  const destinations=new Map(assignments.flatMap((i,seat)=>i<0?[]:[[i,slots[seat]] as const]))
  return people.flatMap((officer,i)=>{
    const position=destinations.get(i)??null
    return position===officer.position?[]:[{officerId:officer.id,from:officer.position,position}]
  })
}

function validated(world:World,plan:readonly AutoSeat[]){
  if(world.over||!plan.length)return
  const valid=new Set(positions(world).map(slot=>slot.id))
  const people=new Map(world.officers.map(o=>[o.id,o]))
  const ids=new Set(plan.map(row=>row.officerId))
  if(ids.size!==plan.length)return
  const occupied=new Set(world.officers.flatMap(o=>!ids.has(o.id)&&o.position?[o.position]:[]))
  const changes=new Map<number,Position|null>()
  for(const {officerId,position,from} of plan){
    const officer=people.get(officerId)
    if(!officer||officer.locked||officer.position!==from||position===from)return
    if(position){
      if(!valid.has(position)||occupied.has(position))return
      occupied.add(position)
    }
    changes.set(officerId,position)
  }
  return changes
}

export function previewAutoAppointment(world:World,plan:readonly AutoSeat[]){
  const changes=validated(world,plan)
  if(!changes)return
  return {...world,officers:world.officers.map(officer=>{
    if(!changes.has(officer.id))return officer
    const position=changes.get(officer.id)!
    return {...officer,position,pickaxe:position===null?null:officer.pickaxe}
  })}
}

export function applyAutoAppointment(world:World,plan:readonly AutoSeat[],fillForOfficer?:number){
  const fresh=planAutoAppointment(world,fillForOfficer)
  if(JSON.stringify(fresh)!==JSON.stringify(plan))return false
  const preview=previewAutoAppointment(world,plan)
  if(!preview)return false
  for(const [i,officer] of preview.officers.entries()){
    world.officers[i].position=officer.position
    world.officers[i].pickaxe=officer.pickaxe
  }
  const recruit=tutorialOfficerId(world)
  if(recruit!==undefined&&world.officers.some(o=>o.id===recruit&&o.position!==null))finishOfficerTutorial(world,recruit)
  return true
}

export function autoAppointmentEffects(world:World,preview:World){
  const best=new Map<string,{team:Team;label:string;context:WorkContext;before:number;after:number;delta:number;load:boolean}>()
  for(const {measures} of contextMeasures(world))for(const {team,label,context,multiplier} of measures){
    const next=efficiency(preview,team.id,context)
    const load=context.kind==='haul'
    const before=load?haulCapacity(world,multiplier):multiplier
    const after=load?haulCapacity(preview,next):next
    const delta=after/before-1
    if(Math.abs(delta)<visibleDelta)continue
    const key=team.id+'/'+context.kind
    if(Math.abs(delta)>Math.abs(best.get(key)?.delta??0))
      best.set(key,{team,label,context,before,after,delta,load})
  }
  return [...best.values()].sort((a,b)=>(a.context.kind==='move'?1:0)-(b.context.kind==='move'?1:0)||Math.abs(b.delta)-Math.abs(a.delta))
}
