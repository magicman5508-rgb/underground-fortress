import {distance,pointOn,portion,type Point,type Tunnel} from './tunnel.ts'
import {digPlanState,type World} from './world.ts'

export const excavationDotSpacing=12

export function* tunnelPlans(world:World){
  const byId=new Map(world.tunnels.map(tunnel=>[tunnel.id,tunnel]))
  for(const order of world.orders){
    if(order.kind!=='tunnel')continue
    const tunnel=byId.get(order.id),end=tunnel?.path.at(-1)?.distance
    if(!tunnel||end===undefined||tunnel.opened>=end)continue
    const bore=order.waiting?world.orders.find(o=>o.kind==='bore'&&o.digId===order.id):undefined
    const state=digPlanState(order,bore)
    if(!state)continue
    const length=end-tunnel.opened
    // Stop hit testing at the final rendered mark, not the unmarked tip beyond it.
    const lastDot=tunnel.opened+Math.max(0,Math.ceil(length/excavationDotSpacing)-1)*excavationDotSpacing
    yield {order,tunnel,state,length,lastDot}
  }
}

function distanceToPortion(tunnel:Tunnel,to:number,tap:Point,maximum:number){
  const start=pointOn(tunnel.path,tunnel.opened)
  let best=distance(tap,start)
  if(to<=tunnel.opened)return best
  // Adjacent markers are treated as a continuous selectable line, including at curves.
  const points=portion(tunnel.path,tunnel.opened,to)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    if(tap.x<Math.min(a.x,b.x)-maximum||tap.x>Math.max(a.x,b.x)+maximum||
      tap.y<Math.min(a.y,b.y)-maximum||tap.y>Math.max(a.y,b.y)+maximum)continue
    const dx=b.x-a.x,dy=b.y-a.y,n=dx*dx+dy*dy
    if(!n)continue
    const t=Math.max(0,Math.min(1,((tap.x-a.x)*dx+(tap.y-a.y)*dy)/n))
    best=Math.min(best,Math.hypot(tap.x-(a.x+dx*t),tap.y-(a.y+dy*t)))
  }
  return best
}

export function excavationHit(world:World,tap:Point,zoom:number){
  if(world.over)return
  // Match a fingertip in screen pixels at any zoom, with a generous but bounded hit area.
  const tolerance=13/Math.max(.1,zoom)
  let closest:number|undefined,best=tolerance
  for(const {order,tunnel,lastDot} of tunnelPlans(world)){
    const gap=distanceToPortion(tunnel,lastDot,tap,tolerance)
    if(gap<=best){closest=order.id;best=gap} // On an exact overlap, choose the topmost drawn plan.
  }
  return closest
}
