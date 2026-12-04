/// <reference types="vite/client" />
import {buildHousing,canAffordHousing,housingBuildCost,housingCapacity,ensureForgeSupplyOrganization,ensureSmeltingOrganization,initializeFoundryTeams,housingFits,housingSurfacePlots,housingTutorialStep,housingTypes,type HousingTutorialStep,releaseExcessSmeltingWorkers,teamSize} from './organization.ts'
import Phaser from 'phaser'
import {idleActivity,teamActivity,waitingTeamsFirst} from './team-activity.ts'
import {fieldBuildText,fieldDigText,miningRateText,rateNumber,teamWalkingText,tunnelDigReading} from './production-rates.ts'
import {MineMap} from './map.ts'
import {tunnelPlans} from './excavation-hit.ts'
import './excavation-hit.css'
import {activeDigRates,activeMiningRates,addBoreOrder,cellSize,assignMineOrder,addTunnel,cancelOrder,isDigOrder,setOrderPaused,setOrderTarget,columns,rows,createCampaignWorld,miningAccess,miningSite,singleGate,tunnelAllowed,resources,takeOreDiscoveries,teamsForOrder,tick,xAt,yAt,surface,workerToolWork,type Order,type World} from './world.ts'
import {optionName,rarities} from './recruit.ts'
import {acknowledgeTributePopup,altarItems,autoWorkerTools,buildAltar,craft,currentDay,hasRelic,ingotNames,legacyKey,materials,earlyTributeTickets,earlyTributeNeedsHousing,offerEarlyTribute,relics,resurrect,setRelic,smelt,snapshot,roundDayLength,showTributePopup,spendable,timeRemaining,tributeReport,tributeWarning,upcomingTributePreview,type Legacy,type TributeReport} from './expedition.ts'
import {soilResource as buildingSoilResource} from './world.ts'
import {availableForgePlots,buildForge,forgeAt,forgeEntries,forgeKeys,forgeName,type ForgeKey,forgeWorkstations,smeltingCoalCost,queueSmelting,cancelForgeOrder,type ForgeOrder,forgeConstructionWork,forgeLevel,forgeProductionTiming,forgeSpeed,forgeUpgrade,forgeLoad,forgeOutputFull,forgeBay,forgeLocalModel,queueStone,soilPerStone,stoneRecipeAvailability,stoneReservationIssue,forgeReady,forgeSize,forgeSizes,forgeSupplyCounts,queueLimit,requiresForgeCrew,supplyWorkers} from './facilities.ts'
import {backupKey,readBackup,readGame,saveKey,writeRound} from './save.ts'
import {SimulationFrames} from './frame-budget.ts'
import {collectible,management,pickDetail,pickTitle} from './management.ts'
import './style.css'
import './toolbar.css'
import {paintToolbar} from './toolbar-art.ts'
import './org-chart.css'
import './recruit-reveal.css'
import './work-board.css'
import './ore-discovery.css'
import {miningTutorialCopy,miningTutorialVein,obstructedTutorialOrder,reenableTutorial,tutorialMineTeam} from './tutorial-mining.ts'
import './tribute.css'
import './warehouse.css'
import {forgeQueueView,ingotIcon} from './forge-queue.ts'
import {forgeCrewView} from './forge-crew.ts'
import './forge-queue.css'
import {pickaxePicture} from './forge-visual.ts'
import './forge-visual.css'
import {buildingPicture,type BuildingPicture} from './building-art.ts'
import './building-cards.css'
import {stockPercent,warehouseIngotSpace,warehouseFillColors,warehouseCapacity,warehouseCombinedCapacity,warehouseIngotCapacity,warehouseLevel,warehouseStored,warehouseTarget,warehouseUpgradeCost,canAffordWarehouseUpgrade,buildUndergroundWarehouse,canAffordUndergroundWarehouse,undergroundWarehouseCost,undergroundWarehouseCount,undergroundWarehousePlots} from './warehouse.ts'
import './typography.css'
import './guild-theme.css'
import './home-screen.css'
import './first-shift.css'
import './control-tour.css'
import {controlTour,firstShiftTarget,shouldExplainControls} from './control-tour.ts'
import {officerTutorialStep} from './tutorial-officer.ts'
import {firstShift, type FirstShift} from './first-shift.ts'
import {upgradeConfirmation} from './upgrade-confirm.ts'
import './upgrade-confirm.css'

const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const bestKey='underground-fortress-best-v2'
function stored<T>(id:string):T|null{
  try{return JSON.parse(localStorage.getItem(id)??'null') as T|null}
  catch{return null}
}
let homeOpen=true
const startup=readGame(localStorage)
let world=startup.world??createCampaignWorld()
ensureSmeltingOrganization(world)
ensureForgeSupplyOrganization(world)
if(world.specializedRoles&&world.forgeSupply)world.forgeLocalStorage=true
initializeFoundryTeams(world)
const smelterOverflow=(n:number)=>'제련소 정원을 넘은 인부 '+n+'명을 미배치로 돌렸어요.'
let legacy=stored<Legacy>(legacyKey)
let best=stored<number>(bestKey)??0
function remember(entry:Legacy){
  try{localStorage.setItem(legacyKey,JSON.stringify(entry));legacy=entry;return true}
  catch{return false}
}
let speed=1, paused=false, notice=0
const simulationFrames=new SimulationFrames()
let lastSavedWorld:World|undefined,lastSavedTime=-1
let selectedDeposit:number|null=null
type Placement={name:string;width:number;height:number;isForge:boolean;underground?:true;plots:number[];selected?:number;returnTo:()=>void;
  affordable:()=>boolean;valid:(anchor:number)=>boolean;build:(anchor:number)=>boolean}
let placement:Placement|undefined
const panel=el<HTMLDialogElement>('panel')
const body=el('panel-body')
const message=(text:string)=>{
  el('message').textContent=text
  clearTimeout(notice)
  notice=window.setTimeout(()=>{el('message').textContent=''},4400)
}
function persist(show=false){
  if(homeOpen)return true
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
  lastSavedWorld=world;lastSavedTime=world.time
  format.textContent='저장 형식 v'+world.version
  try{localStorage.setItem(bestKey,JSON.stringify(best))}catch{/* The current run is already saved. */}
  if(show)message('이 브라우저에 저장했습니다.')
  return true
}
window.addEventListener('fortress:before-update',event=>{if(!persist())event.preventDefault()})
let selectedExcavation:number|undefined
let selectedForge:ForgeKey='general'
function openForge(key:ForgeKey){selectedForge=key;forge()}
const scene=new MineMap(()=>world,()=>{
  const show=scene.hasDraft
  if(show&&el('confirm').hidden){
    const select=el<HTMLSelectElement>('target')
    select.replaceChildren(new Option(world.specializedRoles?'모든 터널굴착팀':'모든 굴착 가능 팀','all'))
    for(const team of teamsForOrder(world,'tunnel')) select.add(new Option(team.name,'t'+team.id))
  }
  const confirm=el('confirm')
  if(confirm.hidden===show){
    confirm.hidden=!show
    refreshFirstShift(tributeReport(world))
  }
},selectDepositOnMap,anchor=>manage.housing(anchor),openForge,anchor=>selectBuildingPlot(anchor),market,()=>paused,()=>toggleTributeDock(true),selectExcavation)
new Phaser.Game({type:Phaser.AUTO,parent:'canvas',scene,scale:{mode:Phaser.Scale.RESIZE},render:{antialias:true,pixelArt:false},backgroundColor:'#9bb5bd',audio:{noAudio:true}})
for(const mode of ['pan','dig','mine'] as const) el(mode==='mine'?'ore-mine':mode).onclick=()=>{
  toggleTributeDock(false);leaveBuildingPlacement();scene.mode=mode;scene.clearDraft()
  if(mode!=='pan')selectDeposit(null)
  for(const name of ['pan','dig','mine'] as const){
    const tool=el(name==='mine'?'ore-mine':name)
    tool.classList.toggle('active',mode===name)
    tool.setAttribute('aria-pressed',String(mode===name))
  }
  if(mode==='mine'){
    const lesson=miningTutorialVein(world)
    if(lesson!==undefined){
      scene.focusTutorialDeposit(lesson)
      clearOreDiscovery()
      message('지도에서 빛나는 광맥을 눌러 채굴을 시작하세요.')
    }else message('발견한 광맥을 누르고 담당 채굴팀을 고르세요.')
  }
  else if(mode==='dig'&&el('first-shift').hidden)message('열린 곳에서 시작해 터널을 그리세요.')
  refreshFirstShift(tributeReport(world))
}
el('plus').onclick=()=>scene.zoom(.24)
el('minus').onclick=()=>scene.zoom(-.2)
function selectExcavation(id:number|undefined){
  selectedExcavation=id
  refreshExcavationSelection()
}
function refreshExcavationSelection(){
  if(selectedExcavation===undefined){el('excavation-selection').hidden=true;return}
  const plan=world.over?undefined:[...tunnelPlans(world)].find(item=>item.order.id===selectedExcavation)
  if(!plan){
    scene.setExcavationSelection(undefined)
    return
  }
  const {tunnel,length}=plan
  const reading=tunnelDigReading(world,tunnel,paused||plan.state!=='digging')
  const progress=Math.floor(100*tunnel.opened/(tunnel.opened+length))
  const state=paused||plan.state==='paused'?'일시정지':plan.state==='boring'?'관통 중':reading.actual?'':'대기'
  const set=(id:string,value:string)=>{const element=el(id);if(element.textContent!==value)element.textContent=value}
  set('excavation-progress',progress+'%')
  set('excavation-current',reading.actual??state)
  set('excavation-base',reading.base)
  set('excavation-crew',reading.crew==='대기'&&state?state:reading.crew)
  set('excavation-depth',reading.depth)
  set('excavation-lead',reading.lead??'')
  el('excavation-lead-row').hidden=!reading.lead
  el('excavation-selection').hidden=false
}
el('close-excavation').onclick=()=>scene.setExcavationSelection(undefined)
el('cancel-excavation').onclick=()=>{
  const id=selectedExcavation
  if(id===undefined)return
  const active=!world.over&&[...tunnelPlans(world)].some(item=>item.order.id===id)
  scene.setExcavationSelection(undefined)
  if(active&&cancelOrder(world,id)){
    persist()
    message('남은 굴착을 취소했어요.')
    hud()
  }
}
el('cancel').onclick=()=>scene.clearDraft()
el('apply').onclick=()=>{
  const target=el<HTMLSelectElement>('target').value
  if(!tunnelAllowed(world,scene.draft)){message(singleGate(world)?'지상에서는 기존 입구만 쓸 수 있어요. 입구나 열린 지하 터널에서 시작해 주세요.':'지표면이나 열린 터널에서 선을 시작하세요.');return}
  if(!addTunnel(world,scene.draft,target)){message('손가락으로 터널 경로를 조금 더 길게 그리세요.');return}
  scene.clearDraft()
  persist()
  refreshFirstShift(tributeReport(world))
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
  delete panel.dataset.recruiting
  upgradePrompt.close()
  toggleTributeDock(false)
  scene.setExcavationSelection(undefined)
  leaveBuildingPlacement()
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
const manage=management({world:()=>world,paused:()=>paused,body,show,commit,feedback,remember,placeHousing:startHousingPlacement})

function market(){
  show('창고')
  const summary=make('div',undefined,'warehouse-summary')
  const headline=make('div',undefined,'warehouse-headline')
  headline.append(make('strong',undefined,'warehouse-usage'),button('지도에서 보기',()=>{
    panel.close()
    el('pan').click()
    scene.focusWarehouse()
  }))
  summary.append(headline,make('small','적정선은 자원별 한도의 75%입니다. 선을 지나면 곧 창고가 찰 수 있어요.'))
  const grid=make('div',undefined,'warehouse-grid')
  const ingotGrid=make('div',undefined,'warehouse-ingot-grid')
  ingotGrid.setAttribute('role','group')
  ingotGrid.setAttribute('aria-label','주괴 보관')
  const symbols=['▲','■','●','◉','◢','◆','⠿']
  const warehouseBay=(name:string,tone:number,kind:'raw'|'ingot',glyphText:string)=>{
    const row=make('section',undefined,'warehouse-resource warehouse-tone-'+tone+(kind==='ingot'?' warehouse-ingot':''))
    const label=make('strong',undefined,'warehouse-label')
    const glyph=make('span',glyphText,'warehouse-glyph')
    glyph.setAttribute('aria-hidden','true')
    label.append(glyph,make('span',name))
    const chart=make('div',undefined,'warehouse-chart')
    chart.setAttribute('aria-hidden','true')
    chart.append(make('span',undefined,'warehouse-fill'),make('span',undefined,'warehouse-mark'))
    row.append(label,chart,make('b',undefined,'warehouse-count'),make('small',undefined,'warehouse-target'))
    return row
  }
  for(const [i,name] of resources.entries())grid.append(warehouseBay(name,i,'raw',symbols[i]))
  for(const [i,name] of ingotNames.entries())ingotGrid.append(warehouseBay(name,i,'ingot',''))
  const upgrades=make('div',undefined,'warehouse-upgrade group')
  upgrades.append(make('small',undefined,'warehouse-cost'),button('창고 한 층 증축',()=>{
    upgradePrompt.open('warehouse',()=>{
      commit(market)
      feedback('창고를 '+warehouseLevel(world)+'층으로 증축했습니다.')
    })
  },'primary'))
  const staged=make('section',undefined,'warehouse-tribute-staged')
  staged.setAttribute('aria-label','제단에 보관 중인 공물')
  staged.hidden=true
  body.append(summary,grid,ingotGrid,staged,upgrades,button('지하 창고 건설',warehouseConstruction))
  refreshWarehouse()
}
function refreshWarehouse(){
  const summary=body.querySelector<HTMLElement>('.warehouse-usage')
  if(!summary)return
  const altar=altarItems(world)
  const level=warehouseLevel(world),countUnderground=undergroundWarehouseCount(world),signature=[level,countUnderground,world.tribute,world.over,...world.stock,...world.ingots,...altar.flatMap(({index,ingot,count})=>[index,ingot,count])].join('/')
  if(summary.dataset.signature===signature)return
  summary.dataset.signature=signature
  const caps=[...warehouseCapacity(world),...warehouseIngotCapacity(world)]
  const amounts=[...world.stock,...world.ingots]
  const count=warehouseStored(world),total=warehouseCombinedCapacity(world)
  summary.textContent='지상 '+level+'층'+(countUnderground?' · 지하 '+countUnderground+'곳':'')+' · '+count+' / '+total+'개 ('+stockPercent(count,total)+'%)'
  body.querySelectorAll<HTMLElement>('.warehouse-resource').forEach((row,i)=>{
    const value=amounts[i],cap=caps[i],target=warehouseTarget(cap)
    const percent=stockPercent(value,cap),state=value>cap?'한도 초과':value===cap?'가득 참':value>=target?'적정선 도달':value?'여유':'비어 있음'
    row.dataset.load=value>=cap?'full':value>=target?'target':value?'low':'empty'
    row.querySelector('.warehouse-count')!.textContent=value+' / '+cap+'개'
    row.querySelector('.warehouse-target')!.textContent=state+' · '+percent+'%'
    row.querySelector<HTMLElement>('.warehouse-chart')!.style.setProperty('--fill',percent+'%')
  })
  const staged=body.querySelector<HTMLElement>('.warehouse-tribute-staged')
  if(staged){
    staged.hidden=!altar.length
    staged.replaceChildren(make('strong','제단 · 창고 재고 제외'),...altar.map(({index,ingot,count})=>{
      const icon=ingot?ingotIcon(index):resourceIcon(index)
      const name=(ingot?ingotNames:resources)[index]
      const chip=make('span',undefined,'tribute-material')
      chip.setAttribute('role','img');chip.setAttribute('aria-label',name+' '+count+'개')
      chip.title=name+' '+count+'개'
      chip.append(icon,make('b',String(count)))
      return chip
    }))
  }
  const cost=warehouseUpgradeCost(world)
  const upgrade=body.querySelector<HTMLButtonElement>('.warehouse-upgrade button')!
  const canAfford=canAffordWarehouseUpgrade(world,cost)
  body.querySelector('.warehouse-cost')!.textContent=cost?'필요: '+buildMaterials(cost).filter(item=>item.amount>0).map(item=>(item.ingot?ingotNames:resources)[item.index]+' '+item.amount+'개').join(' · ')+(canAfford?'':' · 재료 부족'):'더 증축할 수 없어요.'
  upgrade.textContent=cost?level+1+'층으로 증축':'최대 층수 도달'
  upgrade.disabled=world.over||!canAfford
}
const buildSizes=['소형','중형','대형']
type BuildCost={index:number;amount:number;ingot?:true}
type BuildChoice={name:string;title?:string;tier:number;beds?:number;tutorial?:boolean;cost:BuildCost[];open:()=>void;available?:()=>boolean}
const soilAndStone=(soil:number,stone:number):BuildCost[]=>[{index:buildingSoilResource,amount:soil},{index:4,amount:stone}]
const buildMaterials=(cost:{soil:number;stone:number;iron:number}):BuildCost[]=>[
  ...soilAndStone(cost.soil,cost.stone),{index:1,amount:cost.iron,ingot:true},
]
function buildChoiceGrid(kind:BuildingPicture,choices:BuildChoice[]){
  const grid=make('div',undefined,'building-card-grid')
  const updates=choices.map(choice=>{
    const card=button('',choice.open,'building-card building-size-card')
    const label=make('strong',choice.name)
    card.append(buildingPicture(kind,choice.tier),label)
    if(choice.tutorial){
      card.dataset.lessonButton='true'
      card.append(make('small','튜토리얼 · 즉시 완공','starter-lesson-tag'))
    }
    if(choice.beds){
      const badge=make('span',undefined,'building-beds')
      badge.append(housingCapacityIcon(),make('b','+'+choice.beds+'명'))
      card.append(badge)
    }
    const materials=make('span',undefined,'building-materials')
    const chips=choice.cost.filter(item=>item.amount>0).map(item=>{
      const chip=make('span',undefined,'building-material')
      const icon=item.ingot?ingotCostIcon():resourceIcon(item.index)
      chip.append(icon,make('b',String(item.amount)))
      materials.append(chip)
      return {chip,item}
    })
    if(chips.length)card.append(materials)
    grid.append(card)
    return ()=>{
      let enough=true
      const copies:string[]=[]
      for(const {chip,item} of chips){
        const name=item.ingot?ingotNames[item.index]:resources[item.index]
        const have=spendable(world,item.index,item.ingot),missing=Math.max(0,item.amount-have)
        if(missing)enough=false
        chip.classList.toggle('is-short',missing>0)
        chip.title=name+' '+item.amount+'개 필요 · '+have+'개 보유'+(missing?' · '+missing+'개 부족':'')
        copies.push(chip.title)
      }
      const place=choice.available?.()??true
      card.disabled=world.over||!enough||!place
      card.classList.toggle('place-unavailable',!place)
      card.setAttribute('aria-label',[choice.title??choice.name,...(choice.beds?['완공 시 정원 +'+choice.beds+'명']:[]),...copies,...(!place?['설치할 자리 없음']:[])].join(', '))
      card.title=!place?'설치할 자리 없음':copies.join(' · ')
    }
  })
  const update=()=>{for(const update of updates)update()}
  return {grid,update}
}
function ingotCostIcon(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 16 16')
  svg.setAttribute('aria-hidden','true')
  const shape=document.createElementNS(svg.namespaceURI,'path')
  shape.setAttribute('d','M1 11 4 5h8l3 6-2 2H4z')
  shape.setAttribute('fill','#c6d2e6')
  svg.append(shape)
  return svg
}
function constructionActions(extra?:{text:string;open:()=>void}){
  const actions=make('div',undefined,'building-card-actions')
  actions.append(button('← 건설',construction))
  if(extra)actions.append(button(extra.text,extra.open))
  body.append(actions)
}
function watchBuildCards(cards:ReturnType<typeof buildChoiceGrid>){
  const refresh=()=>{
    if(!cards.grid.isConnected||!panel.open)return
    cards.update()
    setTimeout(refresh,500)
  }
  refresh()
}
function construction(){
  show('건설')
  const grid=make('div',undefined,'building-card-grid')
  const categories:[BuildingPicture,string,()=>void][]=[
    ['housing','숙소',housingConstruction],
    ['forge','제련소',()=>world.rulesVersion===2?forgeConstruction():forge()],
    ['warehouse','창고',warehouseConstruction],
  ]
  for(const [kind,name,open] of categories){
    const card=button('',open,'building-card building-category-card')
    card.append(buildingPicture(kind),make('strong',name))
    grid.append(card)
  }
  body.append(grid)
}
function housingConstruction(){
  show('숙소 건설')
  constructionActions({text:'숙소 관리',open:()=>manage.housing()})
  let plots:number[]=[],key=''
  const isAvailable=(i:number)=>{
    const signature=world.housing.map(h=>h.id+'='+Number(h.progress>=housingTypes[h.kind].seconds)).join(',')+'|'+forgeEntries(world).map(({forge})=>forge.anchor+':'+(forge.kind??0)).join(',')
    if(signature!==key){
      key=signature
      plots=housingTypes.map((_,kind)=>housingSurfacePlots(world,kind).length)
    }
    return plots[i]>0
  }
  const cards=buildChoiceGrid('housing',housingTypes.map((type,i)=>{
    const cost=housingBuildCost(world,i)
    return {
      name:buildSizes[i],title:type.name,tier:i,beds:type.beds,tutorial:i===0&&housingTutorialStep(world)==='housing-build',
      cost:buildMaterials(cost),
      available:()=>isAvailable(i),open:()=>startHousingPlacement(i,housingConstruction),
    }
  }))
  body.append(cards.grid)
  watchBuildCards(cards)
}
function forgeBuildChoice(returnTo:()=>void,key=selectedForge){
  let layout='',plots:number[]=[]
  const fits=(i:number)=>{
    const signature=world.housing.map(h=>h.id).join(',')+'|'+forgeEntries(world).map(({forge})=>forge.anchor).join(',')
    if(signature!==layout){
      layout=signature
      plots=forgeSizes.map((_,kind)=>availableForgePlots(world,kind,key).length)
    }
    return plots[i]>0
  }
  return buildChoiceGrid('forge',forgeSizes.map((type,i)=>({
    name:buildSizes[i],title:key==='stone'?buildSizes[i]+' 석재 가공소':type.name,tier:i,cost:soilAndStone(type.cost.soil,type.cost.stone),
    available:()=>!forgeAt(world,key)&&fits(i),open:()=>startForgePlacement(i,returnTo,key),
  })))
}
function foundryTabs(open:()=>void){
  const tabs=make('nav',undefined,'forge-foundry-tabs')
  tabs.setAttribute('aria-label','제련소 종류')
  for(const key of forgeKeys){
    const facility=forgeAt(world,key)
    const b=button('',()=>{selectedForge=key;open()})
    b.setAttribute('aria-pressed',String(key===selectedForge))
    if(key!=='general')b.append(resourceIcon(key==='stone'?4:key))
    b.append(make('strong',forgeName(key)),make('small',facility?'Lv.'+forgeLevel(facility):'미건설'))
    tabs.append(b)
  }
  return tabs
}
function forgeConstruction(){
  if(world.rulesVersion!==2){forge();return}
  const key=selectedForge,facility=forgeAt(world,key)
  if(facility&&!forgeReady(facility)){forge();return}
  show(forgeName(key)+(facility?' 업그레이드':' 건설'))
  constructionActions({text:'제련 재고',open:forge})
  body.append(foundryTabs(forgeConstruction))
  if(!facility){
    const cards=forgeBuildChoice(forgeConstruction)
    body.append(cards.grid)
    watchBuildCards(cards)
    return
  }
  const plan=forgeUpgrade(world,key),current=make('div',undefined,'building-card building-current-card')
  current.append(buildingPicture('forge',facility.kind??0),make('strong',(key==='stone'?forgeName(key):forgeSize(facility).name)+' Lv.'+forgeLevel(facility)))
  const cards=buildChoiceGrid('forge',plan?[{
    name:plan.level<=3?(key==='stone'?buildSizes[plan.kind]+' 석재 가공소':plan.next.name)+'로 확장':'Lv.'+plan.level+'로 업그레이드',tier:plan.kind,
    cost:soilAndStone(plan.cost.soil,plan.cost.stone),
    available:()=>forgeUpgrade(world,key)?.anchor!==undefined&&forgeReady(facility),
    open:()=>upgradePrompt.open('forge',()=>commit(forge),key),
  }]:[])
  cards.grid.prepend(current)
  body.append(cards.grid)
  if(plan?.anchor===undefined&&plan)body.append(make('p','4칸이 연속으로 비어 있는 지상 부지가 없어요.'))
  else if(plan?.relocates)body.append(make('p','제련소만 가까운 전용 부지로 옮겨요. 숙소와 생산 대기열은 그대로예요.'))
  else if(plan)body.append(make('small',plan.level<=3?'전용 부지에서 확장 · 작업대 '+plan.next.crew+'개':'같은 부지에서 제작 속도 +'+Math.round((forgeSpeed(facility)-1)*100+15)+'% · 누적 보너스'))
  watchBuildCards(cards)
}

function warehouseConstruction(){
  show('창고 건설·증축')
  constructionActions({text:'재고 보기',open:market})
  const level=warehouseLevel(world),cost=warehouseUpgradeCost(world)
  const underground=undergroundWarehouseCost
  const cards=buildChoiceGrid('warehouse',[
    ...(cost?[{
      name:'지상 '+(level+1)+'층 증축',tier:Math.min(4,level),cost:buildMaterials(cost),
      open:()=>upgradePrompt.open('warehouse',()=>commit(warehouseConstruction)),
    }]:[]),
    {
      name:'지하 창고',tier:0,cost:buildMaterials(underground),
      available:()=>undergroundWarehousePlots(world).length>0,
      open:startUndergroundWarehouse,
    },
  ])
  cards.grid.classList.add('building-warehouse-grid')
  const current=make('div',undefined,'building-card building-current-card')
  current.append(buildingPicture('warehouse',Math.min(4,level-1)),make('strong','지상 '+level+'층'))
  cards.grid.prepend(current)
  const note=make('small',undergroundWarehousePlots(world).length?'지하 창고: 완공 후 가까운 곳에 하차 · 기본 창고 1개만큼 정원 증가':'지하 창고: 입구와 연결된 지하 통로에 설치할 수 있어요.')
  body.append(cards.grid,note)
  watchBuildCards(cards)
}
function startUndergroundWarehouse(){
  startBuildingPlacement({
    name:'지하 창고',width:1,height:1,isForge:false,underground:true,plots:undergroundWarehousePlots(world),
    returnTo:warehouseConstruction,
    affordable:()=>canAffordUndergroundWarehouse(world),valid:anchor=>undergroundWarehousePlots(world).includes(anchor),
    build:anchor=>buildUndergroundWarehouse(world,anchor),
  })
}

function leaveBuildingPlacement(){
  if(!placement)return
  placement=undefined
  scene.clearBuildingPreview()
  el('forge-placement').hidden=true
  el('app').classList.remove('placing-forge')
}
function refreshBuildingPlacement(){
  const plan=placement
  if(!plan)return
  const ready=plan.affordable(),valid=plan.selected!==undefined&&plan.valid(plan.selected)
  el('forge-place-apply').toggleAttribute('disabled',world.over||!valid||!ready)
  const status=el('forge-place-status')
  const lesson=plan.name===housingTypes[0].name&&housingTutorialStep(world)==='housing-build'
  const label=!ready?'자재 부족':plan.selected===undefined?'지도에서 표시된 곳을 누르세요.':!valid?'설치할 수 없는 곳입니다.':lesson?'이번 소형 숙소만 즉시 완공':''
  el('forge-place-apply').toggleAttribute('data-lesson-button',lesson&&valid&&ready)
  if(status.textContent!==label)status.textContent=label
}
function selectBuildingPlot(anchor:number,center=false){
  const plan=placement
  if(!plan?.plots.includes(anchor))return
  plan.selected=anchor
  scene.previewBuilding(plan.plots,anchor,plan.width,plan.height,plan.isForge,center,plan.underground)
  refreshBuildingPlacement()
}
function startBuildingPlacement(plan:Omit<Placement,'selected'>){
  if(world.over||!plan.plots.length){feedback(plan.name+'를 놓을 공간이 없습니다.');return}
  el('pan').click()
  selectDeposit(null)
  panel.close()
  placement={...plan}
  el('forge-place-heading').textContent=plan.name+' 건설'
  el('forge-placement').setAttribute('aria-label',plan.name+' 부지 선택')
  el('app').classList.add('placing-forge')
  el('forge-placement').hidden=false
  if(plan.isForge&&plan.plots.length===1){
    el('forge-place-heading').textContent=plan.name+' · 4칸 전용 부지'
    selectBuildingPlot(plan.plots[0],true)
  }else scene.previewBuilding(plan.plots,undefined,plan.width,plan.height,plan.isForge,true,plan.underground)
  refreshBuildingPlacement()
  el('forge-place-status').focus({preventScroll:true})
}
function startForgePlacement(kind:number,returnTo=forge,key=selectedForge){
  const type=forgeSizes[kind]
  if(!type)return
  startBuildingPlacement({
    name:buildSizes[kind]+' '+forgeName(key),width:type.width,height:type.height,isForge:true,plots:availableForgePlots(world,kind,key),returnTo,
    affordable:()=>spendable(world,buildingSoilResource)>=type.cost.soil&&world.stock[4]>=type.cost.stone,
    valid:anchor=>availableForgePlots(world,kind,key).includes(anchor),build:anchor=>buildForge(world,anchor,kind,key),
  })
}
function startHousingPlacement(kind:number,returnTo=()=>manage.housing()){
  const type=housingTypes[kind]
  if(!type)return
  startBuildingPlacement({
    name:type.name,width:type.width,height:type.height,isForge:false,
    plots:housingSurfacePlots(world,kind),
    returnTo,
    affordable:()=>canAffordHousing(world,kind),
    valid:anchor=>housingFits(world,anchor,kind),build:anchor=>buildHousing(world,anchor,kind),
  })
}
el('forge-place-cancel').onclick=()=>placement?.returnTo()
el('forge-place-apply').onclick=()=>{
  const plan=placement
  const instant=plan?.name===housingTypes[0].name&&housingTutorialStep(world)==='housing-build'
  if(plan?.selected!==undefined&&plan.build(plan.selected)){
    leaveBuildingPlacement()
    persist()
    hud()
    message(instant?'소형 숙소 완공! 이제 인부 1명을 고용하세요.':plan.name+' 건설을 시작했습니다.')
  }else message('설치 위치와 건설 자재를 확인하세요.')
}
function forge(){
  const key=world.rulesVersion===2?selectedForge:'general'
  const cancel=(order:ForgeOrder,label:string)=>{
    if(!confirm(label+' '+order.count+'개 제작을 취소하고 남은 재료를 돌려받을까요?'))return
    if(cancelForgeOrder(world,order)){
      commit(forge)
      feedback('제작을 취소하고 예약 재료를 창고에 돌려놓았어요.')
    }
  }
  show(key==='general'?'제련소와 대장간':forgeName(key))
  const surfaceForge=world.rulesVersion===2
  const facility=forgeAt(world,key)
  if(surfaceForge){
    const controls=make('div',undefined,'forge-auto')
    const setting=key==='stone'?'autoStone':'autoSmelt'
    const enabled=world[setting]===true
    const toggle=button(enabled?'자동 생산 켜짐':'자동 생산 꺼짐',()=>{
      if(world.over)return
      if(world[setting])delete world[setting]
      else world[setting]=true
      commit(forge)
      body.querySelector<HTMLButtonElement>('.forge-auto button')?.focus({preventScroll:true})
    })
    toggle.disabled=world.over
    toggle.setAttribute('aria-label',key==='stone'?'석재 자동 생산':'철·구리·금 자동 생산')
    toggle.setAttribute('aria-pressed',String(enabled))
    controls.append(make('small',key==='stone'?'남는 흙으로 석재 예약':'철·구리·금 전용 · 순서대로 예약'),toggle)
    body.append(foundryTabs(forge))
    if(key!=='stone'||facility)body.append(controls)
  }
  const local=!!facility&&forgeLocalModel(world)
  const canSmelt=!surfaceForge||!!facility&&forgeReady(facility)
  const notice=make('small',undefined,'forge-queue-notice')
  notice.setAttribute('role','status')
  const inventory=make('section',undefined,'forge-inventory')
  inventory.setAttribute('aria-label','제련 재고')
  const coal=make('strong',undefined,'forge-stock-coal')
  const coalCount=make('span')
  coal.append(resourceIcon(3),make('span',resources[3],'forge-sr-only'),coalCount)
  coal.title=resources[3]
  const heading=make('div',undefined,'forge-queue-header')
  heading.append(make('h3',local?'현장 재고':key==='stone'?'가공 재고':'제련 재고'))
  if(local)heading.append(make('small','보유량 / 한도','forge-storage-caption'))
  if(key!=='stone')heading.append(coal)
  const grid=make('div',undefined,'forge-stock-grid')
  inventory.append(heading,grid)
  body.append(inventory)
  const updates:Array<()=>void>=[]
  const setText=(element:HTMLElement,value:string)=>{
    if(element.textContent!==value)element.textContent=value
  }
  const stockCard=(tone:number,kind?:string)=>{
    const card=make('div',undefined,'forge-stock-card'+(kind?' '+kind:''))
    card.style.setProperty('--forge-metal','#'+tone.toString(16).padStart(6,'0'))
    const counts=make('dl',undefined,'forge-stock-counts'+(local?' forge-local-counts':''))
    const quantity=(label:string,icon:SVGSVGElement)=>{
      const item=make('div')
      const value=make('dd')
      const term=make('dt')
      icon.classList.add('forge-stock-icon')
      item.title=label
      term.append(make('span',label,'forge-sr-only'),icon)
      item.append(term,value)
      counts.append(item)
      if(!local)return (warehouse:number)=>setText(value,String(warehouse))
      const meter=make('progress',undefined,'forge-bay-fill')
      meter.setAttribute('aria-label',label+' 현장 보관량')
      item.classList.add('forge-bay')
      const store=make('small',undefined,'forge-warehouse-count')
      item.append(meter,store)
      return (warehouse:number,field=0,cap=1)=>{
        setText(value,field+' / '+cap)
        setText(store,'창고 '+warehouse)
        if(meter.max!==cap)meter.max=cap
        if(meter.value!==Math.min(field,cap))meter.value=Math.min(field,cap)
        item.classList.toggle('is-full',field>=cap)
      }
    }
    card.append(counts)
    grid.append(card)
    return {card,quantity}
  }
  for(const [i,name] of ingotNames.entries()){
    if(key!=='general'&&key!==i)continue
    const {card,quantity}=stockCard(warehouseFillColors[i])
    const oreCount=quantity(resources[i],resourceIcon(i)),ingotCount=quantity(name,ingotIcon(i))
    const controls=make('div',undefined,'forge-stock-actions')
    const reserve=(count:number)=>{
      const label=count+'개 '+(surfaceForge?'예약':'제련')
      const action=button('+'+count,()=>{
        if(!(surfaceForge?queueSmelting(world,i,count,key):smelt(world,i,count))){setText(notice,'광석·석탄 재고 또는 대기열을 확인하세요.');return}
        commit(updateForgeDisplay)
        if(surfaceForge)setText(notice,name+' '+count+'개 예약')
      })
      const fuel=smeltingCoalCost(count),cost=make('small',undefined,'forge-fuel-cost')
      cost.append(resourceIcon(3),make('span',String(fuel)))
      action.append(cost)
      action.setAttribute('aria-label',name+' '+label+' · 석탄 '+fuel+'개')
      action.title='석탄 '+fuel+'개 사용'
      controls.append(action)
      return action
    }
    const one=canSmelt?reserve(1):null,five=canSmelt?reserve(5):null
    if(canSmelt)card.append(controls)
    updates.push(()=>{
      const bay=local&&facility?forgeBay(facility,i):undefined
      oreCount(world.stock[i],bay?.input,bay?.inputCap)
      ingotCount(world.ingots[i],bay?.output,bay?.outputCap)
      const disabled=(count:number)=>world.over||spendable(world,i)<count||spendable(world,3)<smeltingCoalCost(count)||(surfaceForge?!!facility&&forgeLoad(facility)+count>queueLimit:warehouseIngotSpace(world,i)<count)
      if(one)one.disabled=disabled(1)
      if(five)five.disabled=disabled(5)
    })
  }
  if(key!=='general')grid.classList.add('forge-stock-specialty')
  if(surfaceForge&&(key==='general'||key==='stone')){
    const stoneWorks=key
    if(key==='general')grid.classList.add('has-stone')
    const {card,quantity}=stockCard(warehouseFillColors[4],'forge-stock-stone')
    const soilCount=quantity('흙',resourceIcon(buildingSoilResource))
    const stoneCount=quantity('석재',resourceIcon(4))
    const controls=make('div',undefined,'forge-stock-actions')
    const reserve=(count:number)=>{
      const action=button('+'+count,()=>{
        if(!queueStone(world,count,stoneWorks)){setText(notice,'남는 흙, 석재 보관 공간, 대기열을 확인하세요.');return}
        commit(updateForgeDisplay)
        setText(notice,'석재 '+count+'개 가공 예약')
      })
      const amount=soilPerStone*count
      action.setAttribute('aria-label','석재 '+count+'개 가공 예약'+(stoneWorks==='stone'?' · 흙 '+amount+'개':''))
      action.title='흙 '+amount+'개 사용'
      if(stoneWorks==='stone'){
        const cost=make('small',undefined,'forge-fuel-cost')
        cost.append(resourceIcon(buildingSoilResource),make('span',String(amount)))
        action.append(cost)
      }
      controls.append(action)
      return action
    }
    const one=canSmelt?reserve(1):null,five=canSmelt?reserve(5):null
    const blocked=make('small',undefined,'forge-stone-blocked')
    blocked.setAttribute('role','status')
    blocked.hidden=true
    if(canSmelt)card.append(controls,blocked)
    updates.push(()=>{
      const bay=local&&facility?forgeBay(facility,4):undefined
      soilCount(world.stock[buildingSoilResource],bay?.input,bay?.inputCap)
      stoneCount(world.stock[4],bay?.output,bay?.outputCap)
      if(one&&five){
        const available=stoneRecipeAvailability(world,stoneWorks)
        one.disabled=world.over||available.max<1
        five.disabled=world.over||available.max<5
        const issue=world.over?'':available.max<1?stoneReservationIssue(available,1):
          available.max<5?'+5: '+stoneReservationIssue(available,5):''
        setText(blocked,issue)
        blocked.hidden=!issue
      }
    })
  }
  function updateInventory(){
    setText(coalCount,String(world.stock[3]))
    for(const update of updates)update()
  }
  updateInventory()
  if(surfaceForge&&!facility){
    const builds=make('section',undefined,'forge-build-options')
    builds.append(make('h3',forgeName(key)+' 건설'))
    const cards=forgeBuildChoice(forge)
    builds.append(cards.grid)
    body.append(builds)
    const refresh=()=>{
      if(!inventory.isConnected||!panel.open)return
      updateInventory()
      cards.update()
      setTimeout(refresh,500)
    }
    refresh()
    return
  }
  if(surfaceForge&&facility&&!forgeReady(facility)){
    const progress=make('p'),queue=forgeQueueView(cancel)
    body.append(make('h3',forgeSize(facility).name+' Lv.'+forgeLevel(facility)+' · 최대 '+forgeSize(facility).crew+'명'),progress)
    if(facility.upgrading){
      body.append(queue.section)
      queue.update(facility,{workers:0,onSite:0,couriers:0,inTransit:0,staffed:true,over:world.over,upgrading:true})
    }
    const refresh=()=>{
      if(!progress.isConnected||!panel.open)return
      if(forgeReady(facility)){forge();return}
      updateInventory()
      const work=forgeConstructionWork(facility)
      setText(progress,(facility.upgrading?'확장 ':'건설 ')+Math.floor(100*work.progress/work.seconds)+'%')
      setTimeout(refresh,250)
    }
    refresh()
    return
  }
  const smiths=surfaceForge&&facility&&requiresForgeCrew(world)?forgeCrewView():null
  if(smiths)body.append(smiths.section)
  if(surfaceForge&&facility&&forgeUpgrade(world,key))
    body.append(button('제련소 Lv.'+forgeLevel(facility)+' 업그레이드',()=>{
      if(forgeUpgrade(world,key)?.anchor===undefined){forgeConstruction();return}
      upgradePrompt.open('forge',()=>commit(forge),key)
    }))
  const queue=surfaceForge&&facility?forgeQueueView(cancel):null
  if(queue)body.append(queue.section)
  body.append(notice)
  const crew=surfaceForge&&facility&&requiresForgeCrew(world)?make('p'):null
  const supply=surfaceForge&&facility&&world.forgeSupply?make('p'):null
  if(crew||supply){
    const staff=make('details',undefined,'forge-staff')
    staff.append(make('summary','인부·운반 현황'))
    if(crew)staff.append(crew,make('small','전담팀은 지정한 제련소에서, 자동 배치팀은 남은 자리에서 일해요.'))
    if(supply)staff.append(supply)
    staff.append(button('조직에서 인부 배치',manage.org))
    body.append(staff)
  }
  function updateForgeDisplay(){
    updateInventory()
    if(queue&&facility){
      const workers=crew?forgeWorkstations(world,undefined,facility).filter(({worker})=>worker):[]
      const onSite=smiths?.update(world,paused,facility)??0
      if(crew)setText(crew,'제련팀 배치 '+workers.length+'명 · 제작 '+Math.round(forgeSpeed(facility)*100)+'%')
      const couriers=supply?supplyWorkers(world).length:0
      const cargo=forgeSupplyCounts(world,facility)
      if(supply)setText(supply,'제련보급팀 '+couriers+'명 · 창고 대기 '+cargo.waiting+'묶음 · 운반 중 '+cargo.inTransit+'묶음 · 도착 '+cargo.delivered+'묶음'+
        (local?' · 완제품은 창고로 회수':''))
      if(local&&!couriers&&Object.values(facility.output??{}).some(count=>(count??0)>0))
        setText(notice,'완제품을 창고로 옮기려면 제련보급팀에 인부를 배치하세요.')
      const active=facility.queue[0]
      const storageFull=!!active&&forgeOutputFull(world,active,facility)
      queue.update(facility,{workers:workers.length,onSite,couriers,inTransit:cargo.inTransit,staffed:!!crew,over:world.over,paused,storageFull,timing:forgeProductionTiming(world,paused,facility)})
    }
  }
  const refresh=()=>{
    if(!inventory.isConnected||!panel.open)return
    updateForgeDisplay()
    setTimeout(refresh,300)
  }
  if(key!=='general'){refresh();return}
  const tools=make('section',undefined,'forge-tools')
  const recipes=make('div',undefined,'forge-recipes')
  tools.append(make('h3','곡괭이 제작'),recipes)
  body.append(tools)
  for(const [index,material] of materials.entries()){
    const label=material.ore<3?ingotNames[material.ore]:resources[material.ore]
    const card=make('article',undefined,'forge-recipe')
    const bonus=make('small','+'+Math.round((material.power-1)*100)+'%','forge-recipe-bonus')
    bonus.prepend(make('span','굴착·채굴 기본 ','forge-sr-only'))
    const cost=button('',()=>{
      if(!craft(world,index)){setText(notice,'제작 재료 또는 대기열을 확인하세요.');return}
      commit(updateForgeDisplay)
      setText(notice,material.name+' 곡괭이 '+(surfaceForge?'제작 예약':'제작'))
    },'forge-recipe-cost')
    cost.append(material.ore<3?ingotIcon(material.ore):resourceIcon(material.ore),make('b',String(material.cost)))
    updates.push(()=>{
      const available=spendable(world,material.ore,material.ore<3)
      const short=available<material.cost
      const caption=material.name+' 곡괭이 '+(surfaceForge?'제작 예약':'제작')+' · '+label+' '+material.cost+'개'+(short?' · '+(material.cost-available)+'개 부족':'')
      cost.disabled=world.over||short||(surfaceForge&&(!facility||forgeLoad(facility)>=queueLimit))
      cost.dataset.short=String(short)
      cost.setAttribute('aria-label',caption)
      cost.title=caption
    })
    card.append(pickaxePicture(index),make('strong',material.name),bonus,cost)
    recipes.append(card)
  }
  const gear=make('details',undefined,'forge-gear')
  const gearSummary=make('summary')
  const gearList=make('div',undefined,'forge-gear-grid')
  gear.append(gearSummary,gearList)
  body.append(gear)
  let gearSignature=''
  updates.push(()=>{
    gear.hidden=!world.pickaxes.length
    setText(gearSummary,'보유 곡괭이 '+world.pickaxes.length)
    if(!gear.open)return
    const assigned=new Map([...autoWorkerTools(world)].map(([worker,pick])=>[pick.id,worker]))
    const entries=world.pickaxes.map(pick=>{
      const officer=world.officers.find(w=>w.pickaxe===pick.id)
      const worker=world.workers.find(w=>w.id===assigned.get(pick.id))
      const team=worker&&world.teams.find(t=>t.id===worker.team)
      const holder=officer?officer.name+' (직책자)':worker?[team?.name,worker.name].filter(Boolean).join(' / '):'미장착'
      return {pick,holder}
    })
    const key=JSON.stringify(entries)
    if(key===gearSignature)return
    gearSignature=key
    gearList.replaceChildren(...entries.map(({pick,holder})=>{
      const item=make('div',undefined,'forge-gear-entry')
      const text=make('span')
      text.append(make('strong','#'+pick.id+' '+pickTitle(pick)+' · '+holder),make('small',pickDetail(pick)))
      item.append(pickaxePicture(pick.material),text)
      return item
    }))
  })
  gear.ontoggle=updateInventory
  refresh()
}
const formatTime=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
function legacyCard(entry:Legacy){
  const card=make('div',undefined,'group legacy-card')
  const id=Number.isSafeInteger(entry.portraitId)?entry.portraitId!:Array.from(entry.name).reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0)
  card.append(collectible({...entry,id},'','detail'))
  card.append(make('small',entry.profile.perks.map(perk=>optionName(perk.id)+' +'+perk.value+'%').join(' · ')))
  if(entry.profile.traits.length)card.append(make('small',entry.profile.traits.join(' · ')))
  card.append(make('small','재훈련 '+entry.profile.attempts+'회'+(entry.profile.slot===null?'':' · 슬롯 '+(entry.profile.slot+1))))
  return card
}
function tributeResourceIcon(name:string){
  const ingot=ingotNames.indexOf(name),raw=resources.indexOf(name)
  return ingot>=0?ingotIcon(ingot):raw>=0?resourceIcon(raw):null
}
function tributeDetails(report:TributeReport){
  const details=make('div',undefined,'group')
  for(const item of report.resources){
    const row=make('div',undefined,'perk')
    const title=make('span',undefined,'tribute-material')
    const icon=tributeResourceIcon(item.name)
    if(icon)title.append(icon)
    title.append(make('span',item.name+' · 필요 '+item.required+'개 · 창고 '+(item.available-(item.staged??0))+'개'+(item.staged?' · 제단 '+item.staged+'개':'')))
    row.append(title)
    row.append(item.missing?make('strong','부족 '+item.missing+'개'):make('small','충족'))
    details.append(row)
  }
  return details
}
function tributeWarningCopy(warning:TributeReport|null){
  if(!warning)return ''
  const missing=warning.resources.filter(item=>item.missing>0)
  return '마감까지 하루 이내 · '+(missing.length
    ?'부족: '+missing.map(item=>item.name+' '+item.missing+'개').join(' · ')
    :'공물 확보 · 마감 시 자동 납부')
}
function dismissTributeNotice(){
  if(acknowledgeTributePopup(world))persist()
  el('tribute-notice').hidden=true
}
el('tribute-notice-close').onclick=dismissTributeNotice
el('tribute-notice-open').onclick=()=>{dismissTributeNotice();toggleTributeDock(true)}
function refreshTributeNotice(warning:TributeReport|null){
  const notice=el('tribute-notice')
  notice.hidden=!showTributePopup(world,warning)
  if(notice.hidden||!warning)return
  const title=el('tribute-notice-title'),text=el('tribute-notice-text')
  const label=warning.day+'일 차 공물 · 마감 하루 전'
  const details=tributeWarningCopy(warning).replace('마감까지 하루 이내 · ','')
  if(title.textContent!==label)title.textContent=label
  if(text.textContent!==details)text.textContent=details
}
function refreshExpeditionTribute(card:HTMLElement,warning:TributeReport|null){
  const report=warning??tributeReport(world)
  const reward=earlyTributeTickets(world)
  const locked=earlyTributeNeedsHousing(world)
  const signature=JSON.stringify([report,!!warning,reward,world.recruitTickets??0,locked])
  if(card.dataset.signature===signature)return
  card.dataset.signature=signature
  card.replaceChildren(make('p',report.day+'일 차 공물'))
  if(warning)card.append(make('p',tributeWarningCopy(warning),'tribute-panel-warning'))
  card.append(tributeDetails(report))
  const pay=body.querySelector<HTMLButtonElement>('[data-expedition-pay]')
  if(pay)pay.disabled=locked||world.over
  if(locked)card.append(make('small',housingTributeNote,'tribute-ticket-reward'))
  else if(!world.over)card.append(make('small','지금 납부 시 뽑기권 +'+reward+'장 · 보유 '+(world.recruitTickets??0)+'장','tribute-ticket-reward'))
}
function expedition(){
  show('드래곤 공물과 탐사')
  const row=make('div',undefined,'row')
  const tribute=make('div',undefined,'stack')
  tribute.dataset.tributeLive=''
  refreshExpeditionTribute(tribute,tributeWarning(world))
  body.append(tribute)
  const pay=button('지금 공물 납부',()=>{
    const reward=offerTribute()
    if(reward===undefined){
      const missing=tributeReport(world).resources.filter(item=>item.missing>0)
      feedback(missing.length?missing.map(item=>item.name+' '+item.missing+'개 부족').join(' · '):'종료된 회차에서는 공물을 납부할 수 없습니다.')
    }else panel.close()
  },'primary')
  pay.dataset.expeditionPay=''
  pay.disabled=earlyTributeNeedsHousing(world)||world.over
  row.append(pay,button('새로고침',expedition))
  body.append(row,make('small','공물은 창고에서 먼저 따로 떼고, 운반팀이 제단에 쌓습니다. 마감에는 제단과 창고의 공물을 자동 납부합니다. 현장 적치물은 제외됩니다. 1배속에서 하루는 '+roundDayLength(world)+'초입니다.'))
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
  const revive=button('부활 · 구리괴 1개',()=>{
    if(resurrect(world,legacy)){commit(expedition);return}
    feedback('예비 직책자 슬롯과 계승 직책자, 제단, 구리괴 1개를 확인하세요.')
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
function fieldActivity(){
  show('팀별 현장 작업')
  const list=make('div',undefined,'field-details')
  body.append(list)
  refreshFieldActivity(list)
  panel.scrollTop=0
}
el('field-idle').onclick=fieldActivity
function refreshFieldActivity(list:HTMLElement,unassigned=idleActivity(world).unassigned){
  const teams=teamActivity(world)
  const live=paused?[]:activeMiningRates(world)
  const rateByTeam=new Map(teams.map(({id,role})=>{
    const lines:string[]=[]
    const mine=miningRateText(live.filter(row=>row.team===id))
    if(mine)lines.push(mine)
    if(role==='haul')lines.push(teamWalkingText(world,id,paused))
    if(!paused){
      const dig=fieldDigText(world,id)
      if(dig)lines.push(dig)
      if(role==='build')lines.push(...fieldBuildText(world,id))
    }
    return [id,lines] as const
  }))
  const signature=JSON.stringify([unassigned,teams,[...rateByTeam]])
  if(list.dataset.signature===signature)return
  if(!list.dataset.signature)list.dataset.teamOrder=waitingTeamsFirst(teams).map(team=>team.id).join(',')
  list.dataset.signature=signature
  // Keep the same order once open, even when a team starts or finishes work.
  const order=new Map(list.dataset.teamOrder!.split(',').map((id,index)=>[Number(id),index]))
  teams.sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity))
  const rows=document.createDocumentFragment()
  rows.append(make('p','미배치 '+unassigned+'명'))
  for(const {id,name,role,workers,status,waiting} of teams){
    const row=make('div',undefined,'field-team org-role-'+(role??'idle'))
    const heading=make('div',undefined,'field-team-title')
    const counts=make('div',undefined,'field-team-counts')
    if(waiting){
      row.classList.add(waiting===workers?'field-team-all-waiting':'field-team-part-waiting')
      counts.append(make('span',waiting===workers?'전원 대기':'대기 '+waiting+'명','field-waiting-label'))
    }
    counts.append(make('span',workers+'명'))
    heading.append(make('b',name),counts)
    row.append(heading,make('span',status,'field-team-status'))
    for(const pace of rateByTeam.get(id)??[]){
      const speed=make('strong',pace,'field-production-rate')
      speed.title='게임 시간 기준'
      row.append(speed)
    }
    rows.append(row)
  }
  if(!teams.length)rows.append(make('small','등록된 팀이 없습니다.'))
  const scrollTop=panel.scrollTop
  list.replaceChildren(rows)
  if(panel.scrollTop!==scrollTop)panel.scrollTop=scrollTop
}
function refreshIdleHud(){
  const {unassigned,teams}=idleActivity(world)
  const summary=el('field-idle')
  const visible=teams.slice(0,2)
  const signature=JSON.stringify([unassigned,teams.length,visible])
  if(summary.dataset.signature!==signature){
    summary.dataset.signature=signature
    el('field-idle-title').textContent=unassigned?'미배치 '+unassigned+'명':teams.length?'대기 팀 '+teams.length+'곳':'대기 인부 없음'
    el('field-idle-more').textContent=teams.length>visible.length?'+'+(teams.length-visible.length)+'팀':''
    el('field-idle-teams').replaceChildren(...visible.map(({name,workers,waiting})=>{
      const line=make('span',undefined,'idle-hud-team')
      line.append(make('b',name),make('span',workers===waiting?'작업 없음':'대기 '+waiting+'명'))
      return line
    }))
  }
  const details=panel.open?body.querySelector<HTMLElement>('.field-details'):null
  if(details)refreshFieldActivity(details,unassigned)
}
let workSignature=''
const workState=()=>world.orders.map(o=>[o.id,o.target,Boolean(o.paused),isDigOrder(o)&&Boolean(o.waiting),isDigOrder(o)?o.blockedBy?.join(','):''].join('/')).join('|')
const workBore=(id:number)=>world.orders.find(o=>o.kind==='bore'&&o.digId===id)
function workOrderRank(order:Order){
  if(order.paused)return 2
  return isDigOrder(order)&&order.waiting&&(!workBore(order.id)||workBore(order.id)?.paused)?0:1
}
function orderProgress(order:Order){
  if(order.kind==='tunnel'){
    const tunnel=world.tunnels.find(t=>t.id===order.id)
    const total=tunnel?.path.at(-1)?.distance??0
    return total>0?Math.min(100,Math.floor(tunnel!.opened/total*100)):0
  }
  if(order.kind==='room')return Math.floor(100*order.cells.filter(id=>world.cells[id]?.room).length/Math.max(1,order.cells.length))
}

function miningAccessLabel(access:ReturnType<typeof miningAccess>){
  if(access==='no-face')return '터널을 더 파야 해요'
  if(access==='no-route')return '광맥까지 통로 연결 필요'
  if(access==='no-worker')return '채굴 인부 없음'
  if(access==='full')return '적치 공간 가득'
  return ''
}

function refreshWorkOrders(board:HTMLElement){
  const readings=paused?[]:activeMiningRates(world)
  const excavating=new Map((paused?[]:activeDigRates(world)).map(row=>[row.order,row.speed]))
  const active=new Map<number,Set<string>>()
  for(const worker of world.workers){
    const work=workerToolWork(worker)
    if(!work||!('order' in work))continue
    const names=active.get(work.order)??new Set<string>()
    names.add(world.teams.find(t=>t.id===worker.team)?.name??worker.name)
    active.set(work.order,names)
  }
  let blocked=0,working=0,pausedCount=0,queued=0
  for(const row of board.querySelectorAll<HTMLDetailsElement>('[data-order-id]')){
    const order=world.orders.find(o=>o.id===Number(row.dataset.orderId))
    if(!order)continue
    const bore=isDigOrder(order)?workBore(order.id):undefined
    const teams=active.get(bore?.id??order.id)
    const names=isDigOrder(order)&&order.waiting?[...new Set((order.blockedBy??[]).map(id=>world.veins[id]).filter(Boolean).map(v=>oreNames[v.ore]))]:[]
    const rank=workOrderRank(order)
    const miningWait=order.kind==='mine'&&!teams?.size&&!order.paused?
      miningAccessLabel(miningAccess(world,order.vein,order.target,order.excludedTeams)):''
    const status=order.paused?'일시정지':rank===0?bore?.paused?'관통 일시정지':(names.slice(0,1)[0]??'광맥')+'에 막힘':
      bore?'관통 '+(teams?.size?'채굴 중':'대기'):teams?.size?'작업 중':miningWait||'대기'
    const chip=row.querySelector<HTMLElement>('.work-status')!
    row.dataset.state=order.paused?'paused':rank===0||miningWait?'blocked':teams?.size?'active':'waiting'
    if(chip.textContent!==status)chip.textContent=status
    if(rank===0||miningWait)blocked++
    else if(order.paused)pausedCount++
    else if(teams?.size)working++
    else queued++
    const name=row.querySelector<HTMLElement>('.work-assigned')!
    const text=teams?.size?[...teams].slice(0,2).join(' · ')+(teams.size>2?' 외 '+(teams.size-2)+'팀':''):name.dataset.fallback!
    if(name.textContent!==text)name.textContent=text
    const pace=row.querySelector<HTMLElement>('.work-production-rate')
    const digSpeed=excavating.get(order.id)
    const rate=digSpeed?'굴착 '+rateNumber(digSpeed/cellSize)+'칸/초':miningRateText(readings.filter(sample=>sample.order===(bore?.id??order.id)))
    if(pace&&pace.textContent!==rate)pace.textContent=rate
    if(pace)pace.hidden=!rate
    const percent=orderProgress(order)
    if(percent!==undefined){
      const meter=row.querySelector<HTMLProgressElement>('progress')!
      const value=row.querySelector<HTMLElement>('.work-percent')!
      if(meter.value!==percent)meter.value=percent
      if(value.textContent!==percent+'%')value.textContent=percent+'%'
    }
  }
  for(const [kind,count] of Object.entries({blocked,working,paused:pausedCount,queued})){
    const text=board.querySelector<HTMLElement>('[data-work-count="'+kind+'"]')!
    if(text.textContent!==String(count))text.textContent=String(count)
    text.parentElement!.hidden=!count
  }
}

function workOrders(openId?:number){
  const previous=body.querySelector('.work-board')
  const scroll=previous?panel.scrollTop:0
  const opened=new Set([...(previous?.querySelectorAll<HTMLDetailsElement>('details[open]')??[])].map(el=>Number(el.dataset.orderId)))
  if(openId!==undefined)opened.add(openId)
  show('작업 현황')
  workSignature=workState()
  const board=make('section',undefined,'work-board')
  const toolbar=make('div',undefined,'work-toolbar')
  const counts=make('div',undefined,'work-counts')
  for(const [id,label] of [['working','작업 중'],['blocked','막힘'],['queued','대기'],['paused','일시정지']]){
    const chip=make('span',label)
    const count=make('b','0')
    count.dataset.workCount=id
    chip.append(count);counts.append(chip)
  }
  toolbar.append(counts,button('팀별 현황',fieldActivity))
  board.append(toolbar)
  const orders=world.orders.filter(order=>order.kind!=='bore'||!world.orders.some(other=>other.id===order.digId&&isDigOrder(other)))
  orders.sort((a,b)=>workOrderRank(a)-workOrderRank(b)||a.id-b.id)
  if(!orders.length)board.append(make('p','등록된 굴착·채굴 작업이 없어요.','work-empty'))
  for(const order of orders){
    const dig=isDigOrder(order)?order:null
    const bore=dig?workBore(dig.id):undefined
    const ore=order.kind==='mine'?world.veins[order.vein]?.ore:undefined
    const kind=order.kind==='mine'?(oreNames[ore??0]??'광석')+' 채굴':order.kind==='bore'?'관통 채굴':order.kind==='tunnel'?'터널 굴착':'방 굴착'
    const row=make('details',undefined,'work-row')
    row.dataset.orderId=String(order.id)
    row.open=opened.has(order.id)
    const summary=make('summary')
    const icon=make('span',dig?'⛏':'◆','work-icon')
    icon.setAttribute('aria-hidden','true')
    if(ore!==undefined)icon.classList.add('ore-'+ore)
    const identity=make('span',undefined,'work-identity')
    const assigned=make('small',undefined,'work-assigned')
    const candidates=world.specializedRoles||order.kind==='mine'?teamsForOrder(world,order.kind,ore):world.teams
    const excluded=order.kind==='mine'?order.excludedTeams??[]:[]
    const staffed=candidates.filter(team=>!excluded.includes(team.id)&&teamSize(world,team.id)>0)
    const allCaption=order.kind==='mine'||order.kind==='bore'?'모든 적합 채굴팀':world.specializedRoles?'모든 터널굴착팀':'모든 적합 팀'
    assigned.dataset.fallback=order.target==='all'?(staffed.length===1?staffed[0].name:excluded.length?'적합 채굴팀 · '+excluded.length+'팀 제외':allCaption):
      (world.teams.find(t=>'t'+t.id===order.target)?.name??world.workers.find(w=>'w'+w.id===order.target)?.name??'배정 대상 없음')
    identity.append(make('strong',kind),assigned)
    if(order.kind==='mine'||order.kind==='bore'||order.kind==='tunnel'){
      const speed=make('small',undefined,'work-production-rate')
      speed.title='현재 작업 속도 · 게임 시간'
      identity.append(speed)
    }
    const status=make('span',undefined,'work-status')
    summary.append(icon,identity,status)
    if(dig){
      const progress=make('span',undefined,'work-progress')
      const bar=make('progress')
      bar.max=100
      bar.setAttribute('aria-label',kind+' 진행률')
      progress.append(bar,make('b',undefined,'work-percent'))
      summary.append(progress)
    }
    const controls=make('div',undefined,'work-controls')
    if(order.kind!=='bore'){
      const teamSelect=make('select')
      teamSelect.setAttribute('aria-label','작업 배정 팀')
      teamSelect.add(new Option(allCaption,'all'))
      for(const team of candidates)teamSelect.add(new Option(team.name,'t'+team.id))
      if(![...teamSelect.options].some(o=>o.value===order.target))teamSelect.add(new Option('개별 기존 배정',order.target))
      teamSelect.value=order.target
      teamSelect.onchange=()=>{if(setOrderTarget(world,order.id,teamSelect.value))commit(workOrders)}
      controls.append(teamSelect)
    }
    if(dig?.waiting&&!bore)controls.append(button('관통 채굴',()=>{
      if(confirm('부딪힌 광석을 채굴해 통로를 뚫을까요?')&&addBoreOrder(world,order.id))commit(workOrders)
    },'primary'))
    controls.append(button(order.paused?'재개':'일시정지',()=>{
      if(setOrderPaused(world,order.id,!order.paused))commit(workOrders)
    }),button('작업 취소',()=>{
      if(confirm(dig?'작업을 취소할까요? 이미 굴착한 통로는 남습니다.':'채굴을 취소할까요?')&&cancelOrder(world,order.id))commit(workOrders)
    },'work-cancel'))
    if(bore){
      controls.append(button(bore.paused?'관통 재개':'관통 일시정지',()=>{
        if(setOrderPaused(world,bore.id,!bore.paused))commit(workOrders)
      }),button('관통 취소',()=>{
        if(confirm('관통 채굴을 취소할까요?')&&cancelOrder(world,bore.id))commit(workOrders)
      },'work-cancel'))
    }
    row.append(summary,controls)
    board.append(row)
  }
  body.append(board)
  refreshWorkOrders(board)
  panel.scrollTop=scroll
  if(openId!==undefined)board.querySelector('[data-order-id="'+openId+'"]')?.scrollIntoView({block:'nearest'})
}

function gameOver(){
  show('게임오버 · 드래곤 공물 미납')
  const failure=world.tributeFailure
  const report=failure??tributeReport(world)
  body.append(make('p',report.day+'일 차에 마감되었습니다. · 최고 생존 '+formatTime(best)))
  if(!failure){
    body.append(make('small',report.resources.some(item=>item.missing>0)
      ?'이전 버전의 종료 기록입니다. 아래는 저장된 창고 재고를 기준으로 계산한 값입니다.'
      :'이전 버전의 종료 기록입니다. 저장된 재고는 충분했지만 당시에는 공물 납부 버튼을 눌러야 했습니다.'))
  }
  body.append(tributeDetails(report))
  body.append(make('h3','영구 계승 명부'))
  body.append(legacy?legacyCard(legacy):make('small','등록된 직책자가 없습니다.'))
  const candidates=world.officers.slice().sort((a,b)=>b.profile.rarity-a.profile.rarity||a.id-b.id)
  const section=make('section',undefined,'legacy-picker')
  section.setAttribute('aria-label','계승 후보')
  const gallery=make('div',undefined,'legacy-gallery')
  const pages=make('div',undefined,'legacy-pages')
  const detail=make('div',undefined,'legacy-picker-detail')
  let page=0,selected:number|undefined
  const pageSize=8
  const total=Math.ceil(candidates.length/pageSize)
  function renderSelection(){
    const officer=candidates.find(o=>o.id===selected)
    for(const card of gallery.querySelectorAll<HTMLButtonElement>('button'))
      card.setAttribute('aria-pressed',String(Number(card.dataset.officer)===selected))
    detail.replaceChildren()
    if(!officer)return
    const entry=snapshot(officer)
    const apply=button(legacy?'기존 계승 직책자 교체':'이 직책자를 계승',()=>{
      if(legacy&&!confirm('기존 명부 직책자 '+legacy.name+'의 기록이 영구 소멸합니다. 교체할까요?'))return
      if(!remember(entry)){feedback('계승 명부를 저장할 수 없습니다.');return}
      gameOver();feedback('계승 직책자를 저장했습니다.')
    })
    detail.append(legacyCard(entry),apply)
  }
  function renderPage(){
    gallery.replaceChildren(...candidates.slice(page*pageSize,(page+1)*pageSize).map(officer=>{
      const card=button('',()=>{selected=officer.id;renderSelection();detail.scrollIntoView({block:'nearest'})},'legacy-choice')
      card.dataset.officer=String(officer.id)
      card.setAttribute('aria-pressed',String(officer.id===selected))
      card.append(collectible(officer,'','roster'))
      return card
    }))
    previousPage.disabled=page===0
    nextPage.disabled=page+1>=total
    pageNumber.textContent=(page+1)+' / '+total
  }
  const previousPage=button('이전',()=>{page--;renderPage()})
  const nextPage=button('다음',()=>{page++;renderPage()})
  const pageNumber=make('small')
  pageNumber.setAttribute('aria-live','polite')
  pages.append(previousPage,pageNumber,nextPage)
  if(candidates.length){
    section.append(make('h3','계승 후보'),gallery)
    if(total>1)section.append(pages)
    section.append(detail)
    renderPage()
    body.append(section)
  }
  body.append(button(legacy?'계승 직책자를 유지하고 새 회차 시작':'새 회차 시작',startNewRound,'primary'))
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
  if(world.starterBeds===10&&world.specializedRoles&&world.tribute<2&&!world.over)world.starterExpansion??={}
  selectedForge='general'
  el('shift-result').hidden=true
  ensureSmeltingOrganization(world)
  ensureForgeSupplyOrganization(world)
  if(world.specializedRoles&&world.forgeSupply)world.forgeLocalStorage=true
  const updatedFoundryTeams=initializeFoundryTeams(world)
  const released=releaseExcessSmeltingWorkers(world)
  clearOreDiscovery()
  manage.reset()
  selectDeposit(null)
  paused=false;speed=1;simulationFrames.reset()
  el('pause').textContent='Ⅱ'
  el('pause').setAttribute('aria-label','일시정지')
  el('speed').textContent='1×'
  el('pan').click()
  if(scene.cameras?.main)scene.resetView()
  hud()
  if(world.over)gameOver()
  else panel.close()
  if(released||updatedFoundryTeams)persist()
  return released
}

function startNewRound(){
  if(!backupCurrent())return
  const next=createCampaignWorld()
  try{writeRound(localStorage,next)}
  catch{feedback('새 회차를 저장할 수 없습니다. 현재 회차와 백업을 보존했습니다.');return}
  best=Math.max(best,Math.floor(world.time))
  loadRound(next)
  persist()
  message('이전 회차를 백업하고 새 회차를 시작했습니다.')
}
paintToolbar(el('game-tools'))
el('org').onclick=manage.org;el('roster').onclick=manage.officers;el('market').onclick=market;el('forge').onclick=forge;el('recruit').onclick=()=>manage.recruitment()
el('expedition').onclick=()=>toggleTributeDock(Boolean(el('tribute-dock').hidden))
el('work').onclick=()=>workOrders()
el('construction').onclick=construction
panel.addEventListener('cancel',event=>{if(world.over)event.preventDefault()})
panel.addEventListener('close',()=>{if(!panel.open)delete panel.dataset.recruiting})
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
    const released=loadRound(loaded.world)
    message(released?smelterOverflow(released):'저장 데이터를 불러왔습니다.')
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
    const released=loadRound(saved)
    message(released?smelterOverflow(released):'백업 회차를 불러왔습니다.')
  }),button('새 회차 시작',()=>{
    if(confirm('현재 회차를 백업하고 새 지하 요새를 시작할까요?'))startNewRound()
  }))
  const goHome=button('홈 화면으로',()=>{
    if(persist(true)){panel.close();renderHome(true)}
    else feedback('저장하지 못했어요. 홈으로 돌아가기 전에 저장 공간을 확인하세요.')
  })
  const restoreTutorial=button('튜토리얼 다시 켜기',()=>{
    if(!reenableTutorial(world))return
    panel.close()
    persist();hud()
    message('튜토리얼을 다시 켰어요. 이미 마친 단계와 보상은 그대로예요.')
  })
  body.append(make('p',(el('build-label').textContent||'개발 빌드')+' · 저장 형식 v'+world.version+' · 최고 생존 '+formatTime(best)),current,backup,restoreTutorial,goHome)
  if(startup.notice)body.append(make('small',startup.notice))
}
// Match the silhouettes used in the warehouse cutaway. Shape and color
// both distinguish each kind even when the on-screen names are removed.
const resourceShapes=[
  'M1 13 8 2 15 13Z',                              // gold
  'M2 2h12v12H2Z',                                 // iron
  'M14 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',          // copper
  'M9 10a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM15 5a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z', // coal
  'M1 13 5 4 9 5 15 13Z',                          // stone
  'M8 0 15 8 8 16 1 8Z',                           // dream mineral
  'M2 11h4v3H2ZM6 7h4v4H6ZM10 2h4v4h-4Z',          // soil
]
function resourceIcon(i:number){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 16 16')
  svg.setAttribute('aria-hidden','true')
  const shape=document.createElementNS(svg.namespaceURI,'path')
  shape.setAttribute('d',resourceShapes[i])
  shape.setAttribute('fill','#'+warehouseFillColors[i].toString(16).padStart(6,'0'))
  svg.append(shape)
  return svg
}
function resourceGroup(label:string,kind:string,parent=el('resources')){
  const group=make('div',undefined,'resource-group resource-group-'+kind)
  group.setAttribute('role','group')
  group.setAttribute('aria-label',label)
  parent.append(group)
  return group
}
function resourceBadge(group:HTMLElement,name:string,icon:SVGSVGElement){
  const item=make('div',undefined,'badge')
  const quantity=make('strong')
  item.setAttribute('role','img')
  item.title=name
  item.append(icon,quantity)
  group.append(item)
  return {item,name,quantity}
}
function housingCapacityIcon(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 18 18')
  svg.setAttribute('aria-hidden','true')
  const house=document.createElementNS(svg.namespaceURI,'path')
  house.setAttribute('d','M1.5 8 9 2l7.5 6M3.5 7v8.5h11V7')
  house.setAttribute('fill','none')
  house.setAttribute('stroke','currentColor')
  house.setAttribute('stroke-width','1.6')
  house.setAttribute('stroke-linecap','round')
  house.setAttribute('stroke-linejoin','round')
  const worker=document.createElementNS(svg.namespaceURI,'path')
  worker.setAttribute('d','M9 7.5a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2ZM6 14a3 2.8 0 0 1 6 0Z')
  worker.setAttribute('fill','currentColor')
  svg.append(house,worker)
  return svg
}
const rawGroup=resourceGroup('원자재 보유량','raw')
const stockSummary=make('div',undefined,'resource-stock-summary')
el('resources').append(stockSummary)
const ingotGroup=resourceGroup('주괴 보유량','ingots',stockSummary)
const badges=resources.map((name,i)=>resourceBadge(rawGroup,name,resourceIcon(i)))
const ingotBadges=ingotNames.map((name,i)=>resourceBadge(ingotGroup,name,ingotIcon(i)))
const housingBadge=resourceBadge(stockSummary,'인부 / 숙소 정원',housingCapacityIcon())
housingBadge.item.classList.add('badge-housing')
function updateHousingBadge(){
  const workers=world.workers.length,capacity=housingCapacity(world)
  const text=workers+'/'+capacity
  if(housingBadge.quantity.textContent===text)return
  housingBadge.quantity.textContent=text
  const label='인부 '+workers+'명 / 숙소 정원 '+capacity+'명'
  housingBadge.item.setAttribute('aria-label',label)
  housingBadge.item.title=label
  housingBadge.item.classList.toggle('badge-housing-over',workers>capacity)
}
function updateResourceBadges(values:readonly number[],views:ReturnType<typeof resourceBadge>[]){
  for(const [i,{item,name,quantity}] of views.entries()){
    const text=String(values[i]??0)
    if(quantity.textContent===text)continue
    item.dataset.empty=String(text==='0'&&name!=='흙')
    quantity.textContent=text
    item.setAttribute('aria-label',name+' '+text+'개')
  }
}
function selectDepositOnMap(id:number|null){
  if(id!==null&&scene.mode==='mine'){
    const team=tutorialMineTeam(world,id)
    if(team&&assignMineOrder(world,id,'t'+team.id)){
      selectDeposit(null)
      clearOreDiscovery()
      persist()
      hud()
      message(team.name+' · '+oreNames[world.veins[id].ore]+' 채굴 시작')
      return
    }
  }
  selectDeposit(id)
}
function selectDeposit(id:number|null){
  if(selectedDeposit!==id)el<HTMLSelectElement>('deposit-team').value=''
  selectedDeposit=id
  depositInfo()
}
el('close-deposit').onclick=()=>selectDeposit(null)
function depositInfo(){
  const vein=selectedDeposit===null?undefined:world.veins[selectedDeposit]
  el('deposit-card').hidden=!vein?.discovered
  refreshMiningReminder()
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
  const canAssign=!world.over&&vein.remaining>0&&!ordered
  el('deposit-assignment').hidden=!canAssign
  const select=el<HTMLSelectElement>('deposit-team')
  const candidates=canAssign?teamsForOrder(world,'mine',vein.ore).map(team=>({
    value:'t'+team.id,name:team.name,count:teamSize(world,team.id)
  })):[]
  const staffed=candidates.filter(team=>team.count>0)
  if(canAssign){
    const signature=JSON.stringify(candidates)
    if(select.dataset.signature!==signature){
      const previous=select.value
      const placeholder=new Option(!candidates.length?'채굴 가능 팀 없음':!staffed.length?'배치된 인부 없음':'팀 선택','')
      placeholder.disabled=true
      select.replaceChildren(placeholder,...candidates.map(team=>{
        const option=new Option(team.name+' · '+team.count+'명',team.value)
        option.disabled=team.count===0
        return option
      }))
      select.dataset.signature=signature
      select.value=previous
    }
    if(!staffed.some(team=>team.value===select.value))select.value=staffed.length===1?staffed[0].value:''
    select.disabled=!staffed.length
  }
  const assigned=ordered&&(ordered.target==='all'?(ordered.kind==='mine'&&ordered.excludedTeams?.length?
    '적합 채굴팀 · '+ordered.excludedTeams.length+'팀 제외':'모든 적합 채굴팀'):world.teams.find(team=>'t'+team.id===ordered.target)?.name)
  const mine=el<HTMLButtonElement>('deposit-mine')
  const switching=()=>!!select.value&&world.orders.some(o=>o.kind==='mine'&&(o.target===select.value||
    o.target==='all'&&!o.excludedTeams?.includes(Number(select.value.slice(1)))&&world.workers.some(worker=>{
      const work=workerToolWork(worker)
      return 't'+worker.team===select.value&&work?.kind==='mine'&&work.order===o.id
    })))
  const updateAction=()=>{
    const target=ordered?.target??(select.value||'all')
    const access=world.over||vein.remaining===0||active||ordered?.paused?'ready':miningAccess(world,vein.id,target,
      ordered?.kind==='mine'?ordered.excludedTeams:undefined)
    const reason=miningAccessLabel(access)
    const status=world.over?'회차 종료':vein.remaining===0?'고갈됨':ordered?.paused?'일시정지':active?'채굴 중':
      !candidates.length&&!ordered?'채굴 가능한 팀이 없어요':reason||(ordered?'채굴 등록됨':'채굴 가능')
    const pace=paused?'':miningRateText(activeMiningRates(world).filter(row=>row.vein===vein.id))
    const line=[status,assigned,pace].filter(Boolean).join(' · ')
    const statusElement=el('deposit-status')
    if(statusElement.textContent!==line)statusElement.textContent=line
    const blocked=access==='no-face'||access==='no-route'
    mine.disabled=world.over||vein.remaining===0||(!ordered&&(blocked||!staffed.some(team=>team.value===select.value)))
    const label=ordered?'채굴 현황 보기':blocked?'굴착 필요':switching()?'이 광맥으로 전환':'채굴 시작'
    if(mine.textContent!==label)mine.textContent=label
    miningLesson.hidden=!canAssign||miningTutorialVein(world)!==vein.id
    if(!miningLesson.hidden){
      const lessonAccess=staffed.length?access:'no-worker'
      const instruction=miningTutorialCopy({access:lessonAccess,chosen:!!select.value,tunnelBlocked:!!obstructedTutorialOrder(world,vein.id)})
      setText(miningLesson,instruction)
    }
  }
  updateAction()
  select.onchange=updateAction
  mine.onclick=()=>{
    if(ordered){workOrders(ordered.id);return}
    const team=staffed.find(team=>team.value===select.value)
    const changedMine=switching()
    if(team&&assignMineOrder(world,vein.id,team.value)){
      persist()
      hud()
      message(team.name+' → '+oreNames[vein.ore]+(changedMine?' 전환':' 채굴'))
    }else depositInfo()
  }
}
const discoveryNotice=el('ore-discovery')
const miningLesson=make('small',undefined,'mining-lesson')
miningLesson.hidden=true
el('deposit-card').insertBefore(miningLesson,el('deposit-assignment'))
const miningReminder=button('첫 채굴 안내 ›',()=>{
  const id=miningTutorialVein(world)
  if(id!==undefined)openMiningLesson(id)
})
miningReminder.id='mining-tutorial-reminder'
miningReminder.hidden=true
el('activity').append(miningReminder)
let shownVein:number|null=null
function refreshMiningReminder(){
  const id=miningTutorialVein(world)
  miningReminder.hidden=id===undefined||id===selectedDeposit||!discoveryNotice.hidden
  el('ore-mine').toggleAttribute('data-first-ore-highlight',id!==undefined&&scene.mode!=='mine')
  el('ore-discovery-open').toggleAttribute('data-first-ore-highlight',id!==undefined&&shownVein===id&&!discoveryNotice.hidden)
}
function openMiningLesson(id:number){
  el('ore-mine').click()
  if(miningTutorialVein(world)!==id)selectDeposit(id)
  clearOreDiscovery()
}
function clearOreDiscovery(){
  discoveryNotice.hidden=true
  shownVein=null
  refreshMiningReminder()
}
el('ore-discovery-close').onclick=clearOreDiscovery
el('ore-discovery-open').onclick=()=>{
  if(shownVein!==null)openMiningLesson(shownVein)
}
function refreshOreNotice(){
  const found=takeOreDiscoveries(world)
  if(!found.length||world.over)return
  const names=[...new Set(found.map(({veinId})=>oreNames[world.veins[veinId].ore]))]
  const lesson=miningTutorialVein(world)
  const first=lesson!==undefined&&found.some(entry=>entry.veinId===lesson)
  shownVein=first?lesson:found[found.length-1].veinId
  setText(el('ore-discovery-open'),first?'광석 채굴':'광맥 보기')
  el('ore-discovery-text').textContent=names.join(' · ')+' 발견! '+(first?'‘광석 채굴’을 누른 뒤, 지도에서 빛나는 광맥을 눌러요.':'부딪힌 굴착만 멈췄어요.')
  discoveryNotice.hidden=false
  refreshMiningReminder()
  persist()
}
let resultTimer=0
function setText(element:HTMLElement,text:string){
  if(element.textContent!==text)element.textContent=text
}
function showShiftResult(first:boolean,automatic:boolean,reward:number){
  const result=el('shift-result')
  setText(result.querySelector('strong')!,first?'첫 공물 납부 완료':'공물 납부 완료')
  setText(result.querySelector('small')!,reward?'직책자 뽑기권 +'+reward+'장':automatic?'드래곤이 마감에 공물을 가져갔어요':'드래곤이 공물을 가져갔어요')
  result.hidden=false
  clearTimeout(resultTimer)
  resultTimer=window.setTimeout(()=>{result.hidden=true},4600)
}
function offerTribute(){
  const first=world.tribute===0,tickets=world.recruitTickets??0
  if(!offerEarlyTribute(world))return
  scene.focusTributeVisit()
  const reward=(world.recruitTickets??0)-tickets
  showShiftResult(first,false,reward)
  persist();hud()
  return reward
}
let tributeDockTrigger:HTMLElement|undefined
function toggleTributeDock(showDock:boolean,trigger=el('expedition')){
  const dock=el('tribute-dock')
  const open=showDock&&!world.over
  dock.hidden=!open
  el('expedition').setAttribute('aria-expanded',String(open))
  el('tribute-summary').setAttribute('aria-expanded',String(open))
  const tip=el('tribute-guide-tip')
  if(open){
    tributeDockTrigger=trigger
    selectDeposit(null)
    const report=tributeReport(world)
    const phase=firstShiftFor(report)
    if(phase==='offer'){
      const need=report.resources.map(item=>item.name+' '+item.required+'개').join(' · ')
      const automatic=!world.specializedRoles?' 마감에 자동으로 납부해요.':' 마감에 자동으로 바쳐요.'
      setText(tip,report.day+'일 차까지 '+need+'. '+(world.specializedRoles?'운반팀이 준비하고':'재료가 모이면')+automatic)
      tip.hidden=false
      world.tutorial='done'
      refreshFirstShift(report)
      persist()
    }
    refreshTributeDock(report)
  }else tip.hidden=true
}
el('tribute-summary').onclick=()=>{
  const opening=Boolean(el('tribute-dock').hidden)
  toggleTributeDock(opening,el('tribute-summary'))
  if(opening)el('tribute-dock-close').focus({preventScroll:true})
}
function focusTributeDockTrigger(){
  const trigger=tributeDockTrigger
  ;(trigger&&trigger.offsetWidth?trigger:el('expedition')).focus({preventScroll:true})
}
el('tribute-dock-close').onclick=()=>{
  toggleTributeDock(false)
  focusTributeDockTrigger()
}
el('tribute-dock').addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();el('tribute-dock-close').click()}
})
el('tribute-dock-details').onclick=expedition
el('tribute-dock-pay').onclick=()=>{
  if(offerTribute()!==undefined){
    toggleTributeDock(false)
    focusTributeDockTrigger()
  }
}
function refreshTributeSummary(report:TributeReport){
  const summary=el('tribute-summary')
  summary.hidden=world.over
  if(world.over)return
  const items=el('tribute-summary-items')
  const signature=JSON.stringify([world.rulesVersion,report.day,...report.resources.map(({name,required,missing})=>[name,required,missing])])
  if(items.dataset.signature===signature)return
  items.dataset.signature=signature
  const labels:string[]=[]
  items.replaceChildren(...report.resources.map(({name,required,missing})=>{
    const chip=make('span',undefined,'tribute-material tribute-summary-item')
    const ready=required-missing
    const label=name+' '+ready+' / '+required+'개 · '+(missing?missing+'개 부족':'충족')
    chip.title=label
    chip.classList.toggle('ready',missing===0)
    const icon=tributeResourceIcon(name)
    if(icon)chip.append(icon)
    chip.append(make('b',ready+'/'+required))
    labels.push(label)
    return chip
  }))
  const next=upcomingTributePreview(world)
  const upcoming=el('tribute-summary-next-items'),nextDay=el('tribute-summary-next-day')
  const nextSignature=JSON.stringify(next)
  if(upcoming.dataset.signature!==nextSignature){
    upcoming.dataset.signature=nextSignature
    nextDay.textContent='다음 '+next.day+'일 차'
    upcoming.replaceChildren(...next.resources.map(({name,required})=>{
      const chip=make('span',undefined,'tribute-material tribute-summary-item')
      chip.title=name+' '+required+'개'
      const icon=tributeResourceIcon(name)
      if(icon)chip.append(icon)
      chip.append(make('b',String(required)))
      return chip
    }))
  }
  const nextLabel=next.resources.map(({name,required})=>name+' '+required+'개').join(', ')
  summary.setAttribute('aria-label',report.day+'일 차 공물: '+labels.join(', ')+'. 다음 '+next.day+'일 차 공물: '+nextLabel+'. 공물 현황 보기')
}
const housingTributeNote='숙소 짓기 → 인부 1명 모집 → 굴착팀 배치 후 미리 낼 수 있어요. 마감에는 자동으로 납부해요.'
function refreshTributeDock(report:TributeReport){
  const dock=el('tribute-dock')
  if(dock.hidden)return
  if(world.over){toggleTributeDock(false);return}
  setText(el('tribute-dock-day'),report.day+'일 차 · '+formatTime(Math.ceil(timeRemaining(world))))
  const rows=el('tribute-dock-rows')
  const signature=JSON.stringify(report.resources)
  if(rows.dataset.signature!==signature){
    rows.dataset.signature=signature
    rows.replaceChildren(...report.resources.map(item=>{
      const row=make('div',undefined,'tribute-dock-row')
      row.classList.toggle('ready',item.missing===0)
      const material=make('span',undefined,'tribute-material')
      const icon=tributeResourceIcon(item.name)
      if(icon)material.append(icon)
      material.append(make('strong',item.name+' '+item.available+' / '+item.required))
      const meter=make('meter')
      meter.max=item.required;meter.value=Math.min(item.required,item.available)
      meter.setAttribute('aria-label',item.name+' 공물 준비량')
      const placed=item.staged??0
      const status=(item.missing?item.missing+'개 부족':'준비 완료')+(placed?' · 제단 '+placed:'')
      row.append(material,make('small',status),meter)
      return row
    }))
  }
  const pay=el<HTMLButtonElement>('tribute-dock-pay')
  const lock=el('tribute-housing-lock')
  const blocked=earlyTributeNeedsHousing(world)
  lock.hidden=!blocked
  if(blocked)setText(lock,housingTributeNote)
  pay.disabled=blocked||report.resources.some(item=>item.missing>0)
}
function firstShiftFor(report:TributeReport){
  return firstShift({day:currentDay(world),over:world.over,tribute:world.tribute,tutorial:world.tutorial,
    hasTunnel:world.tunnels.length>0,digging:scene.mode==='dig',report,earlyOfferLocked:earlyTributeNeedsHousing(world)})
}
let explainedRound:World|undefined
let controlIndex=0
let guideTarget:HTMLElement|undefined
function markGuideTarget(id:string|undefined){
  const element=id?el(id):undefined
  if(guideTarget===element)return
  if(guideTarget)delete guideTarget.dataset.guideTarget
  guideTarget=element
  if(element)element.dataset.guideTarget='true'
}
function advanceControlTour(skip=false){
  if(!el('app').dataset.introTour)return
  if(skip||++controlIndex===controlTour.length){
    world.tutorialIntro=true
    persist()
    refreshFirstShift(tributeReport(world))
    guideTarget?.focus({preventScroll:true})
    return
  }
  refreshFirstShift(tributeReport(world))
  if(document.activeElement?.hasAttribute('data-guide-target')===false&&document.activeElement?.id!=='control-tour-next')
    guideTarget?.focus({preventScroll:true})
}
el('control-tour-next').onclick=()=>advanceControlTour()
el('control-tour-skip').onclick=()=>advanceControlTour(true)
el('app').addEventListener('click',event=>{
  if(!event.isTrusted||!el('app').dataset.introTour||!(event.target instanceof Element)||event.target.closest('#control-tour'))return
  event.preventDefault()
  event.stopImmediatePropagation()
  if(event.target.closest('button')===guideTarget)advanceControlTour()
},true)
el('app').addEventListener('keydown',event=>{
  if(!el('app').dataset.introTour)return
  if(event.key==='Escape'){event.preventDefault();advanceControlTour(true);return}
  if(event.key!=='Tab')return
  const controls=[guideTarget,el('control-tour-next'),el('control-tour-skip')].filter((value):value is HTMLElement=>!!value)
  const current=controls.findIndex(control=>control===document.activeElement)
  event.preventDefault()
  controls[(current<0?(event.shiftKey?controls.length-1:0):(current+(event.shiftKey?-1:1)+controls.length)%controls.length)]?.focus()
})
function refreshFirstShift(report:TributeReport){
  const guide=el('first-shift'),tour=el('control-tour'),app=el('app')
  if(explainedRound!==world){explainedRound=world;controlIndex=0}
  const intro=!homeOpen&&shouldExplainControls({day:currentDay(world),over:world.over,tribute:world.tribute,
    hasTunnel:world.tunnels.length>0,tutorial:world.tutorial,tutorialIntro:world.tutorialIntro})
  tour.hidden=!intro
  if(intro){
    const started=!app.dataset.introTour
    app.dataset.introTour=String(controlIndex+1)
    delete app.dataset.guide
    guide.hidden=true
    const item=controlTour[controlIndex]
    markGuideTarget(item.id)
    setText(el('control-tour-step'),'버튼 안내 · '+(controlIndex+1)+' / '+controlTour.length)
    setText(el('control-tour-title'),item.name)
    setText(el('control-tour-tip'),item.tip)
    setText(el('control-tour-next'),controlIndex===controlTour.length-1?'안내 끝':'다음')
    if(started)guideTarget?.focus({preventScroll:true})
    return
  }
  delete app.dataset.introTour
  const shift=firstShiftFor(report)
  const housing=housingTutorialStep(world)
  const officer=officerTutorialStep(world)
  type Journey=FirstShift|HousingTutorialStep|'officer-draw'|'officer-appoint'
  const phase:Journey|undefined=homeOpen?undefined:
    shift==='dig'||shift==='aim'?shift:
    world.tribute===0&&housing?housing:officer??housing??shift
  guide.hidden=!phase
  if(phase)app.dataset.guide=phase
  else delete app.dataset.guide
  if(!phase){markGuideTarget(undefined);return}
  const liveTarget:Partial<Record<Journey,string>>={
    'housing-build':placement?(placement.selected===undefined?undefined:'forge-place-apply'):'construction','housing-hire':'recruit','housing-assign':'org',
    'officer-draw':'recruit','officer-appoint':'org',
  }
  markGuideTarget(phase==='dig'||phase==='aim'||phase==='offer'?firstShiftTarget(phase,!el('confirm').hidden):liveTarget[phase])
  const copy:Record<Journey,[string,string,string,string]> = {
    dig:['첫 굴착','첫 터널을 파세요','아래 굴착 도구를 선택해요.','굴착 시작'],
    aim:['첫 굴착','입구에서 아래로 선을 그리세요','손을 떼고 명령 확인을 눌러요.','입구 보기'],
    offer:['첫 공물','첫 공물이 준비됐어요',report.day+'일 차 전에 미리 내면 뽑기권을 받아요.','제단 열기'],
    'housing-build':['우리 팀 늘리기 · 1 / 3','소형 숙소를 지으세요','공물 몫을 빼고 재료가 모였어요. 이 숙소만 즉시 완공돼요.','소형 숙소'],
    'housing-hire':['우리 팀 늘리기 · 2 / 3','인부 1명을 고용하세요','모집에서 일반 인부 1명을 골라요.','인부 모집'],
    'housing-assign':['우리 팀 늘리기 · 3 / 3','새 인부를 터널굴착팀에 배치하세요','조직도에서 터널굴착팀의 +를 눌러요.','팀 배치'],
    'officer-draw':['첫 직책자 · 1 / 2','뽑기권으로 직책자를 뽑으세요','모집에서 직책자 카드 1장을 열어요.','직책자 모집'],
    'officer-appoint':['첫 직책자 · 2 / 2','자동 임명으로 배치하세요','임명 전후 효과를 비교하고 적용해요.','자동 임명'],
  }
  const [step,title,tip,action]=copy[phase]
  setText(el('first-shift-step'),step)
  setText(el('first-shift-title'),title)
  setText(el('first-shift-tip'),tip)
  const control=el('first-shift-action')
  setText(control,action)
  control.classList.toggle('primary',phase!=='aim')
  control.onclick=()=>{
    if(phase==='dig'||phase==='aim'){
      scene.resetView()
      if(phase==='dig')el('dig').click()
    }else if(phase==='housing-build')housingConstruction()
    else if(phase==='housing-hire')manage.recruitment()
    else if(phase==='housing-assign')manage.org()
    else if(phase==='officer-draw')manage.tutorialOfficerRecruitment()
    else if(phase==='officer-appoint')manage.tutorialOfficerAppointment()
    else{
      toggleTributeDock(true)
      el('tribute-dock-close').focus({preventScroll:true})
    }
  }
}
el('first-shift-dismiss').onclick=()=>{
  world.tutorial='skipped'
  refreshFirstShift(tributeReport(world))
  persist()
  el(scene.mode==='dig'?'dig':'pan').focus()
}
function hud(){
  if(selectedExcavation!==undefined)refreshExcavationSelection()
  refreshBuildingPlacement()
  refreshOreNotice()
  const work=panel.open?body.querySelector<HTMLElement>('.work-board'):null
  if(work){if(workSignature!==workState())workOrders();else refreshWorkOrders(work)}
  depositInfo()
  refreshWarehouse()
  upgradePrompt.refresh()
  updateResourceBadges(world.stock,badges)
  updateResourceBadges(world.ingots,ingotBadges)
  updateHousingBadge()
  const report=tributeReport(world)
  const remaining=timeRemaining(world)
  setText(el('day'),world.over?'회차 종료':'공물 '+report.day+'일 차')
  setText(el('deadline'),world.over?'미납':formatTime(Math.ceil(remaining)))
  const warning=tributeWarning(world)
  refreshTributeNotice(warning)
  el('expedition').classList.toggle('danger',warning?.resources.some(item=>item.missing>0)??false)
  refreshTributeSummary(report)
  refreshTributeDock(report)
  refreshFirstShift(report)
  const tribute=panel.open?body.querySelector<HTMLElement>('[data-tribute-live]'):null
  if(tribute)refreshExpeditionTribute(tribute,warning)
  refreshIdleHud()
}
const upgradePrompt=upgradeConfirmation(()=>world,resourceIcon,ingotIcon)
const home=el('home-screen'),homeStatus=el('home-status')
const homeStart=el<HTMLButtonElement>('home-start'),homeLoad=el<HTMLButtonElement>('home-load')
function renderHome(focus=false){
  homeOpen=true
  simulationFrames.reset()
  el('app').inert=true
  home.hidden=false
  const saved=readGame(localStorage)
  homeLoad.disabled=!saved.world
  homeStatus.textContent=saved.world?(saved.world.over?'종료된 회차':'저장됨 · '+currentDay(saved.world)+'일 차'):
    saved.protect?'기존 저장을 읽을 수 없어 보호 중이에요.':'아직 저장한 게임이 없어요.'
  const version=el('build-label').textContent
  if(version)home.querySelector('.home-version')!.textContent=version
  if(focus)(homeLoad.disabled?homeStart:homeLoad).focus({preventScroll:true})
}
function enterHomeRound(round:World){
  homeOpen=false
  home.hidden=true
  el('app').inert=false
  const released=loadRound(round)
  if(!persist()&&!startup.protect)message('이 브라우저에 진행을 저장할 수 없어요.')
  else if(released)message(smelterOverflow(released))
  if(!world.over&&!el('app').dataset.introTour)el('pan').focus({preventScroll:true})
}
homeLoad.onclick=()=>{
  const loaded=readGame(localStorage)
  if(loaded.world)enterHomeRound(loaded.world)
  else renderHome(true)
}
homeStart.onclick=()=>{
  const saved=readGame(localStorage)
  if(saved.protect){homeStatus.textContent='기존 저장을 보호하기 위해 새 회차로 덮어쓰지 않았어요.';return}
  const next=createCampaignWorld()
  try{
    if(saved.world){
      const raw=localStorage.getItem(saveKey)
      const hasBackup=localStorage.getItem(backupKey)!==null
      if(!confirm(hasBackup?'현재 회차를 백업으로 옮기고 새 게임을 시작할까요? 이전 백업은 교체돼요.':'현재 회차를 백업하고 새 게임을 시작할까요?'))return
      if(raw===null){homeStatus.textContent='기존 회차가 바뀌었어요. 다시 시도해 주세요.';return}
      localStorage.setItem(backupKey,raw)
    }
    writeRound(localStorage,next)
  }catch{homeStatus.textContent='새 회차를 저장할 수 없어요. 기존 회차는 덮어쓰지 않았어요.';return}
  enterHomeRound(next)
}
hud()
renderHome()
new MutationObserver(()=>{const target=home.querySelector('.home-version')!;target.textContent=el('build-label').textContent})
  .observe(el('build-label'),{childList:true,characterData:true,subtree:true})
let previous=performance.now()
function frame(now:number){
  const elapsed=(now-previous)/1000
  previous=now
  if(!homeOpen&&!paused&&!world.over&&!el('app').dataset.introTour&&!(panel.open&&panel.dataset.recruiting==='true')){
    const previousTribute=world.tribute
    simulationFrames.advance(elapsed,speed,seconds=>{tick(world,seconds);return !world.over})
    if(world.over){persist();hud();gameOver()}
    else if(world.tribute!==previousTribute){
      const wasExpedition=panel.open&&el('panel-title').textContent==='드래곤 공물과 탐사'
      showShiftResult(previousTribute===0,true,0)
      persist();hud()
      if(wasExpedition){expedition();feedback('마감에 공물을 자동으로 납부했습니다.')}

    }
  }else simulationFrames.reset()
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
window.setInterval(()=>{if(!homeOpen)hud()},250)
let autosaveScheduled=false
const hasUnsavedProgress=()=>world!==lastSavedWorld||world.time!==lastSavedTime
window.setInterval(()=>{
  if(homeOpen||startup.protect||document.hidden||autosaveScheduled||!hasUnsavedProgress())return
  autosaveScheduled=true
  const autosave=()=>{
    autosaveScheduled=false
    if(!document.hidden&&hasUnsavedProgress())persist()
  }
  if('requestIdleCallback' in window)window.requestIdleCallback(autosave,{timeout:1200})
  else setTimeout(autosave,0)
},5000)
document.addEventListener('visibilitychange',()=>{if(document.hidden)persist()})
window.addEventListener('pagehide',()=>persist())
