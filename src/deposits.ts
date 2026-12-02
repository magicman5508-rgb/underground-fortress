import {type Vein,depletionStage} from './geology.ts'
import {cellCenter,cellSize,columns,ground,rows,soilAt,terrainFor,idAt,xAt,yAt,starterPassage,type World} from './world.ts'
import {distance,type Point} from './tunnel.ts'
import {gridStep} from './terrain.ts'

export type DepositPatch={id:number;vein:Vein;at:Point;kind:'hint'|'body'}
export type DepositLayout={revision:number;patches:DepositPatch[];faces:Map<number,Point>}

const layoutCache=new WeakMap<World,DepositLayout>()
const directions=Array.from({length:12},(_,i)=>{
  const angle=i*Math.PI/6
  return {x:Math.cos(angle),y:Math.sin(angle)}
})
function safeRock(world:World,p:Point,vein:Vein){
  return p.x>=0&&p.x<columns*cellSize&&p.y>=ground&&p.y<rows*cellSize&&world.cells[soilAt(p)]?.vein===vein.id
}
function faceAt(world:World,vein:Vein,from:Point,center:Point){
  const terrain=terrainFor(world)
  let nearest:Point|undefined
  let best=Infinity
  for(const span of [19,25,32])for(const direction of directions){
    const point={x:from.x+direction.x*span,y:from.y+direction.y*span}
    if(!safeRock(world,point,vein)||terrain.has(point))continue
    // Prefer the nearest rock toward the deposit rather than the open floor.
    const score=span+distance(center,point)*.45
    if(score<best){best=score;nearest=point}
  }
  return nearest??center
}

export function depositLayout(world:World):DepositLayout{
  const terrain=terrainFor(world)
  const previous=layoutCache.get(world)
  if(previous?.revision===terrain.revision)return previous
  const patches:DepositPatch[]=[]
  const faces=new Map<number,Point>()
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
  for(const id of nearby){
    const cell=world.cells[id]
    if(cell.vein===null)continue
    const vein=world.veins[cell.vein]
    const center=cellCenter(id)
    const nav=cell.site??terrain.nearest(center,62,below)
    if(nav===undefined)continue
    const from=terrain.point(nav)
    const span=distance(center,from)
    if(cell.site!==null){
      const face=faceAt(world,vein,from,center)
      faces.set(id,face)
      // Shift the rock body into the intact wall when the cell center was dug through.
      patches.push({id,vein,at:terrain.has(center)?face:center,kind:'body'})
    }else if(vein.discovered&&span<43){
      patches.push({id,vein,at:center,kind:'body'})
    }else if(span>0){
      const inset=Math.min(span,27)
      patches.push({id,vein,at:{x:from.x+(center.x-from.x)*inset/span,y:from.y+(center.y-from.y)*inset/span},kind:'hint'})
    }
  }
  const layout={revision:terrain.revision,patches,faces}
  layoutCache.set(world,layout)
  return layout
}

export const patchScale=[.42,.52,.67,.83,1] as const
export function depositHit(layout:DepositLayout,point:Point,tolerance:number){
  let selected:Vein|undefined
  let closest=Infinity
  for(const patch of layout.patches){
    if(patch.kind!=='body')continue
    const span=distance(point,patch.at)
    const radius=27*patchScale[depletionStage(patch.vein)]
    if(span<=radius+tolerance&&span<closest){closest=span;selected=patch.vein}
  }
  return selected
}
