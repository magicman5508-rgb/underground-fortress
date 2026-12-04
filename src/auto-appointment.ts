import {
  coversTeam,efficiency,haulCapacity,matchDuty,officerWorkEffect,organizationCap,
  positionWeight,positions,samples,teamJob,type Officer,type Position,type WorkContext,
} from './organization.ts'
import type {Team,World} from './world.ts'

export type AutoSeat={position:Position;officerId:number}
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

/** Choose positive marginal gains, rather than ranking officers by rarity. */
export function planAutoAppointment(world:World):AutoSeat[]{
  if(world.over)return []
  const occupied=new Set(world.officers.flatMap(o=>o.position?[o.position]:[]))
  const slots=positions(world).filter(slot=>!occupied.has(slot.id))
  const candidates=world.officers.filter(o=>o.position===null&&!o.locked).sort((a,b)=>a.id-b.id)
  if(!slots.length||!candidates.length)return []
  const sampleEfforts=candidates.map(officer=>samples.map(({context})=>officerWorkEffect(world,officer,context)))
  const measures=contextMeasures(world)
  const teamSizes=new Map<number,number>()
  for(const worker of world.workers)if(worker.team!==null)teamSizes.set(worker.team,(teamSizes.get(worker.team)??0)+1)
  const edges=slots.map(slot=>({
    position:slot.id,weight:positionWeight(slot.id),
    groups:measures.filter(({team})=>coversTeam(slot.id,team)).map(({team,measures:group})=>({
      group,crew:Math.sqrt(Math.max(1,teamSizes.get(team.id)??0)),
    })),
  }))
  const picked=new Set<number>(),used=new Set<Position>()
  const plan:AutoSeat[]=[]
  while(plan.length<Math.min(slots.length,candidates.length)){
    let bestScore=visibleDelta,bestEdge:typeof edges[number]|undefined,bestIndex=-1
    for(const edge of edges){
      if(used.has(edge.position))continue
      for(let i=0;i<candidates.length;i++){
        if(picked.has(i))continue
        let score=0
        for(const {group,crew} of edge.groups){
          let primary=0,walking=0
          for(const m of group){
            const after=Math.min(maxEfficiency,m.multiplier+edge.weight*sampleEfforts[i][m.sample])
            const before=m.multiplier
            const delta=m.context.kind==='haul'?haulCapacity(world,after)/haulCapacity(world,before)-1:after/before-1
            if(m.context.kind==='move')walking=Math.max(walking,delta)
            else primary=Math.max(primary,delta)
          }
          // Several variations of a job describe conditions, not extra workers.
          score+=(primary+.24*walking)*crew
        }
        if(score>bestScore+1e-10){bestScore=score;bestEdge=edge;bestIndex=i}
      }
    }
    if(!bestEdge)break
    const {position,weight,groups}=bestEdge
    used.add(position);picked.add(bestIndex)
    plan.push({position,officerId:candidates[bestIndex].id})
    for(const {group} of groups)for(const m of group)
      m.multiplier=Math.min(maxEfficiency,m.multiplier+weight*sampleEfforts[bestIndex][m.sample])
  }
  return plan
}

function validated(world:World,plan:readonly AutoSeat[]){
  if(world.over||!plan.length)return
  const valid=new Set(positions(world).map(slot=>slot.id))
  const people=new Map(world.officers.map(o=>[o.id,o]))
  const usedPeople=new Set<Officer>(),usedPositions=new Set(world.officers.flatMap(o=>o.position?[o.position]:[]))
  const moves:{officer:Officer;position:Position}[]=[]
  for(const {officerId,position} of plan){
    const officer=people.get(officerId)
    if(!officer||officer.locked||officer.position!==null||usedPeople.has(officer)||usedPositions.has(position)||!valid.has(position))return
    usedPeople.add(officer);usedPositions.add(position);moves.push({officer,position})
  }
  return moves
}

export function previewAutoAppointment(world:World,plan:readonly AutoSeat[]){
  const moves=validated(world,plan)
  if(!moves)return
  const changes=new Map(moves.map(({officer,position})=>[officer.id,position]))
  return {...world,officers:world.officers.map(officer=>changes.has(officer.id)?{...officer,position:changes.get(officer.id)!}:officer)}
}

export function applyAutoAppointment(world:World,plan:readonly AutoSeat[]){
  const moves=validated(world,plan)
  if(!moves)return false
  for(const {officer,position} of moves)officer.position=position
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
