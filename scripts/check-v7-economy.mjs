import {addRoom,addTunnel,cellCenter,createWorld,idAt,sellResource,setOrderPaused,setOrderTarget,tick,xAt,yAt} from '../src/world.ts'
import {nextTribute,payTribute,setRelic,smelt} from '../src/expedition.ts'
import {buildHousing,drawCards,hireWorkers,housingCapacity,housingFits,housingReady,moveWorkers,teamSize} from '../src/organization.ts'

const seeds=[37,9693843,2654435761]
const prospectors=106,builders=105,haulers=4
const miningTeams=[101,102,103,104]
const [gold,iron,copper,coal]=miningTeams
const joinOrder=[prospectors,coal,coal,haulers,coal,iron,coal,copper,haulers,iron,copper]

function seeded(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/2**32
  }
}

function shaft(world,vein,target){
  // Use the guaranteed districts as a controlled strategy on each generated map.
  const district=world.cells.flatMap((cell,id)=>cell.vein===vein.id?[id]:[])
  const columns=[...new Set(district.map(xAt))]
  const entry=columns.map(x=>{
    const row=Math.min(...district.filter(id=>xAt(id)===x).map(yAt))
    const clear=world.cells.every((cell,id)=>xAt(id)!==x||yAt(id)>=row||cell.vein===null)
    return {x,row,clear}
  }).filter(({clear})=>clear).sort((a,b)=>a.row-b.row||Math.abs(a.x-12)-Math.abs(b.x-12))[0]
  if(!entry)return false
  const face=cellCenter(idAt(entry.x,entry.row))
  return addTunnel(world,[cellCenter(idAt(entry.x,5)),face,{x:face.x,y:face.y+24}],target)
}

function simulate(seed){
  const world=createWorld(seeded(seed))
  for(const [id,job] of [[gold,'gold'],[iron,'iron'],[copper,'copper'],[coal,'coal'],[builders,'mixed'],[prospectors,'dig']]){
    world.teams.push({id,part:1,name:job,job})
  }
  moveWorkers(world,null,3,1)
  moveWorkers(world,3,builders,1)
  const terrace=[]
  for(let y=6;y<=8;y++){
    const [start,end]=y===6?[13,24]:[16,22]
    for(let x=start;x<=end;x++)terrace.push(idAt(x,y))
  }
  addRoom(world,terrace,'t'+builders)
  shaft(world,world.veins[0],'w6')
  shaft(world,world.veins[1],'w8')
  let copperStarted=false,goldStarted=false,movedCopper=false,shiftedFirst=false,shiftedSecond=false
  let firstHousing,firstHire,card
  const paid=[]
  for(let i=0;i<22800&&!world.over;i++){
    tick(world,.05)
    if(i%20!==0)continue
    const due=nextTribute(world),staff=world.workers.length
    const members=team=>teamSize(world,team)
    const soilReserve=Math.max(due.soil+8,32)
    if(world.stock[6]>soilReserve)sellResource(world,6,world.stock[6]-soilReserve)
    for(const [type,reserve] of [[1,staff<10?6:10],[2,8],[0,6],[3,staff<7?15:25]]){
      if(world.stock[type]>reserve&&world.coins<260)sellResource(world,type,world.stock[type]-reserve)
    }
    if(staff<27&&staff+3>=housingCapacity(world)&&world.housing.every(housingReady)){
      const anchor=terrace.find(id=>housingFits(world,id,0))
      if(anchor!==undefined&&world.stock[6]>=(world.tribute===0?38:13))buildHousing(world,anchor,0)
    }
    if(!firstHousing&&housingCapacity(world)>4)firstHousing=Math.round(world.time)
    if(staff<27&&hireWorkers(world,1)){
      firstHire??=Math.round(world.time)
      const expansion=[[haulers,3],[coal,5],[iron,5],[copper,5],[coal,8]]
      const team=joinOrder[staff-4]??expansion.find(([id,goal])=>members(id)<goal)?.[0]??gold
      moveWorkers(world,null,team,1)
    }
    if(!copperStarted&&members(prospectors)>0)copperStarted=shaft(world,world.veins[2],'t'+prospectors)
    if(!movedCopper&&world.veins[2].discovered)movedCopper=moveWorkers(world,prospectors,copper,1)
    if(!goldStarted&&world.time>=215)goldStarted=shaft(world,world.veins[3],'w6')
    for(const order of world.orders.filter(order=>order.kind==='mine')){
      if(miningTeams[world.veins[order.vein].ore]&&order.target!=='all')setOrderTarget(world,order.id,'all')
    }
    for(const relic of world.relics){
      if(relic!==2&&!world.activeRelics.includes(relic))setRelic(world,relic,true)
    }
    if(due.day>=17&&world.ingots[0]+world.stock[0]>=9&&!shiftedFirst){
      for(const order of world.orders.filter(o=>o.kind==='mine'&&world.veins[o.vein].ore===0))setOrderPaused(world,order.id,true)
      shiftedFirst=moveWorkers(world,3,coal,1)
    }
    if(due.day===20&&world.ingots[0]>=5&&world.stock[3]<10&&!shiftedSecond)shiftedSecond=moveWorkers(world,3,coal,1)
    if(paid.at(-1)?.day===20){
      for(let type=0;type<3;type++)if(!world.ingots[type])smelt(world,type,1)
      if(drawCards(world,1,()=>.2)){card=Math.round(world.time);break}
      continue
    }
    const reserve=world.stock[3]<8&&(due.day-1)*60-world.time>=100?5:0
    for(const [type,count] of due.ingots.entries()){
      const units=Math.min(count-world.ingots[type],world.stock[type],world.stock[3]-reserve)
      if(units>0)smelt(world,type,units)
    }
    if(payTribute(world))paid.push({day:due.day,time:Math.round(world.time),workers:staff})
  }
  return {seed,paid,firstHousing,firstHire,card,ingots:world.ingots}
}

const results=seeds.map(simulate)
console.table(results.map(result=>({
  seed:result.seed,
  'housing complete (s)':result.firstHousing,
  'first hire (s)':result.firstHire,
  'tribute days (s)':result.paid.map(({day,time})=>day+' ('+time+')').join(', '),
  'card after day 20 tribute (s)':result.card??'—',
  'remaining gold / iron / copper':result.ingots.join(' / '),
})))
if(!results.every(result=>result.firstHire&&result.paid.some(p=>p.day===17))||!results.some(result=>result.paid.some(p=>p.day===20))){
  process.exitCode=1
}
