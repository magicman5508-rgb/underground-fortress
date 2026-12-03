import {autoWorkerTools,hasRelic} from './expedition.ts'
import {forgeUnitSeconds,forgeWorkstations} from './facilities.ts'
import {efficiency,housingTypes,previewAppointment,type Officer,type Position,type WorkContext} from './organization.ts'
import {activeMiningRates,cellSize,digRate,housingWorkPace,miningToolRate,oreProductionSeconds,walkRate,type MiningRate,type World} from './world.ts'

const oneDecimal=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1})
const twoDecimals=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2})
export function rateNumber(value:number){
  return (value<1?twoDecimals:oneDecimal).format(value)
}
export function secondsPerUnit(seconds:number){
  return Number.isFinite(seconds)&&seconds>0?'1개 / '+rateNumber(seconds)+'초':''
}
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
  if(kind==='smelt')return secondsPerUnit(forgeUnitSeconds(world,multiplier)??0)
  if(kind==='build')return rateNumber(housingTypes[0].seconds/(multiplier*housingWorkPace(world)))+'초/소형'
  return ''
}
export function appointmentProduction(world:World,officer:Officer,target:Position){
  const preview=previewAppointment(world,officer,target)
  if(!preview)return []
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
  const smiths=forgeWorkstations(world).flatMap(({at,worker})=>worker?.next===null&&worker.at===at?[worker]:[])
  if(smiths.length){
    const context={kind:'smelt'} as const
    const effort=(w:World)=>smiths.reduce((sum,s)=>sum+efficiency(w,s.team,context),0)
    const before=forgeUnitSeconds(world,effort(world)),after=forgeUnitSeconds(preview,effort(preview))
    if(before&&after&&Math.abs(before/after-1)>=.0005)
      rows.push({label:'제련소 · 한 개 제작',before:secondsPerUnit(before),after:secondsPerUnit(after),
        delta:before/after-1,assumption:'현장 '+smiths.length+'명 · 자재 준비 기준'})
  }
  return rows.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))
}
