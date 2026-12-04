/** A presentation clock only. The roster and payment are committed before this runs. */
export const revealPhases=['arrive','awaken','open','portrait','results'] as const
export type RevealPhase=typeof revealPhases[number]
const beats=[0,1540,3130,4450] as const

export function recruitRevealTimeline(rarity:number,count:number,reduceMotion=false){
  const total=reduceMotion?0:(rarity>=4?9500:rarity===3?8300:7200)+(count>1?550:0)
  return revealPhases.map((phase,index)=>({phase,at:reduceMotion?0:(beats[index]??total)}))
}
