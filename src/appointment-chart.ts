import type {Officer,Position} from './organization.ts'
import type {World} from './world.ts'

export function appointmentChartSeats(before:Pick<World,'officers'>,after:Pick<World,'parts'|'officers'>){
  const positions=(officers:readonly Officer[])=>new Map(officers.flatMap(officer=>officer.position?[[officer.position,officer] as const]:[]))
  const previous=positions(before.officers),next=positions(after.officers)
  const seat=(position:Position)=>{
    const officer=next.get(position)
    return {position,officer,changed:officer?.id!==previous.get(position)?.id}
  }
  return {leader:seat('leader'),parts:after.parts.map(part=>({part,...seat(`part:${part.id}`)}))}
}
