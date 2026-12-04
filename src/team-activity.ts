import type {World,Worker} from './world.ts'

function fieldStatus(worker:Pick<Worker,'status'|'load'|'forgeCargo'|'forgeProduct'>){
  const {status,load}=worker
  if(status.includes('굴착 중단'))return '광맥 앞 대기'
  if(status.includes('적치 공간 가득'))return '적치 공간 부족'
  if(status.includes('창고 부족')||status.includes('창고 가득 참'))return '창고 부족'
  if(status.includes('주괴 보관 칸 가득 참'))return '주괴 보관 칸 가득 참'
  if(status.includes('완제품 칸 가득 참'))return '완제품 수거 대기'
  if(status.includes('경로 없음')||status.includes('경로 대기'))return '경로 대기'
  if(status.includes('굴착 지원'))return '굴착 지원'
  if(status.includes('관통 채굴')&&!status.includes('이동'))return '관통 채굴 중'
  if(status.includes('채굴 중'))return '채굴 중'
  if(status.includes('굴착 중'))return '굴착 중'
  if(status.includes('건설 중'))return '건설 중'
  if(status==='제련 중'||status==='제련 예약 대기'||status==='제련소 작업 자리 대기'||status==='제련소 건설 대기')return status
  if(worker.forgeProduct)return '제련품 운반 중'
  if(worker.forgeCargo)return '제련 자재 운반 중'
  if(status==='제련 보급 대기'||status==='제련 자재 도착 대기')return status
  if(status==='제련 자재를 받으러 창고로 이동')return '창고로 이동'
  if(status.includes('공물'))return '공물 운반'
  if(load||status.includes('운반')||status==='하차 완료')return '운반 중'
  if(status.includes('이동'))return '현장 이동'
  if(status==='수거 예약 대기')return status
  if(status==='수거할 적치물 없음')return '적치물 대기'
  return status.includes('대기')||!status?'작업 대기':status
}

export function teamActivity(world:Pick<World,'parts'|'teams'|'workers'>){
  const roles=new Map(world.parts.map(part=>[part.id,part.role]))
  const members=new Map<number,Worker[]>()
  for(const worker of world.workers){
    if(worker.team===null)continue
    const group=members.get(worker.team)??[]
    group.push(worker)
    members.set(worker.team,group)
  }
  return world.teams.map(team=>{
    const workers=members.get(team.id)??[]
    const counts=new Map<string,number>()
    let waiting=0
    for(const worker of workers){
      if(workerWaiting(worker))waiting++
      const status=fieldStatus(worker)
      counts.set(status,(counts.get(status)??0)+1)
    }
    const status=counts.size===0?'인원 없음':counts.size===1?[...counts.keys()][0]:
      [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko')).map(([label,count])=>label+' '+count+'명').join(' · ')
    return {id:team.id,name:team.name,role:roles.get(team.part),workers:workers.length,waiting,status}
  })
}

const waitingStatuses=new Set([
  '대기','작업 대기','작업 명령 대기','수거할 적치물 없음','수거 예약 대기','작업면 · 경로 대기',
  '제련 예약 대기','제련소 작업 자리 대기','제련소 건설 대기','제련 보급 대기',
  '제련 자재 도착 대기','창고로 가는 경로 없음','제련소 경로 대기',
])

export function workerWaiting({status,next,load,forgeCargo,forgeProduct}:Pick<Worker,'status'|'next'|'load'|'forgeCargo'|'forgeProduct'>){
  // Parked waiting workers only. Route travel and a carried load can outlast
  // an old status when a player reassigns someone.
  if(next!==null||load||forgeCargo||forgeProduct)return false
  return !status||waitingStatuses.has(status)||status.includes('굴착 중단')||
    status.includes('적치 공간 가득')||status.includes('입고 대기')||status.includes('완제품 칸 가득 참')
}

export function idleActivity(world:Pick<World,'teams'|'workers'>){
  const teams=new Map(world.teams.map(team=>[team.id,{id:team.id,name:team.name,workers:0,waiting:0}]))
  let unassigned=0
  for(const worker of world.workers){
    const group=worker.team===null?undefined:teams.get(worker.team)
    if(!group){unassigned++;continue}
    group.workers++
    if(workerWaiting(worker))group.waiting++
  }
  return {unassigned,teams:[...teams.values()].filter(team=>team.waiting>0)}
}


// The detailed list starts with waiting crews in view; keep this initial order
// while the dialog is open so changing work states do not move rows under a tap.
export function waitingTeamsFirst<T extends {waiting:number;workers:number}>(teams:readonly T[]){
  const rank=({waiting,workers}:T)=>!waiting?2:waiting===workers?0:1
  return [...teams].sort((a,b)=>rank(a)-rank(b))
}
