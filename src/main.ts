/// <reference types="vite/client" />
import Phaser from 'phaser'
import {MineMap,type Mode} from './map.ts'
import {addBoreOrder,addMineOrder,addRoom,addTunnel,cancelOrder,isDigOrder,setOrderPaused,columns,rows,createWorld,hire,miningSite,roomAllowed,tunnelAllowed,prices,resources,roleOf,soilResource,storageCaps,stockLimit,tick,xAt,yAt,surface,type World} from './world.ts'
import {options,rarities,recommendation,resolveTraining,train,trainingCost} from './recruit.ts'
import {buildAltar,craft,currentDay,dayLength,equip,equipmentOptions,hasRelic,ingotNames,legacyKey,materials,nextTribute,payTribute,relics,resurrect,setRelic,smelt,snapshot,timeRemaining,type Legacy,type Pickaxe} from './expedition.ts'
import {backupKey,v5SaveKey,previousSaveKey,readBackup,readGame,writeRound} from './save.ts'
import './style.css'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const bestKey='underground-fortress-best-v2'
function stored<T>(id:string):T|null{
  try{return JSON.parse(localStorage.getItem(id)??'null') as T|null}
  catch{return null}
}
const startup=readGame(localStorage)
let world=startup.world??createWorld()
let legacy=stored<Legacy>(legacyKey)
let best=stored<number>(bestKey)??0
function remember(entry:Legacy){
  try{localStorage.setItem(legacyKey,JSON.stringify(entry));legacy=entry;return true}
  catch{return false}
}
let speed=1, paused=false, notice=0
let selectedDeposit:number|null=null
let selected:number|undefined=world.workers[0]?.id
const panel=el<HTMLDialogElement>('panel')
const body=el('panel-body')
const message=(text:string)=>{
  el('message').textContent=text
  clearTimeout(notice)
  notice=window.setTimeout(()=>{el('message').textContent=''},4400)
}
function persist(show=false){
  const format=el('save-format')
  if(startup.protect){
    format.textContent='기존 저장 보호 중'
    if(show)message('기존 저장 보호를 위해 이 회차는 저장할 수 없습니다.')
    return false
  }
  best=Math.max(best,Math.floor(world.time))
  try{writeRound(localStorage,world)}
  catch{
    format.textContent='저장 실패'
    if(show)message('브라우저 저장 공간을 사용할 수 없습니다.')
    return false
  }
  format.textContent='저장 형식 v'+world.version
  try{localStorage.setItem(bestKey,JSON.stringify(best))}catch{/* The current run is already saved. */}
  if(show)message('이 브라우저에 저장했습니다.')
  return true
}
window.addEventListener('fortress:before-update',event=>{if(!persist())event.preventDefault()})
const scene=new MineMap(()=>world,()=>{
  const show=scene.hasDraft
  if(show&&el('confirm').hidden){
    const select=el<HTMLSelectElement>('target')
    select.replaceChildren(new Option('모든 광산팀','all'))
    for(const team of world.teams.filter(t=>world.parts.some(p=>p.id===t.part&&p.role==='mine'))) select.add(new Option(team.name,'t'+team.id))
    for(const worker of world.workers.filter(w=>roleOf(world,w)==='mine'))select.add(new Option(worker.name+' · 개인','w'+worker.id))
  }
  el('confirm').hidden=!show
},selectDeposit)
new Phaser.Game({type:Phaser.AUTO,parent:'canvas',scene,scale:{mode:Phaser.Scale.RESIZE},render:{antialias:true,pixelArt:false},backgroundColor:'#9bb5bd',audio:{noAudio:true}})
for(const mode of ['pan','dig','room'] as Mode[]) el(mode).onclick=()=>{
  scene.mode=mode;scene.clearDraft()
  if(mode!=='pan')selectDeposit(null)
  for(const name of ['pan','dig','room'])el(name).classList.toggle('active',mode===name)
  if(mode!=='pan')message(mode==='dig'?'열린 곳에서 시작해 터널을 그리세요.':'열린 곳과 맞닿게 직사각형을 그리세요.')
}
el('plus').onclick=()=>scene.zoom(.24)
el('minus').onclick=()=>scene.zoom(-.2)
el('cancel').onclick=()=>scene.clearDraft()
el('apply').onclick=()=>{
  const target=el<HTMLSelectElement>('target').value
  if(scene.mode==='room'){
    if(!roomAllowed(world,scene.roomDraft)){message('열린 통로에 맞닿게 방을 그리세요.');return}
    if(!addRoom(world,scene.roomDraft,target)){message('굴착할 공간을 포함하세요.');return}
  }else{
    if(!tunnelAllowed(world,scene.draft)){message('지표면이나 열린 터널에서 선을 시작하세요.');return}
    if(!addTunnel(world,scene.draft,target)){message('손가락으로 터널 경로를 조금 더 길게 그리세요.');return}
  }
  scene.clearDraft()
  persist()
  message('굴착 명령을 등록했습니다.')
}
el('pause').onclick=()=>{
  paused=!paused
  el('pause').textContent=paused?'▶':'Ⅱ'
  el('pause').setAttribute('aria-label',paused?'게임 계속':'일시정지')
}
el('speed').onclick=()=>{
  speed=speed===1?2:speed===2?4:1
  el('speed').textContent=speed+'×'
}
function make<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,className?:string){
  const node=document.createElement(tag)
  if(text!==undefined)node.textContent=text
  if(className)node.className=className
  return node
}
function button(text:string,action:()=>void,kind?:string) {
  const b=make('button',text,kind)
  b.onclick=action
  return b
}
function show(title:string){
  el('panel-title').textContent=title
  el('close').hidden=world.over
  body.replaceChildren()
  if(!panel.open)panel.showModal()
}
function commit(render:()=>void){persist();hud();render()}
function feedback(text:string){
  let status=body.querySelector('[role=status]')
  if(!status){status=make('p');status.setAttribute('role','status');body.prepend(status)}
  status.textContent=text
}
function pickTitle(p:Pickaxe){return materials[p.material].name+' 곡괭이 · '+rarities[p.rarity].name}
function pickDetail(p:Pickaxe){return p.perks.map(perk=>equipmentOptions[perk.id]+' +'+perk.value+'%').join(' · ')}

function rename(current:string){
  return window.prompt('이름을 입력하세요.',current)?.trim().slice(0,24)
}
function org(){
  show('조직')
  const layout=make('div',undefined,'org-grid')
  const tree=make('section',undefined,'stack')
  const detail=make('section',undefined,'stack')
  body.append(layout);layout.append(tree,detail)
  tree.append(make('h3','총괄 리더 · 플레이어'))
  const tools=make('div',undefined,'row')
  for(const [label,role] of [['광산 파트','mine'],['운반 파트','haul']] as const)tools.append(button('+ '+label,()=>{
    const name=rename(label)
    if(name){world.parts.push({id:world.serial++,name,role,leader:null});commit(org)}
  }))
  tree.append(tools)
  for(const part of world.parts){
    const block=make('div',undefined,'group')
    block.append(make('strong',part.name+' · '+(part.role==='mine'?'광산':'운반')))
    const leader=world.workers.find(w=>w.id===part.leader)
    block.append(make('small','파트장 '+(leader?.name??'미임명')))
    const actions=make('div',undefined,'row')
    actions.append(button('이름',()=>{const name=rename(part.name);if(name){part.name=name;commit(org)}}),
      button('+ 팀',()=>{const name=rename('새 팀');if(name){world.teams.push({id:world.serial++,name,part:part.id,leader:null});commit(org)}}),
      button('삭제',()=>{
        if(!confirm(part.name+'과 소속 팀을 삭제할까요?'))return
        for(const team of world.teams.filter(t=>t.part===part.id))removeTeam(team.id)
        world.parts=world.parts.filter(p=>p.id!==part.id);commit(org)
      }))
    block.append(actions)
    for(const team of world.teams.filter(t=>t.part===part.id)){
      const row=make('div',undefined,'row team')
      const members=world.workers.filter(w=>w.team===team.id)
      row.append(make('span',team.name+' · '+members.length+'명'+(team.leader?' · 팀장 '+members.find(w=>w.id===team.leader)?.name:'')),
        button('이름',()=>{const name=rename(team.name);if(name){team.name=name;commit(org)}}),
        button('삭제',()=>{if(confirm(team.name+'을 삭제할까요?')){removeTeam(team.id);commit(org)}}))
      block.append(row)
    }
    tree.append(block)
  }
  const canHire=button('인부 모집 · 35 G + 석재 2',()=>{
    if(!hire(world)){feedback('모집에 35 G와 석재 2개가 필요합니다.');return}
    selected=world.workers.at(-1)?.id;commit(org)
  },'primary')
  tree.append(canHire)
  const list=make('div',undefined,'row roster')
  for(const w of world.workers)list.append(button(w.name,()=>{selected=w.id;org()},w.id===selected?'active':undefined))
  detail.append(list)
  const w=world.workers.find(w=>w.id===selected)
  if(!w)return
  const profile=w.profile
  const tier=rarities[profile.rarity]
  const title=make('h3',w.name+' · '+tier.name);title.style.color=tier.color;detail.append(title)
  detail.append(make('small','추천 직무 · '+recommendation(profile)))
  detail.append(make('small','현재 작업 · '+w.status))
  const placement=make('select')
  placement.setAttribute('aria-label','소속 팀')
  placement.add(new Option('미배치',''))
  for(const team of world.teams)placement.add(new Option(team.name,String(team.id)))
  placement.value=w.team===null?'':String(w.team)
  placement.onchange=()=>{
    for(const team of world.teams)if(team.leader===w.id)team.leader=null
    for(const part of world.parts)if(part.leader===w.id)part.leader=null
    w.team=placement.value?Number(placement.value):null
    commit(org)
  }
  const appointments=make('div',undefined,'row')
  appointments.append(placement)
  const team=world.teams.find(t=>t.id===w.team)
  const part=world.parts.find(p=>p.id===team?.part)
  if(team&&part)appointments.append(
    button(team.leader===w.id?'팀장 해제':'팀장 임명',()=>{team.leader=team.leader===w.id?null:w.id;commit(org)}),
    button(part.leader===w.id?'파트장 해제':'파트장 임명',()=>{part.leader=part.leader===w.id?null:w.id;commit(org)}))
  detail.append(appointments)
  const toolsList=make('select')
  toolsList.setAttribute('aria-label','곡괭이 장착')
  toolsList.add(new Option('기본 곡괭이',''))
  for(const pick of world.pickaxes.filter(p=>!world.workers.some(other=>other!==w&&other.pickaxe===p.id))){
    toolsList.add(new Option(pickTitle(pick)+' · #'+pick.id,String(pick.id)))
  }
  toolsList.value=w.pickaxe===null?'':String(w.pickaxe)
  toolsList.onchange=()=>{if(equip(world,w,toolsList.value?Number(toolsList.value):null))commit(org)}
  detail.append(toolsList)
  const equipped=world.pickaxes.find(p=>p.id===w.pickaxe)
  if(equipped)detail.append(make('small',pickDetail(equipped)))
  for(const trait of profile.traits)detail.append(make('div',trait,'trait'))
  profile.perks.forEach((perk,index)=>{
    const row=make('div',undefined,'perk')
    row.append(make('span',options[perk.id]),make('strong','+'+perk.value+'%'))
    if(profile.slot===null||profile.slot===index){
      const action=button('재훈련 '+trainingCost(profile)+' G',()=>{
        if(profile.slot===null&&!confirm('이 옵션을 유일한 재훈련 슬롯으로 지정할까요?'))return
        const previous={slot:profile.slot,attempts:profile.attempts,coins:world.coins}
        if(!train(profile,index,world)){feedback('재훈련 결과를 처리하거나 자금을 확보하세요.');return}
        if(w.legacy&&!remember(snapshot(w))){
          profile.pending=null
          profile.slot=previous.slot
          profile.attempts=previous.attempts
          world.coins=previous.coins
          feedback('계승 명부를 저장할 수 없어 재훈련 비용을 돌려드렸습니다.')
          return
        }
        commit(org)
      })
      action.disabled=!!profile.pending
      row.append(action)
    }
    detail.append(row)
  })
  if(profile.pending){
    const pending=make('div',undefined,'group')
    pending.append(make('p','새 옵션 · '+options[profile.pending.id]+' +'+profile.pending.value+'%'))
    const actions=make('div',undefined,'row')
    for(const [label,accept] of [['기존 유지',false],['새 옵션 수락',true]] as const)
      actions.append(button(label,()=>{
        const previous=structuredClone(profile)
        resolveTraining(profile,accept)
        if(w.legacy&&!remember(snapshot(w))){
          Object.assign(profile,previous)
          feedback('계승 명부를 저장할 수 없습니다. 다시 시도하세요.')
          return
        }
        commit(org)
      },accept?'primary':undefined))
    pending.append(actions);detail.append(pending)
  }
}
function removeTeam(id:number){
  const team=world.teams.find(t=>t.id===id)
  const part=world.parts.find(p=>p.id===team?.part)
  for(const worker of world.workers.filter(w=>w.team===id)){
    if(part?.leader===worker.id)part.leader=null
    worker.team=null
  }
  world.teams=world.teams.filter(t=>t.id!==id)
  for(const order of world.orders.filter(o=>o.target==='t'+id))cancelOrder(world,order.id)
}
function market(){
  show('창고')
  body.append(make('p',world.stock.reduce((a,b)=>a+b,0)+' / '+stockLimit+' · 보유 자금 '+world.coins+' G'))
  for(let i=0;i<resources.length;i++){
    const row=make('div',undefined,'perk')
    const sell=(count:number)=>{world.stock[i]-=count;world.coins+=count*prices[i];commit(market)}
    if(!prices[i]){row.append(make('span',resources[i]+' '+world.stock[i]+' / '+storageCaps[i]));body.append(row);continue}
    const one=button('1개 판매 · '+prices[i]+' G',()=>sell(1))
    const all=button('전량 판매',()=>sell(world.stock[i]))
    one.disabled=all.disabled=world.stock[i]<=0
    row.append(make('span',resources[i]+' '+world.stock[i]+' / '+storageCaps[i]),one,all);body.append(row)
  }
}
function forge(){
  show('제련소와 대장간')
  body.append(make('p','기본 제련소 · 광석 1개 + 석탄 1개 → 주괴 1개'))
  body.append(make('small','보유 석탄 '+world.stock[3]+'개'))
  for(const [i,name] of ingotNames.entries()){
    const row=make('div',undefined,'perk')
    const process=(count:number)=>{
      if(!smelt(world,i,count)){feedback('창고에 광석과 석탄이 충분해야 합니다.');return}
      commit(forge)
    }
    row.append(make('span',name+' '+world.ingots[i]+' · 광석 '+world.stock[i]),
      button('1개 제련',()=>process(1)),button('5개 제련',()=>process(5)))
    body.append(row)
  }
  body.append(make('h3','곡괭이 제작'))
  for(const [index,material] of materials.entries()){
    const label=material.ore<3?ingotNames[material.ore]:resources[material.ore]
    const row=make('div',undefined,'perk')
    row.append(make('span',material.name+' · 굴착·채굴 기본 '+Math.round((material.power-1)*100)+'%'),
      button(label+' '+material.cost+' + '+material.coins+' G',()=>{
        if(!craft(world,index)){feedback('제작 재료와 자금이 부족합니다.');return}
        commit(forge)
      }))
    body.append(row)
  }
  for(const pick of world.pickaxes){
    const worker=world.workers.find(w=>w.pickaxe===pick.id)
    body.append(make('small',pickTitle(pick)+' · '+pickDetail(pick)+' · '+(worker?.name??'미장착')))
  }
}
const formatTime=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
function legacyCard(entry:Legacy){
  const card=make('div',undefined,'group')
  card.append(make('strong',entry.name+' · '+rarities[entry.profile.rarity].name))
  card.append(make('small',entry.profile.perks.map(perk=>options[perk.id]+' +'+perk.value+'%').join(' · ')))
  if(entry.profile.traits.length)card.append(make('small',entry.profile.traits.join(' · ')))
  card.append(make('small','재훈련 '+entry.profile.attempts+'회'+(entry.profile.slot===null?'':' · 슬롯 '+(entry.profile.slot+1))))
  return card
}
function tributeText(due:ReturnType<typeof nextTribute>){
  return [due.soil?'흙 '+due.soil+'개':'',...due.ingots.map((count,i)=>count?ingotNames[i]+' '+count+'개':'')].filter(Boolean).join(' + ')
}
function expedition(){
  show('드래곤 공물과 탐사')
  const due=nextTribute(world)
  const row=make('div',undefined,'row')
  const required=tributeText(due)
  body.append(make('p',due.day+'일 차 공물 · '+required))
  body.append(make('small','보유 · 흙 '+world.stock[soilResource]+' · '+ingotNames.map((name,i)=>name+' '+world.ingots[i]).join(' · ')))
  row.append(button('공물 납부',()=>{
    if(!payTribute(world)){feedback('창고의 흙 또는 제련한 주괴가 부족합니다.');return}
    commit(expedition);feedback('공물을 납부했습니다.')
  },'primary'))
  row.append(button('새로고침',expedition))
  body.append(row,make('small','1배속에서 하루는 60초입니다. 기한이 되기 전에 공물을 납부하세요.'))
  body.append(make('h3','탐사 기록'))
  body.append(make('small','입구 주변 150px는 흙 지대입니다. 철은 입구 아래, 석탄은 왼쪽 아래, 구리와 금은 더 오른쪽 깊은 지층을 탐사하세요.'))
  if(hasRelic(world,2)){
    for(const vein of world.veins.filter(v=>!v.discovered&&v.ore!==5&&yAt(v.anchor)>=17)){
      const horizontal=xAt(vein.anchor)-19
      body.append(make('small','나침반 · '+resources[vein.ore]+' · 입구 '+(horizontal<0?'왼쪽':'오른쪽')+' 약 '+Math.max(5,Math.round(Math.abs(horizontal)/5)*5)+'칸 · 깊은 지층'))
    }
  }
  for(const vein of world.veins.filter(v=>v.discovered)){
    const horizontal=xAt(vein.anchor)-19
    body.append(make('div',resources[vein.ore]+' #'+(vein.id+1)+' · '+Math.abs(horizontal)+'칸 '+(horizontal<0?'왼쪽':'오른쪽')+' / 깊이 '+(yAt(vein.anchor)-surface)+'칸 · '+vein.size+'구획 · 매장 '+vein.remaining+' / '+vein.initial))
  }
  body.append(make('h3','부활 제단'))
  body.append(legacy?legacyCard(legacy):make('small','계승 명부는 회차가 끝날 때 한 명을 등록할 수 있습니다.'))
  const altar=button('제단 건설 · 석재 6 + 철괴 2',()=>{
    if(buildAltar(world)){commit(expedition);return}
    feedback('제단 건설 자재가 부족합니다.')
  })
  const revive=button('부활 · 구리괴 1 + 20 G',()=>{
    if(resurrect(world,legacy)){commit(expedition);return}
    feedback('계승 인부와 제단, 구리괴 1개, 20 G가 필요합니다.')
  })
  altar.disabled=world.altar
  revive.disabled=!legacy||!world.altar||world.revived
  const actions=make('div',undefined,'row')
  actions.append(altar,revive)
  if(world.revived)actions.append(make('small','이번 회차 부활 완료'))
  body.append(actions)
  if(world.relics.length)body.append(make('h3','유물 · '+world.activeRelics.length+' / 3 활성'))
  for(const id of world.relics){
    const relic=relics[id]
    const active=hasRelic(world,id)
    const row=make('div',undefined,'perk')
    row.append(make('span',relic.name+' · '+relic.description),
      button(active?'비활성화':'활성화',()=>{
        if(setRelic(world,id,!active))commit(expedition)
        else feedback('유물은 최대 3개까지 활성화할 수 있습니다.')
      }))
    body.append(row)
  }
}
const oreNames=['금광맥','철광맥','구리광맥','석탄 광맥','석재','꿈의 광물 광맥']
let workSignature=''
const workState=()=>world.orders.map(o=>[o.id,Boolean(o.paused),isDigOrder(o)&&Boolean(o.waiting)].join('/')).join('|')
function workOrders(){
  show('작업 명령')
  workSignature=workState()
  if(!world.orders.length){body.append(make('p','등록된 작업 명령이 없습니다.'));return}
  for(const order of world.orders){
    const tunnel=world.tunnels.find(t=>t.id===order.id)
    const dig=isDigOrder(order)?order:null
    const bore=dig?world.orders.find(o=>o.kind==='bore'&&o.digId===dig.id):undefined
    const label=order.kind==='mine'?'지속 채굴 · '+oreNames[world.veins[order.vein].ore]:
      order.kind==='bore'?'관통 채굴 · 명령 #'+order.digId:
      tunnel?'터널 · '+Math.floor(100*tunnel.opened/tunnel.path.at(-1)!.distance)+'%':
      '방 · '+order.cells.filter(id=>world.cells[id].room).length+' / '+order.cells.length
    const line=make('div',undefined,'group')
    line.append(make('strong','#'+order.id+' · '+label))
    if(dig?.waiting)line.append(make('small',bore&&!bore.paused?'광맥으로 굴착 중단 · 관통 작업 연결됨':'광맥으로 굴착 중단 · 관통 대기'))
    if(order.paused)line.append(make('small','일시정지됨'))
    const actions=make('div',undefined,'row')
    if(dig?.waiting&&!bore)actions.append(button('관통 채굴',()=>{
      if(confirm('이 경로와 부딪히는 각 광석 구획의 잔량을 모두 채굴해야 통과할 수 있습니다. 관통 채굴을 시작할까요?')&&addBoreOrder(world,order.id)){
        commit(workOrders)
      }
    },'primary'))
    actions.append(button(order.paused?'재개':'일시정지',()=>{
      if(setOrderPaused(world,order.id,!order.paused))commit(workOrders)
    }),button('취소',()=>{
      if(cancelOrder(world,order.id))commit(workOrders)
    }))
    line.append(actions)
    body.append(line)
  }
}

function gameOver(candidate?:number){
  show('게임오버 · 드래곤 공물 미납')
  body.append(make('p',currentDay(world)+'일 차에 마감되었습니다. · 최고 생존 '+formatTime(best)))
  body.append(make('h3','영구 계승 명부'))
  body.append(legacy?legacyCard(legacy):make('small','등록된 인부가 없습니다.'))
  const candidates=make('select')
  candidates.setAttribute('aria-label','계승 후보')
  candidates.add(new Option('후보를 선택하세요',''))
  for(const w of world.workers)candidates.add(new Option(w.name+' · '+rarities[w.profile.rarity].name,String(w.id)))
  candidates.value=candidate===undefined?'':String(candidate)
  candidates.onchange=()=>gameOver(candidates.value?Number(candidates.value):undefined)
  body.append(candidates)
  const worker=world.workers.find(w=>w.id===candidate)
  if(worker){
    const entry=snapshot(worker)
    body.append(legacyCard(entry),button(legacy?'기존 인부를 교체':'이 인부를 계승',()=>{
      if(legacy&&!confirm('기존 명부 인부 '+legacy.name+'의 기록이 영구 소멸합니다. 교체할까요?'))return
      if(!remember(entry)){feedback('계승 명부를 저장할 수 없습니다.');return}
      gameOver();feedback('계승 인부를 저장했습니다.')
    }))
  }
  body.append(button(legacy?'등록 인부를 유지하고 새 회차 시작':'새 회차 시작',startNewRound,'primary'))
}

function backupCurrent(){
  if(startup.protect){feedback('기존 회차 저장을 읽을 수 없어 백업을 중단했습니다.');return false}
  try{
    if(localStorage.getItem(backupKey)!==null&&!confirm('이전에 만든 회차 백업을 현재 회차로 바꿀까요?'))return false
    writeRound(localStorage,world,backupKey)
    return true
  }catch{
    feedback('백업을 저장할 공간이 부족하거나 저장소에 접근할 수 없습니다.')
    return false
  }
}

function loadRound(round:World){
  world=round
  selected=world.workers[0]?.id
  selectDeposit(null)
  paused=false;speed=1;accumulator=0
  el('pause').textContent='Ⅱ'
  el('pause').setAttribute('aria-label','일시정지')
  el('speed').textContent='1×'
  el('pan').click()
  scene.resetView()
  hud()
  if(world.over)gameOver()
  else panel.close()
}

function startNewRound(){
  if(!backupCurrent())return
  const next=createWorld()
  try{writeRound(localStorage,next)}
  catch{feedback('새 회차를 저장할 수 없습니다. 현재 회차와 백업을 보존했습니다.');return}
  best=Math.max(best,Math.floor(world.time))
  loadRound(next)
  persist()
  message('이전 회차를 백업하고 새 회차를 시작했습니다.')
}
el('org').onclick=org;el('market').onclick=market;el('forge').onclick=forge
el('expedition').onclick=expedition
el('work').onclick=workOrders
panel.addEventListener('cancel',event=>{if(world.over)event.preventDefault()})
el('close').onclick=()=>panel.close()
el('saveMenu').onclick=()=>{
  show('저장')
  const current=make('div',undefined,'row')
  current.append(button('지금 저장',()=>{
    if(persist(true))panel.close()
    else feedback('현재 회차를 저장할 수 없습니다.')
  },'primary'),button('불러오기',()=>{
    const loaded=readGame(localStorage)
    if(!loaded.world){feedback(loaded.notice??'불러올 저장 데이터가 없습니다.');return}
    loadRound(loaded.world)
    message('저장 데이터를 불러왔습니다.')
  }))
  const backup=make('div',undefined,'row')
  backup.append(button('회차 백업',()=>{
    if(backupCurrent())feedback('현재 회차를 별도로 백업했습니다.')
  }),button('백업 불러오기',()=>{
    if(startup.protect){feedback('기존 저장을 보호하고 있습니다.');return}
    const saved=readBackup(localStorage)
    if(!saved){feedback('불러올 회차 백업이 없습니다.');return}
    if(!confirm('현재 회차를 백업 회차로 바꿀까요?'))return
    try{writeRound(localStorage,saved)}
    catch{feedback('백업 회차를 현재 저장에 쓸 수 없습니다.');return}
    loadRound(saved)
    message('백업 회차를 불러왔습니다.')
  }),button('새 회차 시작',()=>{
    if(confirm('현재 회차를 백업하고 새 지하 요새를 시작할까요?'))startNewRound()
  }))
  body.append(make('p','저장 형식 v'+world.version+' · 최고 생존 '+formatTime(best)),current,backup)
  if(startup.notice)body.append(make('small',startup.notice))
  else if(stored(v5SaveKey)||stored(previousSaveKey))body.append(make('small','이전 버전의 원본 회차는 별도로 보존됩니다.'))
}
const badges=[...resources,'자금'].map((name,i)=>{
  const item=make('div',undefined,'badge')
  item.append(make('i','◆','ore-'+i),make('span',name),make('strong','0'))
  el('resources').append(item)
  return item.lastElementChild!
})
function selectDeposit(id:number|null){
  selectedDeposit=id
  depositInfo()
}
el('close-deposit').onclick=()=>selectDeposit(null)
function depositInfo(){
  const vein=selectedDeposit===null?undefined:world.veins[selectedDeposit]
  el('deposit-card').hidden=!vein?.discovered
  if(!vein?.discovered)return
  const name=el('deposit-name')
  name.className='ore-'+vein.ore
  name.textContent=oreNames[vein.ore]
  el('deposit-remaining').textContent='매장량 '+vein.remaining.toLocaleString('ko-KR')+' / '+vein.initial.toLocaleString('ko-KR')
  el<HTMLMeterElement>('deposit-meter').value=vein.remaining/vein.initial
  const active=world.workers.some(worker=>{
    const id=miningSite(worker)
    return id!==undefined&&world.cells[id].vein===vein.id
  })
  const ordered=world.orders.find(order=>order.kind==='mine'&&order.vein===vein.id)
  el('deposit-status').textContent=world.over?'회차 종료':vein.remaining===0?'고갈됨':active?'채굴 중':ordered?.paused?'지속 채굴 일시정지':ordered?'지속 채굴 등록됨':'지속 채굴 가능'
  const mine=el<HTMLButtonElement>('deposit-mine')
  mine.disabled=world.over||vein.remaining===0
  mine.textContent=ordered?'채굴 명령 보기':'광맥 지속 채굴'
  mine.onclick=()=>{
    if(!ordered&&addMineOrder(world,vein.id))persist()
    workOrders()
  }
}
function hud(){
  if(panel.open&&el('panel-title').textContent==='작업 명령'&&workSignature!==workState())workOrders()
  depositInfo()
  for(const [i,value] of [...world.stock,world.coins].entries())badges[i].textContent=String(value)
  const due=nextTribute(world)
  const remaining=timeRemaining(world)
  el('day').textContent=currentDay(world)+'일 차 · 최고 '+formatTime(Math.max(best,Math.floor(world.time)))
  el('deadline').textContent=world.over?'공물 미납':due.day+'일 차 · '+(due.soil?'흙 '+due.soil+' · ':'')+formatTime(Math.ceil(remaining))
  el('expedition').classList.toggle('danger',remaining<=30)
  const activity=el('activity')
  activity.replaceChildren(make('strong','현장 작업'),make('small','명령 '+world.orders.length+'건 · 인부 '+world.workers.length+'명'))
  for(const w of world.workers.slice(0,4)) activity.append(make('div',w.name+' · '+w.status))
}
hud()
persist()
let previous=performance.now(), accumulator=0
function frame(now:number){
  const elapsed=Math.min((now-previous)/1000,.12)
  previous=now
  if(!paused&&!world.over){
    accumulator+=elapsed*speed
    while(accumulator>=.05&&!world.over){tick(world,.05);accumulator-=.05}
    if(world.over){persist();hud();gameOver()}
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
if(world.over)gameOver()
else if(startup.notice)message(startup.notice)
window.setInterval(hud,250)
window.setInterval(()=>persist(),5000)
document.addEventListener('visibilitychange',()=>{if(document.hidden)persist()})
window.addEventListener('pagehide',()=>persist())
