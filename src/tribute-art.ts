import type Phaser from 'phaser'
import {altarItems,tributeAltarStatus,type TributeStack} from './expedition.ts'
import {warehouseFillColors,warehouseIngotColors} from './warehouse.ts'
import type {World} from './world.ts'

export function tributeFlight(elapsed:number){
  if(elapsed<0||elapsed>=3.6)return undefined
  if(elapsed<1.5){
    const t=elapsed/1.5
    return {x:246*(1-t),y:-29-123*(1-t)**2,facing:-1,picked:false}
  }
  if(elapsed<1.9)return {x:0,y:-29,facing:-1,picked:false}
  const t=(elapsed-1.9)/1.7
  return {x:246*t,y:-29-124*t**.8,facing:1,picked:true}
}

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
  g.fillStyle(0xffa354,.17).fillEllipse(x,y-7,23,23)
  g.fillStyle(0xef6f52,.92).fillPoints([{x:x-6,y},{x:x-7,y:y-6},{x:x-2,y:y-11},{x:x+sway,y:y-19+lift},
    {x:x+4,y:y-9},{x:x+6,y:y-13-lift/2},{x:x+7,y:y-5},{x:x+4,y}],true)
  g.fillStyle(0xffbc66).fillTriangle(x-4,y,x+sway,y-13+lift,x+5,y)
  g.fillStyle(0xffe3a2).fillTriangle(x-2,y,x+1,y-7,x+3,y)
  for(let i=0;i<3;i++){
    const progress=(time*.53+i*.31+phase*.09)%1
    const dx=Math.sin(progress*5+i)*5
    g.fillStyle(i===1?0xffe1a1:0xffab65,(1-progress)*.68).fillCircle(x+dx,y-11-progress*25,1.1-progress*.45)
  }
}
export function drawTribute(g:Phaser.GameObjects.Graphics,world:World,x:number,y:number,width:number){
  const sx=width/144
  if(width>=72){
    drawBrazier(g,x-54*sx,y-37,world.time,0)
    drawBrazier(g,x+54*sx,y-37,world.time,2)
  }
  const past=world.tributeCollected,elapsed=past?world.time-past.at:Infinity,motion=tributeFlight(elapsed)
  drawStack(g,past&&motion&&!motion.picked?past.items:altarItems(world),x,y-tributeShelf)
  if(!past||!motion)return
  const px=x+motion.x,py=y+motion.y-34,f=motion.facing
  const flap=(1+Math.sin(elapsed*20))/2,wing=13+flap*18
  g.fillStyle(0x472737).fillTriangle(px-f*28,py-4,px-f*4,py+2,px-f*11,py+5)
  g.fillStyle(0x913c44).fillEllipse(px,py,35,13)
  g.fillStyle(0x592d41).fillTriangle(px+f*3,py-1,px-f*10,py-wing,px-f*21,py+5)
  g.fillStyle(0xc86858).fillTriangle(px,py-3,px-f*9,py-wing+5,px-f*15,py+2)
  g.fillStyle(0x72383d).fillEllipse(px+f*17,py-6,17,10)
  g.fillStyle(0x72383d).fillRoundedRect(px+(f===1?19:-29),py-5,10,6,2)
  g.fillStyle(0xffd79b).fillTriangle(px+f*13,py-9,px+f*9,py-17,px+f*19,py-9).fillCircle(px+f*19,py-7,1.4)
  if(motion.picked)drawStack(g,past.items,px+f*4,py+13)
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
