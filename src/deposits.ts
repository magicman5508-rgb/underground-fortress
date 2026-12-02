import {type Vein,depletionStage} from './geology.ts'
import {cellCenter,cellSize,columns,ground,rows,soilAt,terrainFor,idAt,xAt,yAt,starterPassage,type World} from './world.ts'
import {oreGround} from './ore-ground.ts'
import {distance,type Point} from './tunnel.ts'
import {gridStep} from './terrain.ts'

export type DepositPatch={id:number;vein:Vein;at:Point;source:Point;kind:'hint'|'body'}
export type DepositLayout={key:string;patches:DepositPatch[]}

const layoutCache=new WeakMap<World,DepositLayout>()
export function depositLayout(world:World):DepositLayout{
  const terrain=terrainFor(world)
  const key=terrain.revision+'|'+world.veins.map(vein=>vein.discovered?1:0).join('')
  const previous=layoutCache.get(world)
  if(previous?.key===key)return previous
  const ore=oreGround(world,terrain)
  const patches:DepositPatch[]=[]
  const below=(id:number)=>Math.floor(id/terrain.columns)*gridStep>=ground
  const nearby=new Set<number>()
  const includeNearby=(id:number)=>{
    for(let y=Math.max(0,yAt(id)-2);y<=Math.min(rows-1,yAt(id)+2);y++){
      for(let x=Math.max(0,xAt(id)-2);x<=Math.min(columns-1,xAt(id)+2);x++){
        const candidate=idAt(x,y)
        if(world.cells[candidate].vein!==null)nearby.add(candidate)
      }
    }
  }
  includeNearby(soilAt(starterPassage[1]))
  world.cells.forEach((cell,id)=>{if(cell.site!==null)includeNearby(id)})
  for(const id of ore.cells.keys()){
    if(world.veins[world.cells[id].vein!].discovered)nearby.add(id)
  }
  for(const id of nearby){
    const cell=world.cells[id]
    if(cell.vein===null)continue
    const vein=world.veins[cell.vein]
    const center=cellCenter(id)
    const nav=terrain.nearest(center,67,below)??cell.site??undefined
    if(nav===undefined)continue
    const from=terrain.point(nav)
    const span=distance(center,from)
    if(vein.discovered&&span<57&&ore.cells.has(id)){
      patches.push({id,vein,at:center,source:from,kind:'body'})
    }else if(span>0){
      const inset=Math.min(span,27)
      patches.push({id,vein,source:from,at:{x:from.x+(center.x-from.x)*inset/span,y:from.y+(center.y-from.y)*inset/span},kind:'hint'})
    }
  }
  const layout={key,patches}
  layoutCache.set(world,layout)
  return layout
}

export function depositHit(layout:DepositLayout,point:Point,tolerance:number){
  let selected:Vein|undefined
  let closest=Infinity
  for(const patch of layout.patches){
    if(patch.kind!=='body')continue
    const span=distance(point,patch.at)
    const radius=depletionStage(patch.vein)?26:18
    if(span<=radius+tolerance&&span<closest){closest=span;selected=patch.vein}
  }
  return selected
}
