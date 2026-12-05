import type Phaser from 'phaser'
import {oreColors,type workerToolWork} from './world.ts'
import type {Point} from './tunnel.ts'
import type {Part,Role,Team,Worker} from './world.ts'

export type Profession=Role|'idle'

export function professionOf(part:Part|undefined,team:Team|undefined,worker:Worker,mining:boolean):Profession{
  if(!part)return (worker.load||worker.forgeCargo||worker.forgeProduct)?'haul':'idle'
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

function drawTool(g:Phaser.GameObjects.Graphics,role:ToolRole,x:number,y:number,angle:number,facing:number){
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
  }else if(role==='smelt'){
    // Hot-metal tongs with two distinct jaws and a glowing tip.
    const jaw=points([[-2,-2],[7,-4],[8,-1],[3,0],[8,1],[7,4],[-2,2]])
    g.fillStyle(0xffd196).fillPoints(jaw,true)
    g.lineStyle(1.2,0x5e3b37).strokePoints(jaw,true)
  }else if(role==='build'){
    // The hammer is deliberately a broad square-ended silhouette.
    const hammer=points([[-2,-6],[3,-6],[3,6],[-2,6]])
    const strike=points([[-3,3*facing],[4,3*facing],[4,7*facing],[-3,7*facing]])
    g.fillStyle(0xcdd1ff).fillPoints(hammer,true)
    g.fillStyle(0xf4e4ff).fillPoints(strike,true)
    g.lineStyle(1.2,0x403255).strokePoints(hammer,true)
  }
}

function drawWorkerBody(g:Phaser.GameObjects.Graphics,role:Profession,x:number,y:number,stride:number,facing:number){
  const {cloth,hat}=uniforms[role]
  g.fillStyle(0x171821,.42).fillEllipse(x,y+1,18,5)
  g.lineStyle(3,outline).lineBetween(x-2,y-6,x-3-stride,y).lineBetween(x+2,y-6,x+3+stride,y)
  g.fillStyle(0x99816d).fillRoundedRect(x-5-stride,y-1,4,2,1).fillRoundedRect(x+1+stride,y-1,4,2,1)
  if(role==='haul'){
    // A big rounded pack is part of the hauler silhouette, including while empty.
    const packX=facing===1?x-11:x+3
    g.fillStyle(outline).fillRoundedRect(packX-1,y-18,10,14,3)
    g.fillStyle(0x66c1a6).fillRoundedRect(packX,y-17,8,12,2)
    g.fillStyle(0xdbf8d9).fillRect(packX+2,y-15,4,2).fillRect(packX+3,y-12,2,6)
  }
  g.fillStyle(outline).fillRoundedRect(x-7,y-17,14,13,4)
  g.fillStyle(cloth).fillRoundedRect(x-6,y-16,12,11,3)
  g.fillStyle(0xe3bd8d,.30).fillRoundedRect(x-4,y-16,8,2,1)
  g.fillStyle(0x302c38,.75).fillRect(x-5,y-8,10,2)
  g.fillStyle(0xe3b277).fillRect(x+facing-1,y-8.3,2,2)
  if(role==='build')g.fillStyle(0xe6dcff).fillRect(x-5,y-11,10,2)
  if(role==='smelt')g.fillStyle(0x47323e).fillRoundedRect(x-4,y-15,8,9,1).fillRect(x-2,y-17,4,3)
  if(role==='dig')g.lineStyle(2,0xffdfaa).lineBetween(x-3,y-15,x+3,y-7)
  g.fillStyle(0xe2af86).fillCircle(x,y-18,4.5)
  g.fillStyle(0x5e4140).fillCircle(x+facing*2,y-18,0.85)
  g.fillStyle(0xf6c69f,.9).fillCircle(x-facing*2,y-17,1.2)
  g.fillStyle(outline).fillRoundedRect(x-8,y-26,16,8,3)
  g.fillStyle(hat).fillRoundedRect(x-7,y-25,14,6,3)
  g.fillStyle(0xffe2b8,.45).fillRoundedRect(x-5,y-25,8,1.4,1)
  g.fillStyle(0x372d3a,.66).fillRect(x-6,y-21,12,1)
  g.fillStyle(0xebc28f).fillCircle(x-facing*4,y-22,1)
  if(role==='mine'||role==='dig'){
    g.fillStyle(role==='mine'?0x34496a:0x664637).fillCircle(x+facing*4,y-22,3.8)
    g.fillStyle(0xfff5be).fillCircle(x+facing*4,y-22,2.4)
  }else if(role==='build'){
    g.fillStyle(0x47375d).fillRoundedRect(x-4,y-20,8,3,1)
    g.fillStyle(0xe1deff).fillRect(x-3,y-20,2,1).fillRect(x+1,y-20,2,1)
  }else if(role==='smelt'){
    g.fillStyle(0x462b37).fillRoundedRect(x-5,y-22,10,7,2)
    g.fillStyle(0xffc482).fillRect(x-3,y-21,6,2)
  }
}
function drawCargo(g:Phaser.GameObjects.Graphics,x:number,y:number,cargo:number){
  g.fillStyle(0x342634).fillRoundedRect(x-1,y-12,11,10,2)
  g.fillStyle(cargo).fillRect(x,y-11,9,8)
  g.lineStyle(1,0x201d2b,.64).lineBetween(x,y-7,x+9,y-7)
}

export const workerAtlas='fortress-worker-art'
const atlasOriginY=28
const atlasWidth=48, atlasHeight=42, atlasColumns=10, artScale=2
const atlasOrigin={body:atlasOriginY,tool:atlasHeight/2,cargo:atlasOriginY}
const tools=['mine','dig','build','smelt'] as const
type ToolRole=typeof tools[number]
const holdsTool=(role:Profession):role is ToolRole=>role==='mine'||role==='dig'||role==='build'||role==='smelt'
const professions=Object.keys(uniforms) as Profession[]
const orientations=[-1,1] as const
const bodyFrame=(role:Profession,facing:number,stride:number)=>'body/'+role+'/'+facing+'/'+stride
const toolFrame=(role:Profession,facing:number)=>'tool/'+role+'/'+facing
const cargoFrame=(type:number)=>'cargo/'+type

export function prepareWorkerArt(scene:Phaser.Scene){
  if(scene.textures.exists(workerAtlas))return
  const g=scene.make.graphics({x:0,y:0},false).setScale(artScale)
  const entries:{name:string;left:number;top:number}[]=[]
  const add=(name:string,originY:number,draw:(x:number,y:number)=>void)=>{
    const left=entries.length%atlasColumns*atlasWidth, top=Math.floor(entries.length/atlasColumns)*atlasHeight
    draw(left+atlasWidth/2,top+originY)
    entries.push({name,left,top})
  }
  for(const role of professions)for(const facing of orientations)for(let stride=-4;stride<=4;stride++){
    add(bodyFrame(role,facing,stride),atlasOriginY,(x,y)=>drawWorkerBody(g,role,x,y,stride,facing))
  }
  for(const role of tools)for(const facing of orientations){
    add(toolFrame(role,facing),atlasHeight/2,(x,y)=>drawTool(g,role,x,y,0,facing))
  }
  oreColors.forEach((color,type)=>add(cargoFrame(type),atlasOriginY,(x,y)=>drawCargo(g,x,y,color)))
  g.generateTexture(workerAtlas,atlasColumns*atlasWidth*artScale,Math.ceil(entries.length/atlasColumns)*atlasHeight*artScale)
  g.destroy()
  const texture=scene.textures.get(workerAtlas)
  for(const {name,left,top} of entries)texture.add(name,0,artScale*left,artScale*top,artScale*atlasWidth,artScale*atlasHeight)
}

export type WorkerActor=ReturnType<typeof createWorkerActor>
export function createWorkerActor(scene:Phaser.Scene,layer:Phaser.GameObjects.Container){
  const image=(mode:keyof typeof atlasOrigin,frame:string)=>scene.make.image({x:0,y:0,key:workerAtlas,frame},false)
    .setScale(1/artScale).setOrigin(.5,atlasOrigin[mode]/atlasHeight)
  const body=image('body',bodyFrame('idle',1,0))
  const tool=image('tool',toolFrame('mine',1))
  const cargo=image('cargo',cargoFrame(0))
  const view=scene.make.container({x:0,y:0},false).add([body,tool,cargo])
  layer.add(view)
  return {view,body,tool,cargo}
}

export function forgeMotion(time:number,id:number,recipe:'metal'|'hammer'){
  const phase=(time*(recipe==='hammer'?1.9:1.5)+id*.173)%1
  if(recipe==='metal'){
    const lift=(1-Math.cos(phase*Math.PI*2))/2
    return {angle:.12-lift*1.18,flash:phase>.70&&phase<.82?(phase-.70)/.12:undefined}
  }
  // Lift deliberately, swing down quickly, then hold the strike for a beat.
  const lift=phase<.62?phase/.62:phase<.81?(1-(phase-.62)/.19)**2:0
  return {angle:.63-lift*2.2,flash:phase>=.81&&phase<.96?(phase-.81)/.15:undefined}
}

export function workerPose(time:number,worker:Pick<Worker,'at'|'next'|'id'>,at:Point,to:Point,work?:ReturnType<typeof workerToolWork>){
  const walking=worker.next!==null&&worker.next!==worker.at
  const active=walking?undefined:work
  const aim=active?.aim
  return {
    stride:walking?Math.sin(time*14+worker.id)*4:0,
    facing:(aim?.x??to.x)<at.x?-1:1,
    swing:active?.kind==='smelt'?forgeMotion(time,worker.id,active.recipe).angle:active?(aim?Math.atan2(aim.y-at.y,aim.x-at.x):-.75)+Math.sin(time*12)*.65:undefined,
  }
}

export function updateWorkerActor(actor:WorkerActor,role:Profession,x:number,y:number,stride:number,facing:number,toolAngle?:number,cargo?:number,forgeHammer=false){
  actor.view.setVisible(true).setPosition(x,y)
  const bodyName=bodyFrame(role,facing,Math.round(stride))
  if(actor.body.frame.name!==bodyName)actor.body.setFrame(bodyName)
  actor.tool.setVisible(holdsTool(role))
  if(holdsTool(role)){
    // A carried tool points down; only actual work raises and swings it.
    const idleAngle=facing===1?.73:Math.PI-.73
    const toolName=toolFrame(role==='smelt'&&forgeHammer?'build':role,facing)
    if(actor.tool.frame.name!==toolName)actor.tool.setFrame(toolName)
    actor.tool.setPosition(facing*4,toolAngle===undefined?-14:-12).setRotation(toolAngle??idleAngle)
  }
  actor.cargo.setVisible(cargo!==undefined)
  if(cargo!==undefined){
    const cargoName=cargoFrame(cargo)
    if(actor.cargo.frame.name!==cargoName)actor.cargo.setFrame(cargoName)
    actor.cargo.setX(facing===1?5:-13)
  }
}
