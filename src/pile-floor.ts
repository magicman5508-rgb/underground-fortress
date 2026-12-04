import type Phaser from 'phaser'
import {oreColors} from './world.ts'
import {tunnelRadius,type Point} from './tunnel.ts'

export const visibleTunnelCore=tunnelRadius-3.5
export type FloorRoom={x:number;y:number;width:number;height:number}
type Shape={a:Point;b:Point}|FloorRoom
type Interval=[number,number]
const bucketWidth=36
const wallPadding=1.4

// Take a vertical slice of the exact round-ended stroke used to paint a tunnel.
function capsuleSlice(x:number,a:Point,b:Point,r:number):Interval|undefined{
  let low=Infinity,high=-Infinity
  const add=(from:number,to:number)=>{low=Math.min(low,from);high=Math.max(high,to)}
  for(const p of [a,b]){
    const delta=x-p.x
    if(Math.abs(delta)>r)continue
    const reach=Math.sqrt(r*r-delta*delta)
    add(p.y-reach,p.y+reach)
  }
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)
  if(length){
    const xLocal=x-a.x,alongX=dx/length,alongY=dy/length
    let from=-Infinity,to=Infinity
    const intersect=(base:number,dy:number,min:number,max:number)=>{
      if(Math.abs(dy)<1e-8)return base>=min&&base<=max
      const p=(min-base)/dy,q=(max-base)/dy
      from=Math.max(from,Math.min(p,q));to=Math.min(to,Math.max(p,q))
      return from<=to
    }
    if(intersect(xLocal*alongX,alongY,0,length)&&intersect(-xLocal*alongY,alongX,-r,r))
      add(a.y+from,a.y+to)
  }
  return low<=high?[low,high]:undefined
}

export class PileFloor {
  private readonly buckets=new Map<number,Shape[]>()
  private readonly ground:number
  constructor(paths:readonly (readonly Point[])[],rooms:readonly FloorRoom[],ground:number){
    this.ground=ground
    const put=(shape:Shape,min:number,max:number)=>{
      for(let i=Math.floor(min/bucketWidth);i<=Math.floor(max/bucketWidth);i++){
        const bucket=this.buckets.get(i)
        if(bucket)bucket.push(shape)
        else this.buckets.set(i,[shape])
      }
    }
    for(const path of paths)for(let i=0;i<Math.max(1,path.length-1);i++){
      const a=path[i],b=path[i+1]??a
      if(a)put({a,b},Math.min(a.x,b.x)-visibleTunnelCore,Math.max(a.x,b.x)+visibleTunnelCore)
    }
    for(const room of rooms)put(room,room.x,room.x+room.width)
  }

  private slice(x:number){
    const lines:Interval[]=[]
    for(const shape of this.buckets.get(Math.floor(x/bucketWidth))??[]){
      const line='a' in shape?capsuleSlice(x,shape.a,shape.b,visibleTunnelCore)
        :x>=shape.x&&x<=shape.x+shape.width?[shape.y,shape.y+shape.height] as Interval:undefined
      if(line)lines.push(line)
    }
    lines.sort((a,b)=>a[0]-b[0])
    const merged:Interval[]=[]
    for(const line of lines){
      const last=merged.at(-1)
      if(last&&last[1]>=line[0]-.1)last[1]=Math.max(last[1],line[1])
      else merged.push(line)
    }
    return merged
  }

  locate(site:Point,desiredX=site.x):Point{
    if(site.y<this.ground)return {x:desiredX,y:this.ground-1}
    let best:Point|undefined,score=Infinity
    for(const x of new Set([desiredX,desiredX-5,desiredX+5,desiredX-10,desiredX+10,site.x,site.x-15,site.x+15])){
      for(const [top,bottom] of this.slice(x)){
        // Do not teleport through solid rock to a different lower passage.
        if(top>site.y+2||bottom<site.y-7||bottom-top<8)continue
        const cost=Math.abs(x-desiredX)+Math.max(0,bottom-site.y-31)*.9+(bottom<site.y?7:0)
        if(cost<score){score=cost;best={x,y:bottom-wallPadding}}
      }
    }
    // Old/custom saves may refer to a site in a manually cleared ore tile
    // with no painted stroke; keep its pile nearby instead of dropping it.
    return best??{x:site.x,y:site.y+3.8}
  }
}

export type PileMark=Point&{type:number;count:number}
export function floorPileMarks(floor:PileFloor,sites:ReadonlyMap<number,readonly number[]>,point:(id:number)=>Point){
  const marks=new Map<string,PileMark>()
  for(const [nav,counts] of sites){
    const occupied=counts.flatMap((count,type)=>count>0?[{count,type}]:[])
    const p=point(nav)
    for(const [i,{type,count}] of occupied.entries()){
      const span=Math.min(12,28/Math.max(1,occupied.length-1))
      const desiredX=p.x+(i-(occupied.length-1)/2)*span
      const position=floor.locate(p,desiredX)
      const key=[Math.round(position.x/4),Math.round(position.y/4),type].join('/')
      const existing=marks.get(key)
      if(existing)existing.count+=count
      else marks.set(key,{...position,type,count})
    }
  }
  return [...marks.values()].sort((a,b)=>a.y-b.y||a.x-b.x)
}

export function drawFloorPile(g:Phaser.GameObjects.Graphics,{x,y,type,count}:PileMark){
  const color=oreColors[type]
  const extent=3+Math.min(4,Math.log2(count+1)*1.4)
  const chips=Math.min(6,Math.max(2,Math.ceil(Math.log2(count+1))+1))
  const highlight=type===6?0xffd394:type===4?0xffdfbd:0xffecd2
  g.fillStyle(0x0c111d,.8).fillEllipse(x,y-1,extent*2+3,3.4,12)
  for(let i=0;i<chips;i++){
    const tier=i<3?0:i<5?1:2,slot=i<3?i-1:i<5?i-3.5:0
    const px=x+slot*extent*.57,py=y-tier*3.2
    const w=2.1+(type%3)*.28+(count>=5?.46:0),h=3.8+((i+type)%3)*.7
    const vertices=[{x:px-w-1,y:py},{x:px-w,y:py-h*.64},{x:px-.2,y:py-h-1},
      {x:px+w-.3,y:py-h*.72},{x:px+w+1,y:py-.1}]
    g.fillStyle(0x111725).fillPoints(vertices,true)
    g.fillStyle(color).fillPoints([{x:px-w,y:py-.7},{x:px-w*.74,y:py-h*.62},{x:px-.1,y:py-h},
      {x:px+w*.7,y:py-h*.66},{x:px+w,y:py-.7}],true)
    g.lineStyle(.75,highlight,.75).lineBetween(px-w*.68,py-h*.59,px-.1,py-h+.35)
  }
}
