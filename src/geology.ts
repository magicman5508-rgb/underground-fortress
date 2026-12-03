import {columns,rows,surface,xAt,yAt,idAt,neighbors,cellSize,origin,ground} from './world.ts'

export type Vein={id:number;ore:number;size:number;initial:number;remaining:number;discovered:boolean;anchor:number}
export const dreamChance=.005

const depositTypes=[
  {size:[2,4]}, // Gold
  {size:[3,5]},  // Iron
  {size:[3,4]},  // Copper
  {size:[4,6]},  // Coal
]
export function depletionStage(vein:Vein){
  if(vein.remaining<=0)return 0
  const fraction=vein.remaining/vein.initial
  return fraction>=.75?4:fraction>=.5?3:fraction>=.25?2:1
}

export const entranceClearance=150
export function distanceFromEntrance(tile:number){
  const dx=Math.max(0,Math.abs(xAt(tile)-xAt(origin))*cellSize-cellSize/2)
  const dy=Math.max(0,yAt(tile)*cellSize-ground)
  return Math.hypot(dx,dy)
}

// Keep two full coarse cells free of ore for each guaranteed vertical route.
// A tunnel footprint is 38px wide, leaving room to draw inside a 72px strip.
export const bypassColumns=[23,33,42,52,61,72] as const
const bypasses=new Set<number>(bypassColumns.flatMap(x=>[x,x+1]))

export type OreDensity=false|true|'scarce'
export function generateVeins(random:()=>number,sparse:OreDensity=false){
  const membership=new Map<number,number>()
  const veins:Vein[]=[]
  const integer=(min:number,max:number)=>min+Math.floor(random()*(max-min+1))
  const approaches=[
    {ore:1,from:18,to:22,depth:12},
    {ore:3,from:12,to:15,depth:12},
    {ore:2,from:28,to:32,depth:14},
    {ore:0,from:36,to:40,depth:20},
  ]
  const allows=(ore:number,id:number)=>!bypasses.has(xAt(id))&&!approaches.some(belt=>belt.ore!==ore&&xAt(id)>=belt.from&&xAt(id)<=belt.to&&yAt(id)<=belt.depth)
  const edges=(id:number)=>neighbors(id).filter(near=>xAt(near)===xAt(id)||yAt(near)===yAt(id))
  const add=(ore:number,x0:number,x1:number,y0:number,y1:number)=>{
    const minimum=ore===0||ore===5?600:ore===2?300:entranceClearance
    const id=veins.length
    const clear=(cell:number)=>!membership.has(cell)&&!neighbors(cell).some(near=>{
      const vein=membership.get(near)
      return vein!==undefined&&vein!==id
    })
    const candidates:number[]=[]
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const cell=idAt(x,y)
      if(clear(cell)&&distanceFromEntrance(cell)>=minimum&&allows(ore,cell))candidates.push(cell)
    }
    if(!candidates.length)return
    const anchor=candidates[integer(0,candidates.length-1)]
    const type=depositTypes[ore]
    const target=type?integer(type.size[0],type.size[1]):2
    const frontier=new Set<number>()
    let size=0
    const grow=(cell:number)=>{
      membership.set(cell,id)
      size++
      for(const near of edges(cell)){
        const width=Math.abs(xAt(near)-xAt(anchor))
        const depth=Math.abs(yAt(near)-yAt(anchor))
        if(!clear(near)||yAt(near)<=surface+1||distanceFromEntrance(near)<minimum||!allows(ore,near)||Math.hypot(width,depth*1.2)>Math.ceil(Math.sqrt(target)))continue
        frontier.add(near)
      }
    }
    grow(anchor)
    while(size<target&&frontier.size){
      // Prefer filling pockets that touch multiple parts of the same vein.
      const weighted=[...frontier].map(cell=>({cell,weight:edges(cell).filter(near=>membership.get(near)===id).length**2}))
      let roll=random()*weighted.reduce((sum,item)=>sum+item.weight,0)
      const next=weighted.find(item=>(roll-=item.weight)<0)!.cell
      frontier.delete(next)
      grow(next)
    }
    veins.push({id,ore,size,initial:0,remaining:0,discovered:false,anchor})
  }
  // Reserve reachable early belts before adding deeper districts.
  add(1,18,22,10,12)
  add(3,12,15,10,12)
  add(2,28,32,12,14)
  add(0,36,40,17,20)
  const surveyCount=veins.length
  for(const [ore,x,y] of [[1,25,13],[3,9,17],[3,17,18],[1,29,19],[1,35,25],
                         [2,47,16],[2,56,20],[2,64,24],[0,70,24],[3,44,17],[3,55,25]]){
    add(ore,x-2,x+2,y-1,y+1)
  }
  if(random()<dreamChance)add(5,40,columns-5,26,rows-2)
  // Redistribute the bulk of the old deposits into separate clumps. Keep the
  // four starting survey sites above these so early progression still has nearby ore.
  const fields=[
    {ore:3,left:2,right:21,top:10,count:22},
    {ore:1,left:15,right:46,top:15,count:17},
    {ore:2,left:35,right:columns-3,top:14,count:16},
    {ore:0,left:41,right:columns-3,top:21,count:8},
  ]
  for(const {ore,left,right,top,count} of fields){
    for(let i=0;i<count;i++){
      const size=veins.length
      add(ore,left,right,top,rows-2)
      if(veins.length===size)break
    }
  }
  return sparse?thinVeins(veins,membership,surveyCount,sparse==='scarce'):{veins,membership}
}

function thinVeins(veins:Vein[],membership:Map<number,number>,surveyCount:number,scarce:boolean){
  // Keep the starting survey belts and any rare vein in precisely the same
  // place. Thin each common ore independently so the useful variety survives.
  const keep=new Set(veins.filter(vein=>vein.id<surveyCount||vein.ore===5).map(vein=>vein.id))
  const distanceSquared=(a:Vein,b:Vein)=>(xAt(a.anchor)-xAt(b.anchor))**2+(yAt(a.anchor)-yAt(b.anchor))**2
  for(let ore=0;ore<depositTypes.length;ore++){
    const district=veins.filter(vein=>vein.ore===ore)
    const protectedVeins=district.filter(vein=>keep.has(vein.id))
    const candidates=district.filter(vein=>!keep.has(vein.id)).map(vein=>({
      vein,nearest:Math.min(...protectedVeins.map(saved=>distanceSquared(vein,saved))),
    }))
    // Coal was particularly crowded near the entrance. Keep its surveyed
    // seam but spread the remaining pockets instead of forming nearby clusters.
    const cap=Math.ceil(district.length*(scarce?[.31,.28,.29,.21][ore]:.63))
    // Preserve broad geographic coverage instead of just dropping the last
    // generated fields. This removes entire deposits without changing shape.
    for(let count=protectedVeins.length;count<cap&&candidates.length;count++){
      let best=0
      for(let i=1;i<candidates.length;i++)if(candidates[i].nearest>candidates[best].nearest)best=i
      const [{vein}]=candidates.splice(best,1)
      keep.add(vein.id)
      for(const candidate of candidates)candidate.nearest=Math.min(candidate.nearest,distanceSquared(candidate.vein,vein))
    }
  }
  const retained=veins.filter(vein=>keep.has(vein.id))
  const index=new Map(retained.map((vein,id)=>[vein.id,id]))
  const keptCells=new Map<number,number>()
  for(const [cell,oldId] of membership){
    const id=index.get(oldId)
    if(id!==undefined)keptCells.set(cell,id)
  }
  return {veins:retained.map((vein,id)=>({...vein,id})),membership:keptCells}
}
