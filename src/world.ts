import {bonus,recruit,type Profile} from './recruit.ts'

export const columns=86, rows=33, cellSize=36, surface=5
export const idAt=(x:number,y:number)=>y*columns+x
export const xAt=(id:number)=>id%columns
export const yAt=(id:number)=>Math.floor(id/columns)
export const depot=idAt(12,surface)
export const origin=idAt(19,surface)
export const resources=['금','철','구리','석탄','석재']
export const oreColors=[0xffc967,0xaab9cc,0xe58a60,0x8f8dba,0xbf9d82]
export const stockLimit=140
export const prices=[8,4,5,3,1]
type Role='mine'|'haul'
export type Cell={open:boolean; ore:number; reserve:number; pile:number[]; progress:number}
export type Part={id:number;name:string;role:Role;leader:number|null}
export type Team={id:number;name:string;part:number;leader:number|null}
export type Worker={id:number;name:string;team:number|null;profile:Profile;at:number;next:number|null;step:number;load:{type:number;count:number}|null;status:string}
export type Order={id:number;cells:number[];target:string}
export type World={version:1;cells:Cell[];workers:Worker[];parts:Part[];teams:Team[];orders:Order[];stock:number[];coins:number;serial:number;time:number}
const initialNames=['윤서','태오','하린','민재','서진','예린','지후','수아','도윤','유나']
const emptyPile=()=>resources.map(()=>0)
export function createWorld():World {
  const centers=[[23,8,2],[27,10,1],[19,12,3],[33,13,0],[41,18,1],[15,21,0],[55,14,2],[62,22,3],[72,27,0],[8,16,1]]
  const cells=Array.from({length:columns*rows},(_,id)=>{
    const x=xAt(id), y=yAt(id)
    const vein=centers.find(([cx,cy])=>Math.hypot(x-cx,y-cy)<2.35)
    const open=y<=surface || (x===19&&y===surface+1)
    return {open,ore:!open&&vein?vein[2]:-1,reserve:!open&&vein?4+(x*17+y*11)%6:0,pile:emptyPile(),progress:0}
  })
  const world:World={version:1,cells,workers:[],parts:[{id:1,name:'광산파트',role:'mine',leader:null},{id:2,name:'운반파트',role:'haul',leader:null}],teams:[{id:3,name:'굴착팀',part:1,leader:5},{id:4,name:'제1운반팀',part:2,leader:7}],orders:[],stock:[0,0,0,0,0],coins:130,serial:5,time:0}
  for (const team of [3,3,4]) addWorker(world,team)
  return world
}
export function addWorker(world:World,team:number|null) {
  const id=world.serial++
  const name=initialNames[(id-5+initialNames.length)%initialNames.length]
  world.workers.push({id,name:id>14?name+' '+id:name,team,profile:recruit(),at:depot,next:null,step:0,load:null,status:'대기'})
}
export function hire(world:World) {
  if(world.coins<35||world.stock[4]<2) return false
  world.coins-=35
  world.stock[4]-=2
  addWorker(world,null)
  return true
}
export function neighbors(id:number) {
  const x=xAt(id),y=yAt(id)
  const result:number[]=[]
  for(const dy of [0,-1,1]) for(const dx of [0,-1,1]) {
    if((dx||dy)&&x+dx>=0&&x+dx<columns&&y+dy>=surface&&y+dy<rows) result.push(idAt(x+dx,y+dy))
  }
  return result
}
function diagonal(a:number,b:number) {return xAt(a)!==xAt(b)&&yAt(a)!==yAt(b)}
function passable(world:World,a:number,b:number) {
  return world.cells[b].open&&(!diagonal(a,b)||(world.cells[idAt(xAt(a),yAt(b))].open&&world.cells[idAt(xAt(b),yAt(a))].open))
}
export function segment(a:number,b:number) {
  const dx=xAt(b)-xAt(a),dy=yAt(b)-yAt(a)
  const length=Math.max(Math.abs(dx),Math.abs(dy),1)
  const ids:number[]=[]
  let previous=a
  for(let i=1;i<=length;i++){
    const target=idAt(Math.round(xAt(a)+dx*i/length),Math.round(yAt(a)+dy*i/length))
    if(diagonal(previous,target)) ids.push(idAt(xAt(target),yAt(previous)))
    if(previous!==target) ids.push(target)
    previous=target
  }
  return ids
}
export function orderAllowed(world:World,cells:number[]) {
  return cells.length>0 && (world.cells[cells[0]].open||neighbors(cells[0]).some(id=>!diagonal(cells[0],id)&&world.cells[id].open))
}
export function addOrder(world:World,cells:number[],target:string) {
  if(!orderAllowed(world,cells)) return false
  const work=[...new Set(cells)].filter(id=>!world.cells[id].open)
  if(!work.length) return false
  world.orders.push({id:world.serial++,cells:work,target})
  return true
}
export function roleOf(world:World,w:Worker) {
  const team=world.teams.find(t=>t.id===w.team)
  return world.parts.find(p=>p.id===team?.part)?.role
}
function routeMap(world:World,start:number) {
  const via=new Map<number,number>([[start,start]])
  const queue=[start]
  for(let i=0;i<queue.length;i++) for(const next of neighbors(queue[i])) {
    if(!via.has(next)&&passable(world,queue[i],next)) {
      via.set(next,queue[i])
      queue.push(next)
    }
  }
  return {via,queue}
}
function move(w:Worker,target:number,via:Map<number,number>,status:string) {
  let step=target
  if(!via.has(step)){w.status='경로 차단';return false}
  while(via.get(step)!==w.at) step=via.get(step)!
  w.next=step
  w.step=0
  w.status=status
  return true
}
export function tick(world:World,dt:number) {
  world.time+=dt
  const assigned=new Set<number>()
  const maps=new Map<number,ReturnType<typeof routeMap>>()
  const routes=(at:number)=>{
    if(!maps.has(at)) maps.set(at,routeMap(world,at))
    return maps.get(at)!
  }
  let terrainChanged=false
  for(const w of world.workers){
    if(terrainChanged){maps.clear();terrainChanged=false}
    const role=roleOf(world,w)
    if(w.next!==null){
      const ladder=xAt(w.at)===xAt(w.next), slope=diagonal(w.at,w.next), depth=yAt(w.next)
      w.step+=dt*(ladder?2.1:slope?2.8:3.7)*bonus(w.profile,ladder?2:slope?1:0,w.load?4:3,depth===surface?5:depth<15?6:7,w.load?31:-1)*(w.profile.traits.includes('강인한 걸음')?1.12:1)
      if(w.step>=1){w.at=w.next;w.next=null;w.step=0}
      continue
    }
    if(!role&&!w.load){w.status='미배치';continue}
    const {via,queue}=routes(w.at)
    if(role==='haul'||w.load){
      if(w.load){
        if(w.at!==depot){move(w,depot,via,'창고로 운반');continue}
        if(world.stock.reduce((a,b)=>a+b,0)+w.load.count>stockLimit){w.status='창고 부족';continue}
        world.stock[w.load.type]+=w.load.count
        w.load=null
        w.status='하차 완료'
        continue
      }
      const pile=queue.find(id=>world.cells[id].pile.some(n=>n>0))
      if(pile===undefined){w.status='수거할 적치물 없음';continue}
      if(pile!==w.at){move(w,pile,via,'적치장으로 이동');continue}
      const type=world.cells[pile].pile.findIndex(n=>n>0)
      const amount=Math.min(world.cells[pile].pile[type],Math.round(4*bonus(w.profile,24+type,29,30)*(w.profile.traits.includes('운송의 달인')?1.3:1)))
      world.cells[pile].pile[type]-=amount
      w.load={type,count:amount}
      w.status='상차 완료'
      continue
    }
    const orders=world.orders.filter(o=>o.target==='all'||o.target==='w'+w.id||o.target==='t'+w.team)
    const personal=orders.find(o=>o.target==='w'+w.id)
    const order=personal??orders[0]
    if(!order){w.status='굴착 명령 대기';continue}
    const target=order.cells.find(id=>!assigned.has(id)&&(!world.cells[id].open||world.cells[id].reserve>0))
    if(target===undefined){w.status='동료 작업 대기';continue}
    assigned.add(target)
    const cell=world.cells[target]
    const stand=cell.open?target:neighbors(target).filter(id=>!diagonal(id,target)).reduce<number|undefined>((closest,id)=>{
      if(!via.has(id))return closest
      return closest===undefined||queue.indexOf(id)<queue.indexOf(closest)?id:closest
    },undefined)
    if(stand===undefined){w.status='경로 차단 · 입구부터 굴착하세요';continue}
    if(w.at!==stand){move(w,stand,via,'굴착 현장으로 이동');continue}
    const team=world.teams.find(t=>t.id===w.team)
    const captain=world.workers.find(member=>member.id===team?.leader)
    const guided=captain&&Math.abs(xAt(captain.at)-xAt(w.at))+Math.abs(yAt(captain.at)-yAt(w.at))<=2
    const leaderBonus=guided?1.12*bonus(captain.profile,56,cell.open?59:58):1
    const direction=xAt(w.at)===xAt(target)?12:diagonal(w.at,target)?11:10
    const depth=yAt(target)
    w.status=cell.open?'광석 채굴':team?.leader===w.id?'현장 지휘 · 굴착':'굴착 중'
    const skill=cell.open?bonus(w.profile,16+cell.ore,20,21,depth>14?22:23):bonus(w.profile,depth<10?8:9,direction,13,cell.ore>=0?14:-1)
    cell.progress+=dt*skill*leaderBonus*(w.profile.traits.includes('지하 개척자')?1.2:1)*(w.profile.traits.includes('능숙한 손놀림')?1.1:1)
    if(cell.progress<(cell.open?0.27:0.75)) continue
    cell.progress=0
    if(cell.open){cell.reserve--;cell.pile[cell.ore]++;continue}
    cell.open=true
    terrainChanged=true
    if(cell.ore<0) cell.pile[4]=Math.round(1.25*bonus(w.profile,15))
  }
  world.orders=world.orders.filter(o=>o.cells.some(id=>!world.cells[id].open||world.cells[id].reserve>0))
}
