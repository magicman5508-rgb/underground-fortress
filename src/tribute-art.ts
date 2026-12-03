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

export const tributeTop=52
export function drawTribute(g:Phaser.GameObjects.Graphics,world:World,x:number,y:number,width:number){
  const half=width/2-2
  g.fillStyle(0x372d3b).fillRoundedRect(x-half,y-14,2*half,14,4)
  g.fillStyle(0x8a6677).fillRoundedRect(x-half+2,y-12,2*half-4,8,3)
  g.fillStyle(0x4b3848).fillRoundedRect(x-half+6,y-35,2*half-12,24,4)
  g.fillStyle(0x9b6974).fillRoundedRect(x-half+9,y-33,2*half-18,18,3)
  g.fillStyle(0x432e3b).fillRoundedRect(x-half+2,y-43,2*half-4,12,3)
  g.fillStyle(0xc2997e).fillRoundedRect(x-half+4,y-44,2*half-8,8,3)
  g.fillStyle(0xf3c480,.82).fillRect(x-half+7,y-42,2*half-14,2)
  g.fillStyle(0xf2ba73).fillPoints([{x,y:y-29},{x:x+7,y:y-22},{x,y:y-15},{x:x-7,y:y-22}],true)
  if(half>20)g.fillStyle(0xf8b278).fillCircle(x-half+5,y-45,3).fillCircle(x+half-5,y-45,3)

  const past=world.tributeCollected,elapsed=past?world.time-past.at:Infinity,motion=tributeFlight(elapsed)
  drawStack(g,past&&motion&&!motion.picked?past.items:altarItems(world),x,y-43)
  if(!past||!motion)return
  const px=x+motion.x,py=y+motion.y-30,f=motion.facing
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
