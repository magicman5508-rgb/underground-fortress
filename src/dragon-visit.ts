export const dragonArrival = 1.6
export const dragonCollects = 3.2
export const dragonDeparture = 4.4
export const dragonVisitDuration = 6.5

export type DragonPose = {
  phase: 'arrival' | 'perched' | 'departure'
  x: number; y: number; angle: number; fold: number; picked: boolean
}
const ease=(t:number)=>t*t*(3-2*t)

/** Measured in real seconds, not the clock used for tribute deadlines. */
export function tributeFlight(elapsed:number,reducedMotion=false):DragonPose|undefined{
  if(!Number.isFinite(elapsed)||elapsed<0||elapsed>=dragonVisitDuration)return
  const picked=elapsed>=dragonCollects
  if(reducedMotion||elapsed>=dragonArrival&&elapsed<dragonDeparture)
    return {phase:'perched',x:0,y:0,angle:0,fold:1,picked}
  if(elapsed<dragonArrival){
    const t=elapsed/dragonArrival
    const brake=(1-t)**1.7
    return {phase:'arrival',x:-420*brake,y:-166*brake,angle:7*brake,fold:ease(Math.max(0,(t-.79)/.21)),picked}
  }
  const t=(elapsed-dragonDeparture)/(dragonVisitDuration-dragonDeparture)
  const rise=t**1.29
  return {phase:'departure',x:625*rise,y:-195*rise,angle:-10*ease(t),fold:1-ease(Math.min(1,t/.16)),picked}
}

/** Follow new collection events; never replay a save's most recent collection. */
export class DragonVisit {
  private world?:object
  private event?:object
  private start=-Infinity

  sample(world:object,event:object|undefined,now:number){
    if(world!==this.world){
      this.world=world
      this.event=event
      this.start=-Infinity
    }else if(event!==this.event){
      this.event=event
      this.start=event?now:-Infinity
    }
    return now-this.start
  }
}
