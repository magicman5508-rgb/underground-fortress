/// <reference types="vite/client" />
import Phaser from 'phaser'
import {MineMap,type Mode} from './map.ts'
import {addOrder,columns,rows,createWorld,hire,orderAllowed,prices,resources,roleOf,stockLimit,tick,type World} from './world.ts'
import {options,rarities,recommendation,resolveTraining,train,trainingCost} from './recruit.ts'
import './style.css'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const key='underground-fortress-v1'
function read():World|null {
  try{
    const raw=localStorage.getItem(key)
    if(!raw)return null
    const data=JSON.parse(raw)
    return data.version===1&&data.cells?.length===columns*rows&&Array.isArray(data.workers)?data:null
  }catch{return null}
}
let world=read()??createWorld()
let speed=1, paused=false, notice=0
let selected:number|undefined=world.workers[0]?.id
const panel=el<HTMLDialogElement>('panel')
const body=el('panel-body')
const message=(text:string)=>{
  el('message').textContent=text
  clearTimeout(notice)
  notice=window.setTimeout(()=>{el('message').textContent=''},4400)
}
function persist(show=false){
  try{localStorage.setItem(key,JSON.stringify(world));if(show)message('이 브라우저에 저장했습니다.')}
  catch{if(show)message('브라우저 저장 공간을 사용할 수 없습니다.')}
}
const scene=new MineMap(()=>world,()=>{
  const show=scene.draft.length>0
  if(show&&el('confirm').hidden){
    const select=el<HTMLSelectElement>('target')
    select.replaceChildren(new Option('모든 광산팀','all'))
    for(const team of world.teams.filter(t=>world.parts.some(p=>p.id===t.part&&p.role==='mine'))) select.add(new Option(team.name,'t'+team.id))
    for(const worker of world.workers.filter(w=>roleOf(world,w)==='mine'))select.add(new Option(worker.name+' · 개인','w'+worker.id))
  }
  el('confirm').hidden=!show
})
new Phaser.Game({type:Phaser.AUTO,parent:'canvas',scene,scale:{mode:Phaser.Scale.RESIZE},render:{antialias:true,pixelArt:false},backgroundColor:'#9bb5bd',audio:{noAudio:true}})
for(const mode of ['pan','dig','room'] as Mode[]) el(mode).onclick=()=>{
  scene.mode=mode;scene.clearDraft()
  for(const name of ['pan','dig','room'])el(name).classList.toggle('active',mode===name)
  if(mode!=='pan')message(mode==='dig'?'열린 곳에서 시작해 터널을 그리세요.':'열린 곳과 맞닿게 직사각형을 그리세요.')
}
el('plus').onclick=()=>scene.zoom(.24)
el('minus').onclick=()=>scene.zoom(-.2)
el('cancel').onclick=()=>scene.clearDraft()
el('apply').onclick=()=>{
  if(!orderAllowed(world,scene.draft)){message('열린 통로와 맞닿은 곳에서 시작하세요.');return}
  if(!addOrder(world,scene.draft,el<HTMLSelectElement>('target').value)){message('새로 굴착할 땅을 포함하세요.');return}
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
  body.replaceChildren()
  if(!panel.open)panel.showModal()
}
function commit(render:()=>void){persist();hud();render()}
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
    if(!hire(world)){message('모집에 35 G와 석재 2개가 필요합니다.');return}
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
  for(const trait of profile.traits)detail.append(make('div',trait,'trait'))
  profile.perks.forEach((perk,index)=>{
    const row=make('div',undefined,'perk')
    row.append(make('span',options[perk.id]),make('strong','+'+perk.value+'%'))
    if(profile.slot===null||profile.slot===index){
      const action=button('재훈련 '+trainingCost(profile)+' G',()=>{
        if(profile.slot===null&&!confirm('이 옵션을 유일한 재훈련 슬롯으로 지정할까요?'))return
        if(!train(profile,index,world)){message('재훈련 결과를 처리하거나 자금을 확보하세요.');return}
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
      actions.append(button(label,()=>{resolveTraining(profile,accept);commit(org)},accept?'primary':undefined))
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
  world.orders=world.orders.filter(o=>o.target!=='t'+id)
}
function market(){
  show('창고')
  body.append(make('p',world.stock.reduce((a,b)=>a+b,0)+' / '+stockLimit+' · 보유 자금 '+world.coins+' G'))
  for(let i=0;i<resources.length;i++){
    const row=make('div',undefined,'perk')
    const sell=(count:number)=>{world.stock[i]-=count;world.coins+=count*prices[i];commit(market)}
    const one=button('1개 판매 · '+prices[i]+' G',()=>sell(1))
    const all=button('전량 판매',()=>sell(world.stock[i]))
    one.disabled=all.disabled=world.stock[i]<=0
    row.append(make('span',resources[i]+' '+world.stock[i]),one,all);body.append(row)
  }
}
el('org').onclick=org;el('market').onclick=market
el('close').onclick=()=>panel.close()
el('saveMenu').onclick=()=>{
  show('저장')
  const actions=make('div',undefined,'row')
  actions.append(button('지금 저장',()=>{persist(true);panel.close()},'primary'),button('불러오기',()=>{
    const saved=read()
    if(!saved){message('불러올 저장 데이터가 없습니다.');return}
    world=saved;selected=world.workers[0]?.id;scene.clearDraft();hud();panel.close();message('저장 데이터를 불러왔습니다.')
  }))
  body.append(make('p','진행 상황은 이 Chrome 브라우저에 자동 저장됩니다.'),actions)
}
const badges=[...resources,'자금'].map((name,i)=>{
  const item=make('div',undefined,'badge')
  item.append(make('i','◆','ore-'+i),make('span',name),make('strong','0'))
  el('resources').append(item)
  return item.lastElementChild!
})
function hud(){
  for(const [i,value] of [...world.stock,world.coins].entries())badges[i].textContent=String(value)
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
  if(!paused){
    accumulator+=elapsed*speed
    while(accumulator>=.05){tick(world,.05);accumulator-=.05}
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
window.setInterval(hud,450)
window.setInterval(()=>persist(),5000)
document.addEventListener('visibilitychange',()=>{if(document.hidden)persist()})
window.addEventListener('pagehide',()=>persist())
