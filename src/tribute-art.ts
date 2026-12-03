import type Phaser from 'phaser'
import {altarItems,type TributeStack} from './expedition.ts'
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

export function drawTribute(g:Phaser.GameObjects.Graphics,world:World,x:number,y:number){
  g.fillStyle(0x372f3b).fillRoundedRect(x-18,y-12,36,12,3)
  g.fillStyle(0x997465).fillRoundedRect(x-16,y-11,32,7,2)
  g.fillStyle(0xffca81).fillRect(x-13,y-12,26,2)
  g.fillStyle(0xefb674).fillTriangle(x-3,y-4,x,y-8,x+3,y-4)
  const past=world.tributeCollected,elapsed=past?world.time-past.at:Infinity,motion=tributeFlight(elapsed)
  drawStack(g,past&&motion&&!motion.picked?past.items:altarItems(world),x,y-12)
  if(!past||!motion)return
  const px=x+motion.x,py=y+motion.y,f=motion.facing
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
