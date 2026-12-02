import {type Point,tunnelRadius,distance} from './tunnel.ts'

export const gridStep=6
export class Terrain {
  readonly columns:number
  readonly rows:number
  readonly open:Uint8Array
  revision=0
  readonly surfaceY:number
  constructor(width:number,height:number,surfaceY:number){
    this.surfaceY=surfaceY
    this.columns=Math.ceil(width/gridStep)
    this.rows=Math.ceil(height/gridStep)
    this.open=new Uint8Array(this.columns*this.rows)
    const row=Math.floor(surfaceY/gridStep)
    this.open.fill(1,row*this.columns,(row+1)*this.columns)
  }
  id(p:Point){
    const x=Math.floor(p.x/gridStep),y=Math.floor(p.y/gridStep)
    return x>=0&&x<this.columns&&y>=0&&y<this.rows?y*this.columns+x:-1
  }
  point(id:number):Point{
    return {x:(id%this.columns+.5)*gridStep,y:(Math.floor(id/this.columns)+.5)*gridStep}
  }
  has(p:Point){return this.open[this.id(p)]===1}
  private sample(x0:number,y0:number,x1:number,y1:number,inside:(x:number,y:number)=>boolean){
    const found:number[]=[]
    for(let row=Math.max(Math.floor(this.surfaceY/gridStep),Math.floor(y0/gridStep));row<=Math.min(this.rows-1,Math.floor(y1/gridStep));row++){
      for(let col=Math.max(0,Math.floor(x0/gridStep));col<=Math.min(this.columns-1,Math.floor(x1/gridStep));col++){
        if(inside((col+.5)*gridStep,(row+.5)*gridStep))found.push(row*this.columns+col)
      }
    }
    return found
  }
  footprint(a:Point,b:Point,radius=tunnelRadius-5){
    const dx=b.x-a.x,dy=b.y-a.y,length=dx*dx+dy*dy
    return this.sample(Math.min(a.x,b.x)-radius,Math.min(a.y,b.y)-radius,Math.max(a.x,b.x)+radius,Math.max(a.y,b.y)+radius,(x,y)=>{
      const t=length?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/length)):0
      return (x-a.x-t*dx)**2+(y-a.y-t*dy)**2<=radius**2
    })
  }
  openNodes(nodes:Iterable<number>,allowed:(id:number)=>boolean=()=>true){
    const opened:number[]=[]
    for(const node of nodes){
      if(this.open[node]||!allowed(node))continue
      this.open[node]=1
      opened.push(node)
    }
    if(opened.length)this.revision++
    return opened
  }
  passage(a:Point,b:Point,allowed?:(id:number)=>boolean){
    return this.openNodes(this.footprint(a,b),allowed)
  }
  roomNodes(x:number,y:number,size:number){
    return this.sample(x,y,x+size,y+size,(px,py)=>px>=x&&px<x+size&&py>=y&&py<y+size)
  }
  room(x:number,y:number,size:number,allowed?:(id:number)=>boolean){
    return this.openNodes(this.roomNodes(x,y,size),allowed)
  }
  nearest(p:Point,radius:number,reachable?:(id:number)=>boolean){
    let result:number|undefined
    let closest=radius
    for(let y=Math.floor((p.y-radius)/gridStep);y<=Math.floor((p.y+radius)/gridStep);y++){
      for(let x=Math.floor((p.x-radius)/gridStep);x<=Math.floor((p.x+radius)/gridStep);x++){
        const id=this.id({x:x*gridStep,y:y*gridStep})
        if(!this.open[id]||(reachable&&!reachable(id)))continue
        const span=distance(p,this.point(id))
        if(span<closest){result=id;closest=span}
      }
    }
    return result
  }
  routes(start:number){
    const previous=new Map<number,number>([[start,start]])
    const queue=[start]
    for(let i=0;i<queue.length;i++){
      const id=queue[i],x=id%this.columns,y=Math.floor(id/this.columns)
      for(const dy of [-1,0,1]) for(const dx of [-1,0,1]){
        if(!(dx||dy)||x+dx<0||x+dx>=this.columns||y+dy<0||y+dy>=this.rows)continue
        const next=id+dy*this.columns+dx
        if(!this.open[next]||previous.has(next))continue
        if(dx&&dy&&(!this.open[id+dx]||!this.open[id+dy*this.columns]))continue
        previous.set(next,id)
        queue.push(next)
      }
    }
    return previous
  }
}
