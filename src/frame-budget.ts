// A late animation frame must not spend its entire successor catching up.
// Retain a small amount of debt, but prefer slower game time to runaway lag.
const step=.05
const maxElapsed=.12
const maxPending=.45
const maxSteps=5
const budgetMs=5
const tolerance=1e-9

export class SimulationFrames {
  private pending=0
  reset(){this.pending=0}
  advance(elapsed:number,speed:number,run:(seconds:number)=>boolean,now=()=>performance.now()){
    this.pending=Math.min(maxPending,this.pending+Math.max(0,Math.min(elapsed,maxElapsed))*speed)
    const started=now()
    for(let i=0;i<maxSteps&&this.pending+tolerance>=step;i++){
      if(i>0&&now()-started>=budgetMs)break
      this.pending=Math.max(0,this.pending-step)
      if(!run(step)){this.reset();break}
    }
  }
}
