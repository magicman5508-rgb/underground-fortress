import {dragonArrival,dragonCollects,dragonDeparture,type DragonPose} from './dragon-visit.ts'

const step=(a:number,b:number,x:number)=>{
  const p=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return p*p*(3-2*p)
}
const tau=2*Math.PI
export type DragonMotion={wing:number;twist:number;drop:number;neck:number;breath:number;tail:number}
export type DragonSkin='flight'|'perched'

export function dragonMotion(elapsed:number,pose:DragonPose,reduced:boolean):DragonMotion{
  if(reduced)return {wing:0,twist:0,drop:0,neck:0,breath:0,tail:0}
  const takeoff=Math.max(0,elapsed-dragonDeparture)
  const inFlight=pose.phase!=='perched'
  const beat=(pose.phase==='departure'?takeoff*2.35:elapsed*1.95+.12)*tau
  const airborne=inFlight?(pose.phase==='arrival'?1-.35*pose.fold:.85+.15*step(0,.55,takeoff)):0
  const landing=Math.max(0,elapsed-dragonArrival)
  const drop=elapsed<dragonArrival?0:Math.exp(-landing*6)*Math.sin(Math.min(.72,landing)*Math.PI*4)
  // The low resting illustration is the end of the bow. Hold the head a
  // little higher before and after it; chest and front feet stay planted.
  const bow=step(dragonCollects-.69,dragonCollects+.1,elapsed)*(1-step(dragonCollects+.26,dragonDeparture,elapsed))
  return {
    wing:Math.sin(beat)*airborne,twist:Math.cos(beat)*airborne,
    drop,neck:1-bow,breath:Math.sin(elapsed*tau*.62-.8),
    tail:Math.sin(elapsed*tau*.93-.5),
  }
}

/** Skin weights use the original painting: muzzle at u=0, tail at u=1. */
export function dragonSkinPoint(skin:DragonSkin,u:number,v:number,width:number,height:number,m:DragonMotion){
  let x=-u*width,y=(1-v)*height
  if(skin==='flight'){
    const upper=1-step(.16,.7,v)
    const wing=upper*step(.12,.8,Math.abs(u-.46)*1.5+.12)
    const far=(1-step(.09,.43,u))*upper
    const near=upper*step(.34,.92,u)
    // The bat-like wings beat around distinct roots with a small phase lag.
    y+=height*(.31*m.wing*near+.24*(.88*m.wing+.31*m.twist)*far+.09*m.wing*wing)
    x+=width*(.082*m.wing*near-.051*m.twist*far)
    y+=height*.048*m.tail*step(.63,.97,u)*step(.47,.87,v)
    y+=height*.033*m.twist*(1-step(.14,.35,u))*step(.56,.96,v)
  }else{
    const hoof=1-step(.72,.99,v)
    const chest=step(.11,.35,u)*(1-step(.5,.73,u))*hoof
    const face=(1-step(.075,.19,u))*step(.42,.88,v)
    const tail=step(.58,.97,u)*step(.5,.78,v)
    y+=height*(chest*(.031*m.breath-.17*m.drop)+face*.15*m.neck+tail*.058*m.tail)
    x+=width*(face*.022*m.neck-tail*.003*m.tail)
  }
  return {x,y}
}
