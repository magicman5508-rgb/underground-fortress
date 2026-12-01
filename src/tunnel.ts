export type Point={x:number;y:number}
export type PathPoint=Point&{distance:number}
export type Tunnel={id:number;path:PathPoint[];opened:number}
export const tunnelRadius=19
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const mix=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})

export function trace(points:Point[]):PathPoint[]{
  if(!points.length)return []
  // Round the changes in direction while keeping both ends under the finger.
  // Limit the corner cut on either side to 4 world units.
  const smooth=[points[0]]
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1]
    const left=mix(b,a,Math.min(.25,4/distance(a,b)))
    const right=mix(b,c,Math.min(.25,4/distance(c,b)))
    smooth.push(left,mix(mix(left,b,.5),mix(b,right,.5),.5),right)
  }
  smooth.push(points[points.length-1])
  const path:PathPoint[]=[]
  let length=0
  for(const point of smooth){
    const last=path.at(-1)
    if(last){
      const span=distance(point,last)
      if(span<.01)continue
      const steps=Math.ceil(span/6)
      for(let i=1;i<steps;i++)path.push({...mix(last,point,i/steps),distance:length+span*i/steps})
      length+=span
    }
    path.push({...point,distance:length})
  }
  return path
}

export function pointOn(path:PathPoint[],length:number):Point{
  if(length<=0)return path[0]
  let left=0,right=path.length-1
  if(length>=path[right].distance)return path[right]
  while(right-left>1){
    const mid=(left+right)>>1
    if(path[mid].distance<length)left=mid
    else right=mid
  }
  return mix(path[left],path[right],(length-path[left].distance)/(path[right].distance-path[left].distance))
}

export function portion(path:PathPoint[],from:number,to:number):Point[]{
  return [pointOn(path,from),...path.filter(p=>p.distance>from&&p.distance<to),pointOn(path,to)]
}

export const supportFactor=(helpers:number)=>1+.6*(1-Math.pow(.5,helpers))
