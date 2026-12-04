import {autoWorkerTools,hasRelic} from './expedition.ts'
import {allocateForgeWorkstations,forgeEntries,forgeName,forgeUnitSeconds} from './facilities.ts'
import {efficiency,housingTypes,previewAppointment,type Officer,type Position,type WorkContext} from './organization.ts'
import {activeBuildRates,activeDigRates,activeMiningRates,activeTunnelRate,cellSize,digRate,soilAt,surface,yAt,housingWorkPace,miningToolRate,oreProductionSeconds,walkingSpeed,walkRate,type MiningRate,type World} from './world.ts'

import {pointOn,type Tunnel} from './tunnel.ts'
import {durationText,rateNumber,secondsPerUnit} from './rate-format.ts'
export {rateNumber,secondsPerUnit} from './rate-format.ts'
export function miningRateText(rows:readonly MiningRate[]){
  const rate=rows.reduce((sum,row)=>sum+row.perSecond,0)
  return rate>0?secondsPerUnit(1/rate):''
}
export function workMeasurement(world:World,context:WorkContext,multiplier:number){
  const {kind,direction,depth=7}=context
  if(kind==='move')return rateNumber(walkRate(direction)*multiplier/cellSize)+'칸/초'
  if(kind==='dig'){
    const boosted=hasRelic(world,1)?1.2:1
    return rateNumber(digRate(depth,world.digProfile)*multiplier*boosted/cellSize)+'칸/초'
  }
  if(kind==='mine')return secondsPerUnit(oreProductionSeconds/(multiplier*(hasRelic(world,3)?1.25:1)))
  if(kind==='smelt')return secondsPerUnit(forgeUnitSeconds(world,multiplier,world.forge??forgeEntries(world)[0]?.forge)??0)
  if(kind==='build')return rateNumber(housingTypes[0].seconds/(multiplier*housingWorkPace(world)))+'초/소형'
  return ''
}
export function teamWalkingText(world:World,team:number,paused=false){
  const speeds=paused?[]:world.workers.filter(worker=>worker.team===team)
    .map(worker=>walkingSpeed(world,worker)).filter((value):value is number=>value!==undefined)
  if(speeds.length)return '이동 평균 '+rateNumber(speeds.reduce((a,b)=>a+b,0)/speeds.length/cellSize)+'칸/초'
  return '평지 기준 '+workMeasurement(world,{kind:'move',depth:5,direction:'horizontal'},efficiency(world,team,{kind:'move',depth:5,direction:'horizontal'}))
}

export function tunnelDigReading(world:World,tunnel:Tunnel,stopped=false){
  const sample=stopped?undefined:activeTunnelRate(world,tunnel.id)
  const baseline=digRate(surface,world.digProfile)
  const depth=sample?.depth??yAt(soilAt(pointOn(tunnel.path,tunnel.opened)))
  const atDepth=sample?.depthRate??digRate(depth,world.digProfile)
  const time=(speed:number)=>rateNumber(cellSize/speed)+'초/칸'
  const percent=(factor:number)=>rateNumber(Math.abs(factor-1)*100)+'%'
  const slower=atDepth/baseline
  const lead=sample?.leadFactor??1
  return {
    base:time(baseline),actual:sample?time(sample.speed):undefined,
    depth:Math.max(0,depth-surface)+'칸 · '+(slower<1?'−':'')+percent(slower),
    crew:sample?(sample.helpers+1)+'명 · +'+percent(sample.crewFactor):'대기',
    lead:Math.abs(lead-1)>=.00005?(lead>1?'+':'−')+percent(lead):undefined,
  }
}

export function fieldDigText(world:World,team:number){
  const rows=activeDigRates(world).filter(row=>row.team===team)
  const speed=rows.reduce((total,row)=>total+row.speed,0)
  return speed>0?'굴착 '+rateNumber(speed/cellSize)+'칸/초':''
}

export function fieldBuildText(world:World,team:number){
  return activeBuildRates(world).filter(site=>site.teams.has(team)).map(site=>
    site.name+' · 약 '+durationText(site.remaining/site.perSecond)+' 남음 · '+site.workers+'명 작업')
}

export function appointmentProduction(world:World,officer:Officer,target:Position){
  const preview=previewAppointment(world,officer,target)
  if(!preview)return []
  return compareProduction(world,preview)
}

export function compareProduction(world:World,preview:World){
  const rows:{label:string;before:string;after:string;delta:number;assumption:string}[]=[]
  const active=activeMiningRates(world)
  if(active.length){
    const tools=autoWorkerTools(preview)
    const teams=new Map<number,{before:number;after:number;count:number}>()
    for(const stat of active){
      if(stat.team===null)continue
      const group=teams.get(stat.team)??{before:0,after:0,count:0}
      const updated=efficiency(preview,stat.team,stat.context)*miningToolRate(tools.get(stat.worker.id),stat.context)*stat.physicalFactor/oreProductionSeconds
      group.before+=stat.perSecond;group.after+=updated;group.count++
      teams.set(stat.team,group)
    }
    for(const [team,{before,after,count}] of teams){
      if(Math.abs(after/before-1)<.0005)continue
      rows.push({label:(world.teams.find(t=>t.id===team)?.name??'채굴팀')+' · 현장 채굴',before:secondsPerUnit(1/before),after:secondsPerUnit(1/after),
        delta:after/before-1,assumption:'채굴 중 '+count+'명 기준'})
    }
  }
  const stationMap=allocateForgeWorkstations(world)
  for(const {key,forge} of forgeEntries(world)){
    const smiths=stationMap.get(forge)?.flatMap(({at,worker})=>worker?.next===null&&worker.at===at?[worker]:[])??[]
    if(!smiths.length)continue
    const context={kind:'smelt'} as const
    const effort=(w:World)=>smiths.reduce((sum,s)=>sum+efficiency(w,s.team,context),0)
    const before=forgeUnitSeconds(world,effort(world),forge),after=forgeUnitSeconds(preview,effort(preview),forge)
    if(before&&after&&Math.abs(before/after-1)>=.0005)
      rows.push({label:(key==='general'?'제련소':forgeName(key))+' · 한 개 제작',before:secondsPerUnit(before),after:secondsPerUnit(after),
        delta:before/after-1,assumption:'현장 '+smiths.length+'명 · 자재 준비 기준'})
  }
  for(const site of activeBuildRates(world)){
    const multiplier=(model:World)=>[...site.teams].reduce((sum,[team,count])=>sum+count*efficiency(model,team,{kind:'build'}),0)
    const initial=multiplier(world),updated=multiplier(preview)
    if(initial<=0||updated<=0||Math.abs(updated/initial-1)<.0005)continue
    const before=site.remaining/site.perSecond,after=before*initial/updated
    rows.push({label:site.name+' · 완공까지',before:durationText(before),after:durationText(after),
      delta:updated/initial-1,assumption:'현장 '+site.workers+'명 기준'})
  }
  return rows.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))
}
