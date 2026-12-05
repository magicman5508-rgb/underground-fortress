export const impactPhase=.69
export const lampLimit=6
export const impactLimit=5
const easing=(p:number)=>p*p*(3-2*p)
export function excavationMotion(time:number,id:number,aim:number,facing:number,kind:'dig'|'mine',reduced=false){
  if(reduced)return {angle:aim,lean:0,impact:undefined}
  const phase=((time*(kind==='dig'?1.45:1.75)+id*.173)%1+1)%1
  // Facing left reverses the wind-up, so both sides lift above the shoulders.
  const lifted=phase<.50?easing(phase/.50):phase<impactPhase?1-((phase-.50)/.19)**2:0
  const settling=phase>=impactPhase?easing(Math.min(1,(phase-impactPhase)/.19)):0
  const angle=aim-facing*(lifted*(kind==='dig'?1.33:1.66)-settling*(1-settling)*.62)
  const lean=phase<impactPhase?(-1.15*lifted+2.25*(phase>=.50?1-lifted:0)):(1-settling)*2.25
  const impact=phase>=impactPhase&&phase<.995?(phase-impactPhase)/(.995-impactPhase):undefined
  return {angle,lean:lean*facing,impact}
}

export function excavationChips(phase:number,id:number,axis:number){
  // Kick chips back toward the light, then let gravity pull them down.
  const dx=Math.cos(axis),dy=Math.sin(axis)
  return Array.from({length:5},(_,i)=>{
    const side=((id*13+i*7)%11-5)*1.1
    const speed=9+(id+i*13)%15
    const spread=phase*(.45+phase*.55)
    return {
      x:-dx*(1+speed*phase)-dy*side*spread,
      y:-dy*(1+speed*phase)+dx*side*spread-(8+i*.8)*phase+18*phase*phase,
      size:Math.max(.45,2.3-i*.27-phase*.9),
      alpha:(1-phase)**1.4,
    }
  })
}
