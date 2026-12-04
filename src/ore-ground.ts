import {cellCenter,cellSize,columns,rows,ground,idAt,soilAt,xAt,yAt,type World} from './world.ts'
import {type Terrain} from './terrain.ts'
import {distance,tunnelRadius,type Point} from './tunnel.ts'

export const oreUnitsPerTile=100
export const leanOreUnitsPerTile=10
export const tileReserve=(world:Pick<World,'oreRichness'>)=>world.oreRichness==='lean'?leanOreUnitsPerTile:oreUnitsPerTile

type OreTile={vein:number;units:number}
type OreGround={tiles:Map<number,OreTile>;cells:Map<number,number[]>;veins:number[][]}
const grounds=new WeakMap<World,OreGround>()

export function oreGround(world:World,terrain:Terrain):OreGround{
  const cached=grounds.get(world)
  if(cached)return cached
  const richness=tileReserve(world)
  const excluded=new Set(world.oreExcluded)
  const candidates=world.veins.map(()=>[] as number[])
  const tiles=new Map<number,OreTile>()
  const cells=new Map<number,number[]>()
  world.cells.forEach((cell,id)=>{
    if(cell.vein===null)return
    const list=candidates[cell.vein]
    const x=xAt(id),y=yAt(id),left=x*cellSize,top=y*cellSize
    const neighbors=[x>0?idAt(x-1,y):-1,x+1<columns?idAt(x+1,y):-1,y>0?idAt(x,y-1):-1,y+1<rows?idAt(x,y+1):-1]
    const raw=terrain.roomNodes(left,top,cellSize).filter(nav=>!excluded.has(nav)&&terrain.point(nav).y>=ground)
    const organic=raw.filter(nav=>{
      const p=terrain.point(nav)
      const dx=p.x-left,dy=p.y-top
      const edges=[dx,cellSize-dx,dy,cellSize-dy]
      const cut=edges.reduce((sum,edge,side)=>{
        if(world.cells[neighbors[side]]?.vein===cell.vein)return sum
        const along=side<2?p.y:p.x
        const rim=8+4*Math.sin(along*.09+id*.7)+2*Math.cos(along*.18)
        return sum+Math.max(0,1-edge/rim)
      },0)
      return cut<.65
    })
    list.push(...(organic.length?organic:raw))
  })
  for(const vein of world.veins){
    const nodes=candidates[vein.id]
    const slots=world.oreBaseline?.[vein.id]??(vein.ore===5?3:nodes.length)
    if(!slots||!nodes.length){candidates[vein.id]=[];continue}
    const center=cellCenter(vein.anchor)
    nodes.sort((a,b)=>distance(center,terrain.point(a))-distance(center,terrain.point(b))||a-b)
    const count=Math.min(nodes.length,slots)
    candidates[vein.id]=nodes.slice(0,count)
    for(let i=0;i<count;i++){
      const nav=nodes[i]
      tiles.set(nav,{vein:vein.id,units:richness})
      const id=soilAt(terrain.point(nav))
      let list=cells.get(id)
      if(!list){list=[];cells.set(id,list)}
      list.push(nav)
    }
  }
  const result={tiles,cells,veins:candidates}
  grounds.set(world,result)
  return result
}

export function balanceOreReserves(world:World,terrain:Terrain,upgradeLegacy=false){
  const ore=oreGround(world,terrain),richness=tileReserve(world)
  for(const vein of world.veins){
    const nodes=ore.veins[vein.id]
    if(upgradeLegacy&&nodes.length){
      const oldCapacity=world.oreBaseline![vein.id]
      const quotient=Math.floor(oldCapacity/nodes.length),remainder=oldCapacity%nodes.length
      nodes.forEach((nav,index)=>{
        const mined=world.oreMined[nav]??0
        if(mined>=quotient+(index<remainder?1:0))world.oreMined[nav]=richness
      })
    }
    vein.initial=nodes.length*richness
    vein.remaining=nodes.reduce((sum,nav)=>sum+oreUnits(world,nav,ore.tiles.get(nav)),0)
  }
}

export const oreUnits=(world:World,nav:number,tile:OreTile|undefined)=>tile?tile.units-(world.oreMined[nav]??0):0
export const solidOre=(world:World,ore:OreGround,nav:number)=>oreUnits(world,nav,ore.tiles.get(nav))>0

export function oreAhead(world:World,terrain:Terrain,ore:OreGround,from:Point,to:Point){
  return terrain.footprint(from,to,tunnelRadius).filter(nav=>solidOre(world,ore,nav))
}
