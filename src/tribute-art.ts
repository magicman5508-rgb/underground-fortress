import type Phaser from 'phaser'
import {altarItems,tributeAltarStatus,type TributeStack} from './expedition.ts'
import {warehouseFillColors,warehouseIngotColors} from './warehouse.ts'
import type {World} from './world.ts'

import {dragonArrival,dragonCollects,dragonDeparture,type DragonPose} from './dragon-visit.ts'

function drawStack(g:Phaser.GameObjects.Graphics,items:TributeStack[],x:number,y:number){
  const represented=items.flatMap(item=>Array.from({length:Math.min(5,Math.ceil(item.count/5))},()=>item)).slice(0,12)
  const base=y-3
  represented.forEach((item,i)=>{
    const left=x-15+(i%4)*8,top=base-Math.floor(i/4)*5
    const tone=item.ingot?warehouseIngotColors[item.index]:warehouseFillColors[item.index]
    if(tone===undefined)return
    g.fillStyle(0x312635).fillRoundedRect(left-1,top-1,8,6,1)
    g.fillStyle(tone).fillRoundedRect(left,top,6,4,1)
    if(item.ingot)g.fillStyle(0xfff2bc,.75).fillRect(left+1,top,4,1)
  })
}

export const tributeTop=108
const tributeShelf=46
function drawBrazier(g:Phaser.GameObjects.Graphics,x:number,y:number,time:number,phase:number){
  const lift=Math.sin(time*7+phase)*3, sway=Math.sin(time*5+phase)*2
  g.fillStyle(0xffa354,.17).fillEllipse(x,y-7,23,23,20)
  g.fillStyle(0xef6f52,.92).fillPoints([{x:x-6,y},{x:x-7,y:y-6},{x:x-2,y:y-11},{x:x+sway,y:y-19+lift},
    {x:x+4,y:y-9},{x:x+6,y:y-13-lift/2},{x:x+7,y:y-5},{x:x+4,y}],true)
  g.fillStyle(0xffbc66).fillTriangle(x-4,y,x+sway,y-13+lift,x+5,y)
  g.fillStyle(0xffe3a2).fillTriangle(x-2,y,x+1,y-7,x+3,y)
  for(let i=0;i<3;i++){
    const progress=(time*.53+i*.31+phase*.09)%1
    const dx=Math.sin(progress*5+i)*5
    g.fillStyle(i===1?0xffe1a1:0xffab65,(1-progress)*.68).fillEllipse(x+dx,y-11-progress*25,2.2-progress*.9,2.2-progress*.9,8)
  }
}
export function drawTribute(g:Phaser.GameObjects.Graphics,world:World,x:number,y:number,width:number,motion?:DragonPose){
  const sx=width/144
  if(width>=72){
    drawBrazier(g,x-54*sx,y-37,world.time,0)
    drawBrazier(g,x+54*sx,y-37,world.time,2)
  }
  const past=world.tributeCollected
  drawStack(g,past&&motion&&!motion.picked?past.items:altarItems(world),x,y-tributeShelf)
}

export function drawDragonGround(g:Phaser.GameObjects.Graphics,x:number,y:number,motion:DragonPose,elapsed:number,reduced:boolean){
  const shadowX=x-150+motion.x*.76
  const nearness=Math.max(0,1+motion.y/170)
  g.fillStyle(0x130f1c,.22*nearness).fillEllipse(shadowX,y,324,22)
    .fillStyle(0x171018,.43*nearness).fillEllipse(shadowX+27,y-1,242,9)
  if(reduced)return
  for(const event of [dragonArrival,dragonDeparture]){
    const dt=elapsed-event
    if(dt<0||dt>=.8)continue
    const t=dt/.8
    for(let i=0;i<14;i++){
      const dir=i%2?1:-1,ripple=i%7
      const px=x-126+dir*(26+ripple*9+t*(55+ripple*4))
      const py=y-2-Math.sin(t*Math.PI*.82)*(5+ripple*1.7)
      g.fillStyle(i%3?0xba7659:0xf2c890,(1-t)*.18)
        .fillEllipse(px,py,17+t*26+ripple*2,5+t*12)
    }
  }
}

export function drawDragonOffering(g:Phaser.GameObjects.Graphics,items:TributeStack[],x:number,y:number,motion:DragonPose,elapsed:number,reduced:boolean){
  if(!motion.picked||reduced)return
  const n=Math.min(1,(elapsed-dragonCollects)/.62)
  const lift=n*n*(3-2*n)
  const px=x+motion.x+28*lift
  const py=y-tributeShelf+motion.y+33*lift-20*Math.sin(Math.PI*lift)
  const glow=1-n
  if(glow>0){
    g.fillStyle(0xffa057,.27*glow).fillEllipse(px,py,49,38)
      .fillStyle(0xffdd85,.37*glow).fillEllipse(px,py,26,22)
    for(let i=0;i<8;i++){
      const a=i*2.4
      g.fillStyle(0xffd886,.76*glow).fillEllipse(px+Math.cos(a)*(12+28*n),py+Math.sin(a)*(10+19*n),2.5,2.5)
    }
  }
  drawStack(g,items,px,py)
}

// Red is a true overall shortage. Amber can already be supplied by the warehouse.
export function altarBadge(world:World){
  const status=tributeAltarStatus(world)
  const insufficient=status.filter(item=>item.missing>0)
  const queued=status.filter(item=>item.waiting>0)
  if(insufficient.length)return {label:'부족',kind:'short',items:insufficient.map(item=>({...item,amount:item.missing}))}
  if(queued.length)return {label:'운반 대기',kind:'waiting',items:queued.map(item=>({...item,amount:item.waiting}))}
  return {label:'✓ 공물 준비',kind:'ready',items:[]}
}
export function drawAltarBadgeIcon(g:Phaser.GameObjects.Graphics,x:number,y:number,index:number,ingot:boolean){
  const color=ingot?warehouseIngotColors[index]:warehouseFillColors[index]
  if(ingot)g.fillStyle(color).fillPoints([{x:x-7,y:y+4},{x:x-4,y:y-4},{x:x+4,y:y-4},{x:x+7,y:y+4}],true)
    .fillStyle(0xffffff,.55).fillRect(x-3,y-4,7,2)
  else if(index===6)g.fillStyle(color).fillRect(x-6,y,5,5).fillRect(x-1,y-4,5,5).fillRect(x+3,y-7,4,4)
  else g.fillStyle(color).fillPoints([{x:x-7,y:y+3},{x:x-4,y:y-5},{x:x+3,y:y-6},{x:x+7,y:y+1},{x:x+4,y:y+5}],true)
}
