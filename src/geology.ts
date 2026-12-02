import {columns,rows,surface,xAt,yAt,idAt,neighbors,cellSize,origin,ground} from './world.ts'

export type Vein={id:number;ore:number;size:number;initial:number;remaining:number;discovered:boolean;anchor:number}
export const dreamChance=.005

const depositTypes=[
  {size:[11,18],reserve:[1600,3200]}, // Gold
  {size:[17,26],reserve:[700,1500]},  // Iron
  {size:[13,22],reserve:[520,1100]},  // Copper
  {size:[20,32],reserve:[900,1800]},  // Coal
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

export function generateVeins(random:()=>number){
  const membership=new Map<number,number>()
  const veins:Vein[]=[]
  const integer=(min:number,max:number)=>min+Math.floor(random()*(max-min+1))
  const approaches=[
    {ore:1,from:18,to:22,depth:12},
    {ore:3,from:12,to:15,depth:12},
    {ore:2,from:28,to:32,depth:14},
    {ore:0,from:36,to:40,depth:20},
  ]
  const allows=(ore:number,id:number)=>!approaches.some(belt=>belt.ore!==ore&&xAt(id)>=belt.from&&xAt(id)<=belt.to&&yAt(id)<=belt.depth)
  const edges=(id:number)=>neighbors(id).filter(near=>xAt(near)===xAt(id)||yAt(near)===yAt(id))
  const add=(ore:number,x0:number,x1:number,y0:number,y1:number)=>{
    const minimum=ore===0||ore===5?600:ore===2?300:entranceClearance
    const candidates:number[]=[]
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const id=idAt(x,y)
      if(!membership.has(id)&&distanceFromEntrance(id)>=minimum&&allows(ore,id))candidates.push(id)
    }
    if(!candidates.length)return
    const anchor=candidates[integer(0,candidates.length-1)]
    const type=depositTypes[ore]
    const target=type?integer(type.size[0],type.size[1]):2
    const id=veins.length
    const frontier=new Set<number>()
    let size=0
    const grow=(cell:number)=>{
      membership.set(cell,id)
      size++
      for(const near of edges(cell)){
        const width=Math.abs(xAt(near)-xAt(anchor))
        const depth=Math.abs(yAt(near)-yAt(anchor))
        if(membership.has(near)||yAt(near)<=surface+1||distanceFromEntrance(near)<minimum||!allows(ore,near)||Math.hypot(width,depth*1.2)>Math.ceil(Math.sqrt(target)))continue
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
    const initial=type?integer(type.reserve[0],type.reserve[1]):3
    veins.push({id,ore,size,initial,remaining:initial,discovered:false,anchor})
  }
  // Reserve reachable early belts before adding deeper districts.
  add(1,18,22,10,12)
  add(3,12,15,10,12)
  add(2,28,32,12,14)
  add(0,36,40,17,20)
  for(const [ore,x,y] of [[1,25,13],[3,9,17],[3,17,18],[1,29,19],[1,35,25],
                         [2,47,16],[2,56,20],[2,64,24],[0,70,24],[3,44,17],[3,55,25]]){
    add(ore,x-2,x+2,y-1,y+1)
  }
  if(random()<dreamChance)add(5,40,columns-5,26,rows-2)
  return {veins,membership}
}
