import type Phaser from 'phaser'
import {depletionStage} from './geology.ts'
import {patchScale,type DepositPatch} from './deposits.ts'
import type {Point} from './tunnel.ts'

const palettes=[
  {shadow:0x62442c,base:0xbd8234,facet:0xe6b853,light:0xffdf92}, // Gold
  {shadow:0x3a4757,base:0x788fa4,facet:0xa7becd,light:0xd9e7ea}, // Iron
  {shadow:0x684030,base:0xbb6745,facet:0xe89963,light:0xffc594}, // Copper
  {shadow:0x241f2b,base:0x42384f,facet:0x6f5e80,light:0xae9bb9}, // Coal
  {shadow:0,base:0,facet:0,light:0},
  {shadow:0x244952,base:0x338e89,facet:0x76d6bf,light:0xd3ffea}, // Dream mineral
]
const seed=(id:number,i:number)=>((Math.imul(id+17,1597334677)^Math.imul(i+13,3812015801))>>>0)%1024/1024

export function drawDeposit(g:Phaser.GameObjects.Graphics,patch:DepositPatch){
  const {kind,at,vein,id}=patch
  const {x,y}=at
  const stage=depletionStage(vein)
  const palette=palettes[vein.ore]
  if(kind==='hint'){
    if(!stage)return
    g.fillStyle(palette.light,.8).fillPoints([{x:x-3,y},{x:x+1,y:y-3},{x:x+4,y:y+1},{x,y:y+3}],true)
    g.fillStyle(palette.facet,.65).fillCircle(x+6,y+3,1.5)
    return
  }
  const radius=(25+seed(id,9)*7)*patchScale[stage]
  const phase=seed(id,11)*Math.PI*2
  const edge=Array.from({length:7},(_,i)=>{
    const angle=i*Math.PI*2/7+phase
    const span=radius*(.75+seed(id,i)*.31)
    return {x:x+Math.cos(angle)*span,y:y+Math.sin(angle)*span*.86}
  })
  if(!stage){
    g.fillStyle(0x332830,.8).fillPoints(edge,true)
    g.lineStyle(1.5,0x98735e,.6).strokePoints(edge,true)
    g.lineBetween(x-4,y+3,x+4,y-3).lineBetween(x+1,y+5,x+6,y)
    return
  }
  g.fillStyle(palette.base).fillPoints(edge,true)
  g.lineStyle(2.7,palette.shadow).strokePoints(edge,true)
  const facet=(points:Point[],color:number,opacity:number)=>g.fillStyle(color,opacity).fillPoints(points,true)
  const core={x:x-radius*.08,y:y-radius*.19}
  for(let i=0;i<edge.length;i++){
    const a=edge[i],b=edge[(i+1)%edge.length]
    const light=(a.y+b.y)/2<y+radius*.15
    facet([a,b,core],light?palette.facet:palette.shadow,.25+seed(id,i+24)*.45)
  }
  const gem=(gx:number,gy:number,r:number)=>{
    facet([{x:gx-r,y:gy+1},{x:gx+1,y:gy-r*.65},{x:gx+r,y:gy-1},{x:gx-1,y:gy+r*.57}],palette.light,.75)
  }
  gem(x-radius*.25,y-radius*.29,radius*.28)
  if(stage>=2)gem(x+radius*.32,y+radius*.1,radius*.19)
  if(vein.ore===5){
    g.lineStyle(1.6,palette.light).lineBetween(x-4,y,x+4,y).lineBetween(x,y-5,x,y+5)
  }
}
