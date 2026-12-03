export const fields = ['신체·이동','굴착','광석 채굴','운반','건설','생활·위생','농업·생산','조직·연구']
const names = [
  ['평지 보행','경사 보행','사다리 등반','빈손 보행','적재 보행','지상 보행','얕은 지하 보행','깊은 지하 보행'],
  ['표토 굴착','단단한 지층 굴착','수평 굴착','경사 굴착','수직 굴착','작업 전환','암석 굴착','잔토 회수'],
  ['금 채굴','철 채굴','구리 채굴','석탄 채굴','광맥 개척','광석 선별','깊은 광맥 채굴','얕은 광맥 채굴'],
  ['금 적재','철 적재','구리 적재','석탄 적재','석재 적재','상차 속도','하차 속도','짐 운반'],
  ['창고 증축','숙소 건축','식당 건축','화장실 건축','발전소 건축','제련소 건축','연구소 건축','배관 시공'],
  ['식사 회복','휴식 회복','급수 효율','요리 효율','청소 속도','오수 처리','환기 효율','정수 효율'],
  ['파종 속도','수확 속도','관개 효율','조명 효율','작물 성장','수확량','제련 속도','발전 효율'],
  ['현장 지휘','팀 이동 지원','굴착 지도','채굴 지도','운반 지도','연구 속도','실험 자재 절약','설비 연구'],
]
export const options = names.flat()
// IDs 0–63 are part of old saves. New rolls draw from 12 focused, live abilities.
export const coreOption={
  walk:64,climb:65,loadedWalk:66,dig:67,hardDig:68,mine:69,
  strength:70,haul:71,leadership:72,build:73,smelt:74,facilities:75,
} as const
const coreNames=['걷는 속도','경사·등반 속도','짐 들고 걷기','굴착 속도','단단한 지층 굴착','광석 채굴 속도',
  '힘','운반량','리더십','건설 속도','제련 속도','시설 작업 지휘']
export const coreOptionIds:readonly number[]=Object.values(coreOption)
export const optionName=(id:number)=>options[id]??coreNames[id-64]??'알 수 없는 옵션'
const coreFields=[
  [coreOption.walk,coreOption.climb,coreOption.loadedWalk],
  [coreOption.dig,coreOption.hardDig,coreOption.mine],
  [coreOption.strength,coreOption.haul,coreOption.leadership],
  [coreOption.build,coreOption.smelt,coreOption.facilities],
]
const activePrimary=['지하 개척자','운송의 달인','천재 기술자','천재 지휘관']
export const rarities = [
  {name:'일반', weight:7000, min:0,max:10,color:'#e0e1d8'},
  {name:'레어', weight:2300,min:5,max:20,color:'#78ccf3'},
  {name:'유니크', weight:600,min:15,max:35,color:'#c4a2ff'},
  {name:'전설', weight:99,min:30,max:50,color:'#ffbf72'},
  {name:'신화', weight:1,min:50,max:70,color:'#ff8caa'},
]
export type Perk = {id:number; value:number}
export type Profile = {rarity:number; perks:Perk[]; traits:string[]; slot:number|null; attempts:number; pending:Perk|null}
const primary = ['지하 개척자','운송의 달인','생명의 농부','천재 기술자','천재 지휘관','연구의 천재']
const secondary = ['강인한 걸음','능숙한 손놀림','빈틈없는 적재','침착한 지휘']
const all = options.map((_, id) => id)
const choose = <T>(pool:T[], random:()=>number) => pool[Math.floor(random()*pool.length)]!
function rollPerk(id:number, rarity:number, random:()=>number):Perk {
  const {min,max} = rarities[rarity]!
  return {id,value:min+Math.floor(random()*(max-min+1))}
}
export function recruit(random = Math.random,compact=false):Profile {
  const pool=compact?coreOptionIds:all
  const groups:readonly (readonly number[])[]=compact?coreFields:fields.map((_,index)=>all.slice(index*8,index*8+8))
  let roll = Math.floor(random()*10000)
  const rarity = rarities.findIndex(tier => (roll -= tier.weight) < 0)
  const ids:number[] = []
  const guaranteed = rarity === 4 ? 3 : rarity === 3 ? 2 : 0
  if (guaranteed) {
    const field = groups[Math.floor(random()*groups.length)]
    for (let i=0;i<guaranteed;i++) ids.push(choose(field.filter(id=>!ids.includes(id)),random))
  }
  while (ids.length<5) ids.push(choose(pool.filter(id=>!ids.includes(id)),random))
  const perks = ids.map(id=>rollPerk(id,rarity,random))
  const traits:string[] = []
  if (rarity===4) {
    traits.push(choose(compact?activePrimary:primary,random),choose(secondary,random))
    if (random()<0.5) traits.push(choose(secondary.filter(trait=>!traits.includes(trait)),random))
  }
  return {rarity,perks,traits,slot:null,attempts:0,pending:null}
}
export const trainingResource=4
// Stone storage holds ten; never make a later attempt impossible to afford.
export const trainingCost = (p:Profile) => Math.min(10,2+p.attempts)
export function train(p:Profile, slot:number, inventory:{stock:number[]}, random=Math.random,compact=false) {
  if (!Number.isInteger(slot)||slot<0||slot>=5||p.pending||(p.slot!==null&&p.slot!==slot)||(inventory.stock[trainingResource]??0)<trainingCost(p)) return false
  const available = (compact?coreOptionIds:all).filter(id=>!p.perks.some((perk,index)=>index!==slot&&perk.id===id))
  p.pending=rollPerk(choose(available,random),p.rarity,random)
  inventory.stock[trainingResource]-=trainingCost(p)
  p.slot=slot
  p.attempts++
  return true
}
export function resolveTraining(p:Profile, accept:boolean) {
  if (!p.pending||p.slot===null) return
  if (accept) p.perks[p.slot]=p.pending
  p.pending=null
}
