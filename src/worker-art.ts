import type Phaser from 'phaser'
import type {Part,Role,Team,Worker} from './world.ts'

export type Profession=Role|'idle'

export function professionOf(part:Part|undefined,team:Team|undefined,worker:Worker,mining:boolean):Profession{
  if(!part)return worker.load?'haul':'idle'
  if(part.role!=='mine')return part.role
  // Older rounds used one mixed mining/digging/construction part.
  if(mining)return 'mine'
  if(team?.job==='build'||(team?.job==='mixed'&&worker.status.includes('건설')))return 'build'
  if(team?.job==='dig'||team?.job==='mixed'||(!team?.job&&team?.name.includes('굴착')))return 'dig'
  return 'mine'
}

const uniforms={
  mine:{cloth:0x5388b9,hat:0xa9cdff},
  dig:{cloth:0xba733c,hat:0xffc999},
  haul:{cloth:0x4c9c8c,hat:0x9ce1cf},
  build:{cloth:0x8172b8,hat:0xbfc5ff},
  smelt:{cloth:0x9c473f,hat:0xffa9a1},
  idle:{cloth:0x747785,hat:0xbec4cb},
}
const outline=0x24222c

function drawTool(g:Phaser.GameObjects.Graphics,role:Profession,x:number,y:number,angle:number,facing:number){
  const dx=Math.cos(angle),dy=Math.sin(angle)
  const tipX=x+dx*12,tipY=y+dy*12
  const points=(shape:ReadonlyArray<readonly [number,number]>)=>shape.map(([forward,side])=>({
    x:tipX+dx*forward-dy*side,y:tipY+dy*forward+dx*side,
  }))
  g.lineStyle(4,outline).lineBetween(x,y,tipX,tipY)
  g.lineStyle(2,0xe5b981).lineBetween(x,y,tipX,tipY)
  if(role==='dig'){
    // Wide, pointed spade with a bright lip.
    const blade=points([[-2,-4],[3,-4],[7,0],[3,4],[-2,4]])
    g.fillStyle(0xffe0ad).fillPoints(blade,true)
    g.lineStyle(1.5,0x6c4b3b).strokePoints(blade,true)
  }else if(role==='mine'){
    // Crescent pick with two pointed ends, visible against the rock.
    const pick=points([[-4,-7],[1,-5],[2,0],[1,5],[-4,7],[-1,3],[-1,-3]])
    g.fillStyle(0xe4f1ff).fillPoints(pick,true)
    g.lineStyle(1.2,0x303e5a).strokePoints(pick,true)
  }else if(role==='build'){
    // The hammer is deliberately a broad square-ended silhouette.
    const hammer=points([[-2,-6],[3,-6],[3,6],[-2,6]])
    const strike=points([[-3,3*facing],[4,3*facing],[4,7*facing],[-3,7*facing]])
    g.fillStyle(0xcdd1ff).fillPoints(hammer,true)
    g.fillStyle(0xf4e4ff).fillPoints(strike,true)
    g.lineStyle(1.2,0x403255).strokePoints(hammer,true)
  }
}

export function drawWorker(g:Phaser.GameObjects.Graphics,role:Profession,x:number,y:number,stride:number,
  facing:number,toolAngle?:number,cargo?:number){
  const {cloth,hat}=uniforms[role]
  g.fillStyle(0x171821,.42).fillEllipse(x,y+1,18,5)
  g.lineStyle(3,outline).lineBetween(x-2,y-6,x-3-stride,y).lineBetween(x+2,y-6,x+3+stride,y)
  if(role==='haul'){
    // A big rounded pack is part of the hauler silhouette, including while empty.
    const packX=facing===1?x-11:x+3
    g.fillStyle(outline).fillRoundedRect(packX-1,y-18,10,14,3)
    g.fillStyle(0x66c1a6).fillRoundedRect(packX,y-17,8,12,2)
    g.fillStyle(0xdbf8d9).fillRect(packX+2,y-15,4,2).fillRect(packX+3,y-12,2,6)
  }
  g.fillStyle(outline).fillRoundedRect(x-7,y-17,14,13,4)
  g.fillStyle(cloth).fillRoundedRect(x-6,y-16,12,11,3)
  if(role==='build')g.fillStyle(0xe6dcff).fillRect(x-5,y-11,10,2)
  if(role==='smelt')g.fillStyle(0x47323e).fillRoundedRect(x-4,y-15,8,9,1).fillRect(x-2,y-17,4,3)
  if(role==='dig')g.lineStyle(2,0xffdfaa).lineBetween(x-3,y-15,x+3,y-7)
  g.fillStyle(0xe2af86).fillCircle(x,y-18,4.5)
  g.fillStyle(outline).fillRoundedRect(x-8,y-26,16,8,3)
  g.fillStyle(hat).fillRoundedRect(x-7,y-25,14,6,3)
  if(role==='mine'){
    g.fillStyle(0x34496a).fillCircle(x+facing*4,y-22,3.8)
    g.fillStyle(0xfff5be).fillCircle(x+facing*4,y-22,2.4)
  }else if(role==='build'){
    g.fillStyle(0x47375d).fillRoundedRect(x-4,y-20,8,3,1)
    g.fillStyle(0xe1deff).fillRect(x-3,y-20,2,1).fillRect(x+1,y-20,2,1)
  }else if(role==='smelt'){
    g.fillStyle(0x462b37).fillRoundedRect(x-5,y-22,10,7,2)
    g.fillStyle(0xffc482).fillRect(x-3,y-21,6,2)
  }
  if(role==='mine'||role==='dig'||role==='build'){
    const idleAngle=facing===1?-.78:-Math.PI+.78
    drawTool(g,role,x+facing*4,y-12,toolAngle??idleAngle,facing)
  }
  if(cargo!==undefined){
    const crateX=facing===1?x+5:x-13
    g.fillStyle(0x342634).fillRoundedRect(crateX-1,y-12,11,10,2)
    g.fillStyle(cargo).fillRect(crateX,y-11,9,8)
    g.lineStyle(1,0x201d2b,.64).lineBetween(crateX,y-7,crateX+9,y-7)
  }
}
