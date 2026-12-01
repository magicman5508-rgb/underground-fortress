import Phaser from 'phaser'
import {cellSize as size,columns,rows,surface,origin,depot,idAt,xAt,yAt,oreColors,segment,veinAt,workDuration,type World} from './world.ts'
export type Mode='pan'|'dig'|'room'
type Point={x:number;y:number}
const strata=[0x8a5744,0x754837,0x624051,0x53364b,0x433446,0x342e40]
const noise=(x:number,y:number)=>((Math.imul(x+19,374761393)^Math.imul(y+29,668265263))>>>0)%100/100

export class MineMap extends Phaser.Scene {
  mode:Mode='pan'
  draft:number[]=[]
  private anchor:number|null=null
  private last:number|null=null
  private fingers=new Map<number,Point>()
  private terrain!:Phaser.GameObjects.Graphics
  private actors!:Phaser.GameObjects.Graphics
  private plans!:Phaser.GameObjects.Graphics
  private terrainKey=''
  constructor(private world:()=>World,private changed:()=>void){super('mine')}
  create(){
    this.terrain=this.add.graphics()
    this.plans=this.add.graphics()
    this.actors=this.add.graphics()
    this.cameras.main.setBackgroundColor(0x9bb5bd)
    const center=()=>this.resetView()
    this.scale.on('resize',()=>{this.terrainKey='';this.zoom(0)})
    center()
    this.input.addPointer(2)
    this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>{
      this.fingers.set(p.id,{x:p.x,y:p.y})
      if(this.mode==='pan')return
      if(this.fingers.size>1){this.clearDraft();return}
      const id=this.cell(p)
      this.draft=[id];this.anchor=id;this.last=id
      this.changed()
    })
    this.input.on('pointermove',(p:Phaser.Input.Pointer)=>{
      const previous=this.fingers.get(p.id)
      if(!previous)return
      const other=[...this.fingers].find(([id])=>id!==p.id)?.[1]
      this.fingers.set(p.id,{x:p.x,y:p.y})
      const cam=this.cameras.main
      if(other){
        const before=Math.hypot(previous.x-other.x,previous.y-other.y)
        const after=Math.hypot(p.x-other.x,p.y-other.y)
        if(before>12)this.zoom(after/before-1,(p.x+other.x)/2,(p.y+other.y)/2)
        return
      }
      if(this.mode==='pan'){cam.scrollX+=(previous.x-p.x)/cam.zoom;cam.scrollY+=(previous.y-p.y)/cam.zoom;this.constrain();return}
      if(this.anchor===null||this.last===null)return
      const id=this.cell(p)
      if(id===this.last)return
      if(this.mode==='dig')this.draft.push(...segment(this.last,id))
      else {
        const x0=Math.min(xAt(this.anchor),xAt(id)),x1=Math.max(xAt(this.anchor),xAt(id))
        const y0=Math.min(yAt(this.anchor),yAt(id)),y1=Math.max(yAt(this.anchor),yAt(id))
        this.draft=[this.anchor]
        for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)this.draft.push(idAt(x,y))
        this.draft.sort((a,b)=>Math.abs(xAt(a)-xAt(this.anchor!))+Math.abs(yAt(a)-yAt(this.anchor!))-Math.abs(xAt(b)-xAt(this.anchor!))-Math.abs(yAt(b)-yAt(this.anchor!)))
      }
      this.last=id
    })
    const up=(p:Phaser.Input.Pointer)=>{this.fingers.delete(p.id);this.anchor=null;this.last=null;this.changed()}
    this.input.on('pointerup',up)
    this.input.on('pointerupoutside',up)
    this.input.on('wheel',(p:Phaser.Input.Pointer,_items:unknown,_dx:number,dy:number)=>this.zoom(dy>0?-.13:.15,p.x,p.y))
  }
  resetView(){this.cameras.main.centerOn(22*size,8.4*size);this.zoom(0)}
  clearDraft(){this.draft=[];this.anchor=null;this.last=null;this.changed()}
  private constrain(){
    const c=this.cameras.main
    const halfW=c.width/(2*c.zoom),halfH=c.height/(2*c.zoom)
    const clamp=(value:number,half:number,extent:number)=>Phaser.Math.Clamp(value,Math.min(half,extent/2),Math.max(extent-half,extent/2))
    c.scrollX=clamp(c.scrollX+c.width/2,halfW,columns*size)-c.width/2
    c.scrollY=clamp(c.scrollY+c.height/2,halfH,rows*size)-c.height/2
  }
  zoom(amount:number,x?:number,y?:number){
    const c=this.cameras.main
    if(!c)return
    x??=c.width/2;y??=c.height/2
    const old=c.zoom,next=Phaser.Math.Clamp(old*(1+amount),.36,1.75)
    c.scrollX+=(x-c.width/2)*(1/old-1/next)
    c.scrollY+=(y-c.height/2)*(1/old-1/next)
    c.setZoom(next)
    this.constrain()
  }
  private cell(p:Point){
    const c=this.cameras.main
    const x=c.scrollX+c.width/2+(p.x-c.width/2)/c.zoom
    const y=c.scrollY+c.height/2+(p.y-c.height/2)/c.zoom
    return idAt(Phaser.Math.Clamp(Math.floor(x/size),0,columns-1),Phaser.Math.Clamp(Math.floor(y/size),surface,rows-1))
  }
  update(){
    const world=this.world()
    const key=world.cells.map(c=>c.open?'1':'0').join('')
    if(key!==this.terrainKey){
      this.drawTerrain(world);this.terrainKey=key
    }
    this.drawPlans(world)
    this.drawWorkers(world)
  }
  private drawTerrain(world:World){
    const g=this.terrain.clear()
    const ground=(surface+1)*size
    const width=columns*size
    g.fillStyle(0x9bb5bd).fillRect(0,0,width,ground)
    g.fillStyle(0xf9d6a0).fillCircle(26*size,62,29)
    for(let layer=0;layer<3;layer++){
      g.fillStyle([0x9aa8a2,0x798f8a,0x576f6a][layer]).beginPath().moveTo(0,ground)
      for(let x=0;x<=width+60;x+=60)g.lineTo(x,ground-21-layer*9-(Math.sin(x/(95+layer*23)+layer)+1)*(20-layer*3)-noise(x,layer)*20)
      g.lineTo(width,ground).closePath().fillPath()
    }
    for(let y=surface+1;y<rows;y++){
      const color=strata[Math.min(strata.length-1,Math.floor((y-surface-1)/4))]
      g.fillStyle(color).fillRect(0,y*size,width,size)
      for(let x=0;x<columns;x++){
        const left=x*size,top=y*size
        const seed=noise(x,y)
        g.fillStyle(seed>.5?0xffbea1:0x211923,.07+seed*.09).fillEllipse(left+12+seed*10,top+8+seed*19,9+seed*21,4+seed*8)
        g.lineStyle(1,0xe0a087,.13).lineBetween(left+2,top+25-seed*9,left+15,top+29-seed*9)
      }
    }
    g.fillStyle(0xa48159).fillRect(0,ground-4,width,4)
    const center=(v:number)=>(v+.5)*size
    const tunnel=(radius:number,color:number)=>{
      g.fillStyle(color).lineStyle(radius*2,color)
      for(let y=surface+1;y<rows;y++)for(let x=0;x<columns;x++){
        if(!world.cells[idAt(x,y)].open)continue
        const cx=center(x),cy=center(y)
        g.fillCircle(cx,cy,radius)
        if(world.cells[idAt(x,y-1)].open)g.lineBetween(cx,y===surface+1?ground-4:cy-size,cx,cy)
        if(x>0&&world.cells[idAt(x-1,y)].open)g.lineBetween(cx-size,cy,cx,cy)
        if(x>0&&world.cells[idAt(x-1,y)].open&&world.cells[idAt(x-1,y-1)].open&&world.cells[idAt(x,y-1)].open){
          g.fillRect(cx-size,cy-size,size,size)
        }
      }
    }
    tunnel(21,0x9a6954)
    tunnel(18,0x28212b)
    for(let y=surface+1;y<rows;y++)for(let x=0;x<columns;x++){
      if(!world.cells[idAt(x,y)].open||!world.cells[idAt(x,y-1)].open)continue
      const cx=center(x), top=y*size
      g.lineStyle(1.8,0xc39467,.83).lineBetween(cx-5,top,cx-5,top+size).lineBetween(cx+5,top,cx+5,top+size)
      for(const n of [5,14,23,32])g.lineBetween(cx-5,top+n,cx+5,top+n)
    }
    const bx=xAt(depot)*size+size/2, by=ground
    g.fillStyle(0x443831).fillRoundedRect(bx-49,by-58,98,58,7)
    g.fillStyle(0xb68758).fillRoundedRect(bx-45,by-50,90,45,5)
    g.fillStyle(0x344755).fillTriangle(bx-58,by-49,bx,by-80,bx+58,by-49)
    g.fillStyle(0x263443).fillRoundedRect(bx-13,by-32,26,32,3)
    for(const side of [-1,1]){
      g.fillStyle(0xf8d38b).fillRoundedRect(bx+side*31-7,by-37,14,13,3)
      g.lineStyle(2,0x7b563c).lineBetween(bx+side*31,by-37,bx+side*31,by-24)
    }
    const entrance=xAt(origin)*size
    g.lineStyle(5,0x4f3d36).beginPath().moveTo(entrance-3,ground).lineTo(entrance-3,ground-20).lineTo(entrance+size+3,ground-20).lineTo(entrance+size+3,ground).strokePath()
    g.fillStyle(0xffcb7a).fillCircle(entrance+size/2,ground-19,4)
  }
  private drawPlans(world:World){
    const g=this.plans.clear()
    for(const order of world.orders)for(const id of order.cells){
      const c=world.cells[id]
      if(c.open&&!veinAt(world,id)?.remaining)continue
      const x=xAt(id)*size,y=yAt(id)*size
      g.lineStyle(1,0xffce82,.7).strokeCircle(x+size/2,y+size/2,7)
      if(c.progress>0)g.fillStyle(0xffca7a,.9).fillRect(x+4,y+size-6,(size-8)*Math.min(1,c.progress/workDuration(id,!c.open)),3)
    }
    if(this.mode==='dig'){
      g.fillStyle(0x9ff6df,.8).lineStyle(6,0x9ff6df,.8)
      this.draft.forEach((id,index)=>{
        const x=(xAt(id)+.5)*size,y=(yAt(id)+.5)*size
        g.fillCircle(x,y,3)
        const prev=this.draft[index-1]
        if(prev!==undefined)g.lineBetween((xAt(prev)+.5)*size,(yAt(prev)+.5)*size,x,y)
      })
    }else for(const id of new Set(this.draft)){
      const x=xAt(id)*size,y=yAt(id)*size
      g.fillStyle(0x79dcca,.25).fillRoundedRect(x+2,y+2,size-4,size-4,8)
    }
    world.cells.forEach((cell,id)=>{
      if(!cell.open)return
      const vein=veinAt(world,id)
      if(!vein?.remaining&&!cell.pile.some(n=>n))return
      const x=xAt(id)*size,y=yAt(id)*size
      if(vein?.remaining){
        g.fillStyle(oreColors[vein.ore],.85)
        for(const [dx,dy] of [[8,11],[24,7],[19,17]])g.fillRoundedRect(x+dx,y+dy,6,5,2)
      }
      const type=cell.pile.findIndex(n=>n)
      if(type>=0) g.fillStyle(oreColors[type],.95).fillCircle(x+11,y+29,4).fillCircle(x+17,y+28,5).fillCircle(x+23,y+30,4)
    })
  }
  private drawWorkers(world:World){
    const g=this.actors.clear()
    for(const worker of world.workers){
      const to=worker.next??worker.at
      const x=(Phaser.Math.Linear(xAt(worker.at),xAt(to),worker.step)+.5)*size+(worker.id%3-1)*5
      const y=(Phaser.Math.Linear(yAt(worker.at),yAt(to),worker.step)+.9)*size
      const stride=worker.next===null?0:Math.sin(world.time*14+worker.id)*4
      const haul=world.parts.find(p=>p.id===world.teams.find(t=>t.id===worker.team)?.part)?.role==='haul'
      g.fillStyle(0x171821,.35).fillEllipse(x,y+1,24,5)
      g.lineStyle(3,0x282732).lineBetween(x-3,y-8,x-4-stride,y).lineBetween(x+3,y-8,x+4+stride,y)
      g.fillStyle(haul?0x60b7ae:0xe59c55).fillRoundedRect(x-7,y-22,14,15,5)
      g.fillStyle(0xdbae83).fillCircle(x,y-24,5)
      g.fillStyle(haul?0xc1eee1:0xffd57d).fillRoundedRect(x-7,y-32,14,7,4)
      if(worker.load)g.fillStyle(oreColors[worker.load.type]).fillRoundedRect(x-13,y-20,8,10,2)
      if(worker.status.includes('굴착 중')||worker.status.includes('채굴')||worker.status.includes('지휘')){
        const angle=Math.sin(world.time*12)*.9
        const tx=x+Math.cos(angle)*19,ty=y-16+Math.sin(angle)*17
        g.lineStyle(2,0xcba080).lineBetween(x+3,y-14,tx,ty)
        g.lineStyle(3,0xcedad9).lineBetween(tx-3,ty-4,tx+3,ty+4)
      }
    }
  }
}
