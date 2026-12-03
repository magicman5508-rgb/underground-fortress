import type Phaser from 'phaser'
import {depletionStage} from './geology.ts'
import type {DepositPatch} from './deposits.ts'
import {oreGround,oreUnits} from './ore-ground.ts'
import {terrainFor,type World} from './world.ts'
import {gridStep} from './terrain.ts'
import {distance} from './tunnel.ts'


const palettes=[
  {shadow:0x62442c,base:0xbd8234,facet:0xe6b853,light:0xffdf92}, // Gold
  {shadow:0x3a4757,base:0x788fa4,facet:0xa7becd,light:0xd9e7ea}, // Iron
  {shadow:0x684030,base:0xbb6745,facet:0xe89963,light:0xffc594}, // Copper
  {shadow:0x241f2b,base:0x42384f,facet:0x6f5e80,light:0xae9bb9}, // Coal
  {shadow:0,base:0,facet:0,light:0},
  {shadow:0x244952,base:0x338e89,facet:0x76d6bf,light:0xd3ffea}, // Dream mineral
]
const seed=(id:number,i:number)=>((Math.imul(id+17,1597334677)^Math.imul(i+13,3812015801))>>>0)%1024/1024

export function drawDeposit(g:Phaser.GameObjects.Graphics,world:World,patch:DepositPatch){
  const {kind,at,vein,id}=patch
  const {x,y}=at
  const stage=depletionStage(vein)
  const palette=palettes[vein.ore]
  if(kind==='hint'){
    if(!stage)return
    g.fillStyle(palette.light,.7).fillPoints([{x:x-3,y},{x:x+1,y:y-3},{x:x+4,y:y+1},{x,y:y+3}],true)
    g.fillStyle(palette.facet,.55).fillCircle(x+6,y+3,1.4)
    return
  }
  const terrain=terrainFor(world),ore=oreGround(world,terrain)
  const nodes=ore.cells.get(id)??[]
  const solid=new Set(nodes.filter(nav=>oreUnits(world,nav,ore.tiles.get(nav))>0))
  const opacity=(p:{x:number;y:number})=>Math.max(.16,Math.min(1,(82-distance(p,patch.source))/39))
  for(const nav of solid){
    const p=terrain.point(nav)
    const tile=ore.tiles.get(nav)!
    const amount=oreUnits(world,nav,tile)
    const shade=Math.sin(p.x*.07+p.y*.1)+Math.cos(p.x*.14-p.y*.065)
    const color=shade>-.45?palette.base:palette.shadow
    const gleam=opacity(p)
    g.fillStyle(palette.shadow,gleam*.84).fillRect(p.x-3,p.y-3,gridStep,gridStep)
    const variations=seed(nav,7)>0.5
    g.fillStyle(color,gleam*.9).fillPoints([{x:p.x-2.7,y:p.y-.5},{x:p.x-1.3,y:p.y-2.6},
      {x:p.x+1.2,y:p.y-2.7},{x:p.x+2.7,y:p.y-1+Number(variations)},
      {x:p.x+2.1,y:p.y+1.8},{x:p.x-.6,y:p.y+2.8},{x:p.x-2.4,y:p.y+1.8}],true)
    const worn=Math.floor(4*(tile.units-amount)/tile.units)
    if(worn){
      g.fillStyle(palette.shadow,worn*.15).fillTriangle(p.x-3,p.y-3,p.x+3,p.y+1,p.x-2,p.y+3)
    }
  }
  for(const nav of solid){
    const p=terrain.point(nav),left=p.x-3,top=p.y-3
    const grain=seed(nav,1),light=opacity(p)
    if(grain>.7){
      g.fillStyle(grain>.91?palette.light:palette.facet,light*.74)
        .fillPoints([{x:left+.5,y:top+4.4},{x:left+2.8,y:top+1.2},{x:left+5.6,y:top+2.1}],true)
    }
    const wide=grain>.82&&[nav+1,nav+terrain.columns,nav+terrain.columns+1].every(node=>solid.has(node))
    if(wide){
      const tip=left+6+seed(nav,9)*3
      const side=top+7+seed(nav,4)*3
      g.fillStyle(palette.shadow,light*.8).fillPoints([{x:left+.4,y:top+7},{x:tip,y:top+.7},{x:left+11.5,y:side},
        {x:left+7,y:top+11},{x:left+2,y:top+10}],true)
      g.fillStyle(palette.facet,light*.85).fillPoints([{x:left+.5,y:top+7},{x:tip,y:top+.8},
        {x:left+10.5,y:side-2},{x:left+4,y:top+8.2}],true)
      g.fillStyle(palette.light,light*.7).fillTriangle(left+2,top+6,tip,top+1,left+8,top+3)
    }
    if(vein.ore===5){
      g.lineStyle(1,palette.light,.9).lineBetween(p.x-2,p.y,p.x+2,p.y).lineBetween(p.x,p.y-2,p.x,p.y+2)
    }
  }
}
