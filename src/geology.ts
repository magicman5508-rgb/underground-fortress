import {columns,rows,surface,xAt,yAt,idAt,neighbors} from './world.ts'

export type Vein={id:number;ore:number;size:number;initial:number;remaining:number;discovered:boolean;anchor:number}
export const dreamChance=.005

// Each growth step joins an existing tile by a shared edge. Tapered
// footprints and randomized frontier selection keep seams irregular.
export function generateVeins(random:()=>number){
  const membership=new Map<number,number>()
  const veins:Vein[]=[]
  const integer=(min:number,max:number)=>min+Math.floor(random()*(max-min+1))
  const add=(ore:number,x0:number,x1:number,y0:number,y1:number,minSize:number,maxSize:number)=>{
    const candidates:number[]=[]
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const id=idAt(x,y)
      if(!membership.has(id))candidates.push(id)
    }
    if(!candidates.length)return
    const anchor=candidates[integer(0,candidates.length-1)]
    const target=integer(minSize,maxSize)
    const id=veins.length
    const frontier=new Set<number>()
    let size=0
    const grow=(cell:number)=>{
      membership.set(cell,id)
      size++
      for(const near of neighbors(cell)){
        if(membership.has(near)||yAt(near)<=surface+1||Math.abs(xAt(near)-xAt(anchor))+Math.abs(yAt(near)-yAt(anchor))>Math.ceil(Math.sqrt(target)))continue
        if(xAt(cell)===xAt(near)||yAt(cell)===yAt(near))frontier.add(near)
      }
    }
    grow(anchor)
    while(size<target&&frontier.size){
      const tiles=[...frontier]
      const next=tiles[integer(0,tiles.length-1)]
      frontier.delete(next)
      grow(next)
    }
    const initial=ore===5?3:ore===0?integer(1200,2600):integer(360,950)
    veins.push({id,ore,size,initial,remaining:initial,discovered:false,anchor})
  }
  add(1,20,23,8,9,12,17)
  add(3,12,15,9,11,12,19)
  add(2,27,31,10,12,14,22)
  add(0,35,41,14,17,25,38)
  for(const [ore,x,y] of [[1,9,18],[2,17,19],[3,27,19],[2,47,12],[1,51,18],[3,60,22],[0,71,24],[1,78,26],[2,65,27]]){
    add(ore,x-2,x+2,y-1,y+1,ore===0?26:12,ore===0?42:23)
  }
  if(random()<dreamChance)add(5,40,columns-5,26,rows-2,1,2)
  return {veins,membership}
}
