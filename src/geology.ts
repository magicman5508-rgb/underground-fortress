import {columns,rows,surface,xAt,yAt,idAt,neighbors} from './world.ts'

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

export function generateVeins(random:()=>number){
  const membership=new Map<number,number>()
  const veins:Vein[]=[]
  const integer=(min:number,max:number)=>min+Math.floor(random()*(max-min+1))
  const edges=(id:number)=>neighbors(id).filter(near=>xAt(near)===xAt(id)||yAt(near)===yAt(id))
  const add=(ore:number,x0:number,x1:number,y0:number,y1:number)=>{
    const candidates:number[]=[]
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const id=idAt(x,y)
      if(!membership.has(id))candidates.push(id)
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
        if(membership.has(near)||yAt(near)<=surface+1||Math.hypot(width,depth*1.2)>Math.ceil(Math.sqrt(target)))continue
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
  // Fixed survey belts keep the early tribute routes feasible across seeds.
  add(1,20,23,8,9)
  add(3,12,15,9,11)
  add(2,27,31,10,12)
  add(0,35,41,14,17)
  // Deeper seams occur in districts: coal in the west, iron in the center,
  // copper in the east. Each entry grows into its own finite shared deposit.
  for(const [ore,x,y] of [[3,8,16],[3,14,20],[3,20,23],[1,23,17],[1,30,22],[1,37,26],
                         [2,52,14],[2,58,19],[2,64,23],[0,72,26]]){
    add(ore,x-2,x+2,y-1,y+1)
  }
  if(random()<dreamChance)add(5,40,columns-5,26,rows-2)
  return {veins,membership}
}
