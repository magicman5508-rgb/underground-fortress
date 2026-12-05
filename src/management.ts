import {createRecruitFilm} from './recruit-film.ts'
import {firstTicketDrawHint} from './tutorial-ticket-draw.ts'
import {appointmentChartSeats} from './appointment-chart.ts'
import {ensureOfficerTutorialTicket,finishOfficerTutorial,officerTutorialStep,tutorialOfficerId} from './tutorial-officer.ts'
import {recruitRevealTimeline,type RevealPhase} from './recruit-cinematic.ts'
import {forgeAt,forgeCrewCapacity,forgeCrewSlots,forgeKeys,forgeName,teamFoundry,type ForgeKey,smeltingWorkers} from './facilities.ts'
import {applyAutoAppointment,autoAppointmentEffects,planAutoAppointment,previewAutoAppointment} from './auto-appointment.ts'
import {organizationArt} from './organization-art.ts'
import {ingotIcon} from './forge-queue.ts'
import {appointmentProduction,compareProduction,miningRateText,rateNumber,workMeasurement} from './production-rates.ts'
import {officerPortrait} from './officer-portrait.ts'
import {coreOption,optionName,rarities,train,trainingCost,trainingResource,resolveTraining,type Profile} from './recruit.ts'
import {autoWorkerTools,equipmentOptions,equip,ingotNames,materials,spendable,snapshot,type Legacy,type Pickaxe} from './expedition.ts'
import {activeMiningRates,resources,xAt,yAt,type Part,type World} from './world.ts'
import {addTeam,changeTeamFoundry,hasTeamOfficerSlots,changeTeamJob,applyStarterRoster,planStarterRoster,nextTeamName,shownTeamEffects,teamCategories,teamPresets,appoint,appointmentImpact,batchSizes,bulkDismiss,canBulkDismiss,buildHousing,cardsMissing,comparisons,discardCards,dismiss,hireWorkers,housingTutorialStep,housingTutorialTeam,recruitToRoster,officerSlots,storePendingCards,
  canAffordHousing,canRemoveHousing,housingBuildCost,housingCapacity,housingFits,housingOccupancy,housingPlot,housingReady,housingSurfacePlots,housingTypes,jobNames,jobsFor,keepCard,moveWorkers,
  officerAt,optionActive,positionName,positions,recommendPosition,removeHousing,removePart,removeTeam,reserveCount,
  officerLimit,sortOfficers,teamCanDig,teamCanMine,teamJob,teamLimit,teamSize,traitActive,workerHireCost,workerSlotsAvailable,type Officer,type Position,type Job,type RecruitPayment,type RosterSort} from './organization.ts'

const node=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string,style?:string)=>{
  const element=document.createElement(tag)
  if(text!==undefined)element.textContent=text
  if(style)element.className=style
  return element
}
function action(label:string,run:()=>void,disabled=false){
  const button=node('button',label)
  button.disabled=disabled
  button.onclick=run
  return button
}
function select(label:string,entries:[string,string][],value?:string){
  const input=node('select')
  input.setAttribute('aria-label',label)
  for(const [id,name] of entries)input.add(new Option(name,id))
  if(value!==undefined)input.value=value
  return input
}
const percent=(value:number)=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1,signDisplay:'exceptZero'}).format(value*100)+'%'
const displayName=(officer:Officer|undefined)=>officer?officer.name+' · '+rarities[officer.profile.rarity].name:'공석'
export const pickTitle=(pick:Pickaxe)=>materials[pick.material].name+' 곡괭이 · '+rarities[pick.rarity].name
export const pickDetail=(pick:Pickaxe)=>pick.perks.map(perk=>equipmentOptions[perk.id]+' +'+perk.value+'%').join(' · ')

// Keep the visible rarity label: card borders and ranks are not color-only cues.
export function collectible(card:Pick<Officer,'id'|'name'|'profile'>,role:string,variant:'roster'|'candidate'|'detail',waiting=false,assigned=false){
  const tier=rarities[card.profile.rarity]
  const frame=node('span',undefined,'guild-card guild-card-'+variant)
  frame.style.setProperty('--guild-rarity',tier.color)
  const identity=node('span',undefined,'guild-card-identity')
  const name=node('strong',card.name,'guild-card-name')
  const rank=node('span',tier.name,'guild-card-rarity')
  const roleLabel=node('span',role,'guild-card-role')
  const badges=node('span',undefined,'guild-card-badges')
  badges.append(rank)
  const pips=node('span','◆'.repeat(card.profile.rarity+1),'guild-card-pips')
  pips.setAttribute('aria-hidden','true')
  badges.append(pips)
  if(assigned)badges.append(node('span','✓ 임명','guild-card-assigned'))
  if(waiting)badges.append(node('span','결과 대기','guild-card-pending'))
  identity.append(name,badges)
  if(role)identity.append(roleLabel)
  frame.append(officerPortrait(card.id),identity)
  return frame
}

function organizationSlot(role:string,officer?:Officer){
  const card=node('span',undefined,'org-slot'+(officer?' org-slot-filled':' org-slot-empty'))
  if(!officer){
    card.setAttribute('aria-hidden','true')
    card.title=role+' 공석'
    card.append(node('span',undefined,'org-empty-portrait'))
    return card
  }
  const tier=rarities[officer.profile.rarity]
  const details=node('span',undefined,'org-slot-text')
  const identity=node('span',undefined,'org-slot-identity')
  identity.append(node('strong',officer.name,'org-slot-name'),node('span',tier.name,'org-slot-tier'))
  details.append(node('small',role,'org-slot-role'),identity)
  card.style.setProperty('--guild-rarity',tier.color)
  card.append(officerPortrait(officer.id),details)
  return card
}

function organizationBranches(count:number){
  const branches=node('div',undefined,'org-chart-branches')
  branches.style.setProperty('--org-columns',String(Math.max(1,count)))
  if(count===1)branches.classList.add('org-chart-single')
  if(count>5)branches.classList.add('org-chart-many')
  if(!count)branches.append(node('p','표시할 파트가 없어요.','org-empty'))
  return branches
}

function organizationLeaderCard(card:HTMLElement,officer?:Officer){
  card.classList.add('org-chart-leader','org-team-toggle')
  card.append(organizationSlot('사장',officer))
  if(!officer)card.append(node('span','사장','org-chart-leader-label'))
}
function organizationPartCard(card:HTMLElement,part:Part,officer?:Officer,count?:string){
  card.classList.add('org-chart-part','org-team-toggle')
  const symbol=organizationArt(part.role)
  symbol.classList.add('org-chart-symbol')
  card.append(symbol,node('strong',part.name,'org-chart-part-name'))
  if(count!==undefined)card.append(node('small',count,'org-chart-part-count'))
  card.append(organizationSlot('파트장',officer))
}

function automaticOrganizationChart(before:World,after:World){
  const chart=node('section',undefined,'org-chart org-auto-chart')
  chart.setAttribute('aria-label','사장과 파트장 조직도')
  const root=node('div',undefined,'org-chart-root')
  const branches=organizationBranches(after.parts.length)
  const seats=appointmentChartSeats(before,after)
  type Seat=typeof seats.leader
  const describe=(card:HTMLElement,seat:Seat,name:string)=>{
    card.dataset.appointmentSeat=seat.position
    card.setAttribute('role','group')
    card.setAttribute('aria-label',name+' · '+displayName(seat.officer)+(seat.changed?' · 변경':''))
    if(seat.changed){
      card.dataset.changed='true'
      card.append(node('span','변경','org-auto-changed-badge'))
    }
  }
  const boss=node('div')
  organizationLeaderCard(boss,seats.leader.officer)
  describe(boss,seats.leader,'사장')
  root.append(boss)
  for(const seat of seats.parts){
    const branch=node('section',undefined,'org-chart-branch org-role-'+seat.part.role)
    branch.setAttribute('aria-label',seat.part.name)
    const card=node('div')
    organizationPartCard(card,seat.part,seat.officer)
    describe(card,seat,seat.part.name+' 파트장')
    branch.append(card)
    branches.append(branch)
  }
  chart.append(root,branches)
  return chart
}

function staffIcons(count:number,label:string){
  const shown=Math.min(5,count)
  const group=node('span',undefined,'org-staff-icons'+(count?'':' org-staff-empty'))
  group.setAttribute('role','img')
  group.setAttribute('aria-label',label)
  group.title=label
  const art=node('span',undefined,'org-staff-people')
  art.setAttribute('aria-hidden','true')
  const svgNS='http://www.w3.org/2000/svg'
  for(let i=0;i<Math.max(1,shown);i++){
    const icon=document.createElementNS(svgNS,'svg')
    icon.setAttribute('viewBox','0 0 16 18')
    icon.classList.add('org-staff-person')
    const drawing=document.createElementNS(svgNS,'path')
    drawing.setAttribute('d','M4 5a4 4 0 0 1 8 0v1h1v1H3V6h1V5Zm1 4h6a3 3 0 0 1-6 0Zm3 3c3.4 0 6 1.8 6 4v1H2v-1c0-2.2 2.6-4 6-4Z')
    icon.append(drawing)
    art.append(icon)
  }
  if(!count)art.append(node('span','—','org-staff-extra'))
  else if(count>shown)art.append(node('span','+'+(count-shown),'org-staff-extra'))
  group.append(art)
  return group
}

function profileView(profile:Profile){
  const list=node('div',undefined,'option-list')
  const tier=rarities[profile.rarity]
  for(const perk of profile.perks){
    const quality=(perk.value-tier.min)/(tier.max-tier.min)
    const row=node('div',undefined,'group option-detail'+(quality>=.9?' high-option':''))
    const title=node('strong',optionName(perk.id)+' +'+perk.value+'%')
    row.append(title)
    if(quality===1)title.append(node('span',' ★','option-star'))
    const meter=node('meter')
    meter.min=0;meter.max=1;meter.value=quality
    meter.setAttribute('aria-label',optionName(perk.id)+' 옵션 품질')
    const help=perk.id===coreOption.strength?' · 굴착·채굴·운반량'
      :perk.id===coreOption.leadership?' · 이동을 뺀 모든 작업'
      :perk.id===coreOption.facilities?' · 건설·제련': ''
    row.append(meter,node('small',tier.min+'–'+tier.max+'%'+(optionActive(perk.id)?help:' · 향후 기능용')))
    list.append(row)
  }
  for(const trait of profile.traits)list.append(node('small',trait+(traitActive(trait)?'':' · 향후 적용')))
  return list
}

export function management(api:{
  world:()=>World;body:HTMLElement;show:(title:string)=>void;commit:(render:()=>void)=>void;
  paused?:()=>boolean;feedback:(text:string)=>void;remember:(entry:Legacy)=>boolean;placeHousing:(kind:number)=>void;
}){
  const {body,show,commit,feedback,remember}=api
  const world=api.world
  let openedPart:number|undefined
  let orgToolsOpen=false,orgLeaderOpen=false
  const openedTeams=new Set<number>()
  const openedPartMenus=new Set<number>()
  let addingTeam:number|undefined
  let officerId:number|undefined,cardId:number|undefined
  let rarity='all',status='all',officerPage=0,rosterSort:RosterSort='assignment',bulkMode=false
  const bulkIds=new Set<number>()
  let recruitPayment:RecruitPayment='ingots'
  let trainingSlot:number|null=null
  const markedCards=new Set<number>()
  let roomAnchor:number|undefined
  let quickStaffFocus:string|undefined
  let revealSettingsOnRender=false

  function org(){renderOrg()}
  function renderOrg(candidateId?:number,target?:Position){
    const dialog=body.closest('dialog')
    const returning=!!body.querySelector('.org-dashboard')
    const scrollTop=returning?dialog?.scrollTop??0:0
    const focused=quickStaffFocus??(document.activeElement instanceof HTMLElement?document.activeElement.dataset.orgFocus:undefined)
    quickStaffFocus=undefined
    if(!dialog?.open){
      openedPart=undefined;openedTeams.clear();openedPartMenus.clear();addingTeam=undefined
      orgToolsOpen=orgLeaderOpen=false
    }
    const w=world(),candidate=w.officers.find(o=>o.id===candidateId)
    show(candidate?'조직도 · 직책 임명':'조직도')
    const unassigned=teamSize(w,null),tools=candidate?new Map<number,Pickaxe>():autoWorkerTools(w)
    const dashboard=node('section',undefined,'org-dashboard')
    const digTraineeTeam=!candidate&&housingTutorialStep(w)==='housing-assign'?housingTutorialTeam(w):undefined
    if(digTraineeTeam){
      const step=node('div',undefined,'starter-staff-result')
      step.append(node('strong','새 인부 +1 · 미배치 '+unassigned+'명'),
        node('small',digTraineeTeam.name+'의 빛나는 +를 누르면 '+teamSize(w,digTraineeTeam.id)+'명에서 '+(teamSize(w,digTraineeTeam.id)+1)+'명이 돼요.'))
      dashboard.append(step)
    }
    const stat=(label:string,value:string,kind='')=>{
      const item=node('div',undefined,'org-stat'+(kind?' '+kind:''))
      item.append(node('span',label),node('strong',value))
      return item
    }
    const toolbar=node('div',undefined,'org-chart-toolbar')
    const workforce=node('div',undefined,'org-chart-counts')
    const reserve=node('div',undefined,'org-stat org-staff-reserve'+(unassigned?' org-unassigned':''))
    reserve.append(node('span','미배치'),staffIcons(unassigned,'미배치 인부 '+unassigned+'명'))
    workforce.append(stat('인부 / 정원',w.workers.length+' / '+housingCapacity(w)+'명'),reserve)
    const toolsPanel=node('div',undefined,'org-chart-tools')
    toolsPanel.id='org-chart-tools'
    toolsPanel.hidden=!orgToolsOpen
    const navigation=node('div',undefined,'org-nav')
    const switchTo=(render:()=>void)=>{render();dialog?.scrollTo(0,0)}
    const toolToggle=(label:string,id:string,open:boolean,toggle:()=>void)=>{
      const button=action(label,()=>{toggle();org()})
      button.classList.toggle('org-tool-active',open)
      button.setAttribute('aria-expanded',String(open))
      button.setAttribute('aria-controls',id)
      button.dataset.orgFocus=id
      return button
    }
    if(!candidate&&w.specializedRoles&&orgToolsOpen){
      const preset=planStarterRoster(w)
      if(preset.change||preset.reason){
        const applyPreset=action('광산 기본 편성',()=>{
          const plan=planStarterRoster(w)
          if(!plan.ready){feedback(plan.reason??'편성 상태를 확인하세요.');return}
          const hire=plan.hire?' 부족한 '+plan.hire+'명은 석재 '+plan.cost+'개로 고용합니다.':''
          if(!confirm('일반채굴팀 대신 금·구리·철·석탄 팀에 1명씩, 터널굴착에 2명을 배치할까요?'+hire))return
          if(applyStarterRoster(w)){
            orgToolsOpen=false
            openedPart=undefined;openedTeams.clear();openedPartMenus.clear();addingTeam=undefined
            commit(org)
            feedback('광산·터널굴착 기본 편성을 적용했습니다.')
          }else feedback(planStarterRoster(w).reason??'편성을 적용하지 못했습니다.')
        })
        navigation.append(applyPreset)
        if(preset.ready&&preset.hire)applyPreset.title='인부 '+preset.hire+'명 고용 · 석재 '+preset.cost+'개'
        if(!preset.ready&&preset.reason)applyPreset.title=preset.reason
      }
    }
    const managementToggle=toolToggle('관리','org-chart-tools',orgToolsOpen,()=>{orgToolsOpen=!orgToolsOpen})
    managementToggle.classList.add('org-chart-tool-toggle')
    const shortcuts=node('div',undefined,'org-chart-shortcuts')
    const roster=action('직책자 명부',()=>switchTo(officers))
    roster.classList.add('org-roster-shortcut')
    const guidedAppointment=officerTutorialStep(w)==='officer-appoint'
    const automatic=action('자동 임명',()=>switchTo(()=>automaticAppointment(org,guidedAppointment)),w.over)
    automatic.classList.add('org-auto-appoint')
    if(guidedAppointment)automatic.dataset.lessonButton='true'
    shortcuts.append(roster,automatic,managementToggle)
    toolbar.append(workforce,shortcuts)
    toolsPanel.append(navigation)
    if(candidate){
      dashboard.classList.add('org-appointment-mode')
      const header=node('div',undefined,'org-compare-toolbar')
      header.append(collectible(candidate,positionName(w,candidate.position),'detail'),
        node('strong','임명할 자리를 선택하세요'),
        action('명부로',()=>switchTo(officers)))
      dashboard.append(header)
    }else dashboard.append(toolbar,toolsPanel)

    const choosePosition=(button:HTMLButtonElement,slot:Position)=>{
      if(!candidate)return
      const current=officerAt(w,slot)
      button.classList.add('org-appointment-choice')
      button.removeAttribute('aria-expanded')
      button.removeAttribute('aria-controls')
      button.setAttribute('aria-pressed',String(slot===target))
      button.setAttribute('aria-label',positionName(w,slot)+' · '+displayName(current)+(current?.locked?' · 잠금':''))
      button.onclick=()=>renderOrg(candidate.id,slot)
      if(current===candidate){
        button.classList.add('org-current-position')
        button.append(node('small','✓ 현재 직책','org-position-note'))
      }else if(current?.locked)button.append(node('small','잠금','org-position-note'))
    }

    const assignment=(position:Position,label:string)=>{
      const incumbent=officerAt(w,position)
      const box=node('div',undefined,'org-appointment')
      const candidates=w.officers.filter(person=>person!==incumbent&&!person.locked)
      const chooser=select(label+' 후보',[['','직책자 선택'],...candidates.map(person=>
        [String(person.id),displayName(person)+' · '+positionName(w,person.position)] as [string,string])])
      chooser.disabled=!!incumbent?.locked||!candidates.length||w.over
      chooser.dataset.orgFocus='appoint-'+position
      const assign=action(incumbent?'교체':'임명',()=>{
        const candidate=candidates.find(person=>String(person.id)===chooser.value)
        if(!candidate)return
        if((incumbent||candidate.position)&&!confirm(candidate.name+'을 '+positionName(w,position)+'에 배치할까요?'))return
        if(appoint(w,candidate,position))commit(org)
      },true)
      chooser.onchange=()=>{assign.disabled=!chooser.value||chooser.disabled}
      box.append(labeled(label,chooser),assign)
      if(incumbent)box.append(action('해임',()=>{
        if(confirm(incumbent.name+'을 예비 명부로 보낼까요?')&&appoint(w,incumbent,null))commit(org)
      },incumbent.locked||w.over))
      if(chooser.disabled&&!w.over)box.append(node('small',incumbent?.locked?'잠긴 직책자입니다.':'임명할 직책자가 없습니다.'))
      return box
    }

    const disclosure=(label:string,open:boolean,change:(value:boolean)=>void,kind:string)=>{
      const detail=node('details',undefined,kind)
      detail.open=open
      const header=node('summary',label)
      detail.append(header)
      detail.ontoggle=()=>{if(detail.isConnected)change(detail.open)}
      return {detail,header}
    }
    const labeled=(label:string,field:HTMLInputElement|HTMLSelectElement)=>{
      const wrapper=node('label',undefined,'org-field')
      wrapper.append(node('span',label),field)
      return wrapper
    }
    const chart=node('section',undefined,'org-chart')
    chart.setAttribute('aria-label','사장과 소속 파트')
    const root=node('div',undefined,'org-chart-root')
    const rootToggle=toolToggle('','org-chart-leader',orgLeaderOpen,()=>{orgLeaderOpen=!orgLeaderOpen})
    const general=officerAt(w,'leader')
    rootToggle.setAttribute('aria-label','사장 · '+displayName(general))
    organizationLeaderCard(rootToggle,general)
    const leaderPanel=node('div',undefined,'org-chart-leader-panel')
    leaderPanel.id='org-chart-leader';leaderPanel.hidden=!orgLeaderOpen
    if(!candidate&&orgLeaderOpen)leaderPanel.append(assignment('leader','사장'))
    choosePosition(rootToggle,'leader')
    root.append(rootToggle)
    if(!candidate)root.append(leaderPanel)
    const hierarchy=organizationBranches(w.parts.length)
    chart.append(root,hierarchy)
    dashboard.append(chart)
    if(!w.parts.some(part=>part.id===openedPart))openedPart=undefined
    const settings=node('section',undefined,'org-chart-settings')
    settings.id='org-chart-settings'
    settings.hidden=true
    dashboard.append(settings)
    const revealSettings=()=>{
      requestAnimationFrame(()=>{
        if(!dialog||!settings.isConnected||settings.hidden)return
        const head=settings.querySelector('h3')
        if(!head)return
        const viewport=dialog.getBoundingClientRect(),title=head.getBoundingClientRect()
        if(title.bottom+94>viewport.bottom)dialog.scrollTop+=title.top-viewport.top-64
      })
    }
    const foundryChoices:[string,string][]=[['','자동 배치'],...forgeKeys.map((key):[string,string]=>
      [String(key),forgeName(key)+(forgeAt(w,key)?'':' · 미건설')])]
    const parseFoundry=(value:string):ForgeKey|undefined=>forgeKeys.find(key=>String(key)===value)
    const teamLeaders=hasTeamOfficerSlots(w)
    const smelters=smeltingWorkers(w).length,smithSeats=forgeCrewCapacity(w)
    for(const part of w.parts){
      const teams=w.teams.filter(t=>t.part===part.id)
      const total=teams.reduce((sum,t)=>sum+teamSize(w,t.id),0)
      const partLeader=officerAt(w,`part:${part.id}`)
      const active=!candidate&&openedPart===part.id
      const branch=node('section',undefined,'org-chart-branch org-role-'+part.role)
      branch.setAttribute('aria-label',part.name)
      const partToggle=toolToggle('',settings.id,active,()=>{
        openedPart=active?undefined:part.id
        openedTeams.clear();openedPartMenus.clear();addingTeam=undefined
        revealSettingsOnRender=!active
      })
      partToggle.dataset.orgFocus='part-'+part.id
      partToggle.setAttribute('aria-label',part.name+' 설정 · '+displayName(partLeader)+' · '+teams.length+'팀 · '+total+'명')
      const count=part.role==='smelt'?'제련소 '+smelters+'/'+smithSeats+'명':teams.length+'팀 · '+total+'명'
      organizationPartCard(partToggle,part,partLeader,count)
      choosePosition(partToggle,`part:${part.id}`)
      branch.append(partToggle)
      hierarchy.append(branch)
      const card=node('article',undefined,'org-part org-role-'+part.role)
      const header=node('div',undefined,'org-part-head')
      const title=node('div',undefined,'org-title')
      const closeSettings=(focus:string)=>{
        openedPart=undefined;openedTeams.clear();openedPartMenus.clear();addingTeam=undefined
        quickStaffFocus=focus
        org()
        body.querySelector<HTMLElement>('[data-org-focus="'+CSS.escape(focus)+'"]')?.scrollIntoView({block:'nearest'})
      }
      const close=action('닫기',()=>closeSettings('part-'+part.id))
      title.append(node('h3',part.name+' 설정'))
      header.append(title,close)
      const groups=teams.map(team=>({team,effects:active||openedTeams.has(team.id)?shownTeamEffects(w,team):[]}))
      type Effect=ReturnType<typeof shownTeamEffects>[number]
      function renderEffects(effects:(Effect&{teamName?:string})[],summary:boolean){
        const box=node('div',undefined,'org-effect'+(summary?' org-part-effect':''))
        box.append(node('strong',summary&&teams.length>1?'직책자 효과 · 작업별 최고':'직책자 효과'))
        if(!effects.length)box.append(node('small',teams.length?'현재 적용되는 효과 없음':'팀을 추가하면 효과를 볼 수 있어요.'))
        else for(const effect of effects){
          const item=node('small',undefined,'org-effect-line')
          const rate=effect.kind==='haul'?'':workMeasurement(w,effect.context,1+effect.bonus)
          const measurement=effect.kind==='haul'?' +'+effect.extraLoad+'개/회':rate?rate+' · '+percent(effect.bonus):' 속도 '+percent(effect.bonus)
          item.append(node('span',effect.label),node('b',measurement))
          if(effect.teamName)item.title=effect.teamName
          box.append(item)
        }
        return box
      }
      const highest=new Map<Effect['kind'],Effect&{teamName:string}>()
      for(const {team,effects} of groups)for(const effect of effects){
        if((highest.get(effect.kind)?.bonus??0)<effect.bonus)highest.set(effect.kind,{...effect,teamName:team.name})
      }
      if(active)card.append(header,renderEffects([...highest.values()],true))
      const group=node('div',undefined,'org-chart-teams')
      branch.append(group)
      if(!teams.length)group.append(node('p','등록된 팀 없음','org-empty'))
      for(const {team,effects} of groups){
        const members=teamSize(w,team.id),jobId=teamJob(w,team)??jobsFor(part.role,w.specializedRoles)[0]
        const leader=teamLeaders?officerAt(w,`team:${team.id}`):undefined
        const smithTeam=jobId==='smelt'
        const foundry=teamFoundry(team)
        const building=foundry===undefined?undefined:forgeAt(w,foundry)
        const assigned=foundry===undefined?smelters:smeltingWorkers(w,foundry).length
        const capacity=foundry===undefined?smithSeats:building?forgeCrewSlots(building):0
        const detail=node('section',undefined,'org-team')
        const teamOpen=!candidate&&openedTeams.has(team.id)
        const toggle=toolToggle('',settings.id,teamOpen,()=>{
          openedPart=undefined;openedTeams.clear();openedPartMenus.clear();addingTeam=undefined
          if(!teamOpen){
            openedTeams.add(team.id)
            revealSettingsOnRender=true
          }
        })
        toggle.classList.add('org-team-toggle','org-chart-team-toggle')
        toggle.setAttribute('aria-label',team.name+' 상세'+(teamLeaders?' · '+displayName(leader):''))
        toggle.dataset.orgFocus='team-'+team.id
        const title=node('span',undefined,'org-team-title')
        title.append(organizationArt(jobId),node('strong',team.name))
        toggle.append(title)
        if(smithTeam)toggle.append(node('small',(foundry===undefined?'자동 배치':forgeName(foundry))+' · '+assigned+'/'+capacity+'명','org-foundry-count'))
        if(teamLeaders)toggle.append(organizationSlot('팀장',leader))
        if(candidate){
          if(teamLeaders)choosePosition(toggle,`team:${team.id}`)
          else toggle.disabled=true
          detail.append(toggle,staffIcons(members,team.name+' 인부 '+members+'명'))
          group.append(detail)
          continue
        }
        const staff=node('div',undefined,'org-team-staff')
        staff.setAttribute('role','group')
        staff.setAttribute('aria-label',team.name+' 인원')
        const freeSlots=workerSlotsAvailable(w,team.id)
        const adjust=(adding:boolean)=>{
          const label=adding?'1명 배치':'1명 미배치'
          const key=(adding?'plus-':'minus-')+team.id
          const button=action(adding?'+':'−',()=>{
            if(moveWorkers(w,adding?null:team.id,adding?team.id:null,1)){
              quickStaffFocus=key
              commit(org)
              if(adding&&digTraineeTeam?.id===team.id){
                const result=node('div',undefined,'starter-staff-result')
                result.setAttribute('role','status')
                result.append(node('strong',team.name+' '+members+'명 → '+teamSize(w,team.id)+'명'),
                  node('small','배치 완료 · 미배치 '+unassigned+'명 → '+teamSize(w,null)+'명'))
                body.querySelector('.org-dashboard')?.prepend(result)
                result.scrollIntoView({block:'nearest'})
              }
            }
          },w.over||(adding?!unassigned||!freeSlots:!members))
          button.setAttribute('aria-label',team.name+' '+label)
          button.title=adding&&smithTeam&&!freeSlots?(capacity?'제련소 작업 자리 가득 참':'제련소를 먼저 건설하세요'):label
          button.dataset.orgFocus=key
          if(adding&&digTraineeTeam?.id===team.id)button.dataset.lessonButton='true'
          return button
        }
        const teamInfo=staffIcons(members,team.name+' 인부 '+members+'명, '+(smithTeam?'작업 자리 '+assigned+'명 / '+capacity+'자리':'정원 '+teamLimit+'명'))
        staff.append(teamInfo,adjust(false),adjust(true))
        detail.append(toggle,staff)
        group.append(detail)
        if(!teamOpen)continue
        const manageCard=node('article',undefined,'org-part org-role-'+part.role)
        const manageHeader=node('div',undefined,'org-part-head')
        manageHeader.append(node('h3',team.name+' 설정'),action('닫기',()=>closeSettings('team-'+team.id)))
        const manage=node('div',undefined,'org-team-manage')
        manageCard.append(manageHeader,manage)
        settings.hidden=false;settings.append(manageCard)
        const job=select('작업 종류',jobsFor(part.role,w.specializedRoles).map(id=>[id,jobNames[id]]),jobId)
        job.disabled=jobsFor(part.role,w.specializedRoles).length===1
        job.dataset.orgFocus='job-'+team.id
        job.onchange=()=>{if(changeTeamJob(w,team,job.value as Job))commit(org)}
        const actions=node('div',undefined,'org-team-actions')
        const deleteTeam=action('팀 삭제',()=>{
          if(confirm('소속 인부와 직책자를 미배치로 이동하고 팀 명령을 취소할까요?')&&removeTeam(w,team.id)){
            openedTeams.delete(team.id);commit(org)
          }
        })
        deleteTeam.classList.add('org-danger')
        actions.append(deleteTeam)
        if(teamLeaders)manage.append(assignment(`team:${team.id}`,'팀장'))
        manage.append(renderEffects(effects,false))
        const miningPace=api.paused?.()?'':miningRateText(activeMiningRates(w).filter(row=>row.team===team.id))
        if(miningPace)manage.prepend(node('strong','팀 채굴 · '+miningPace,'org-rate-label'))

        if(job.disabled)manage.append(node('small','고정 작업 · '+jobNames[jobId]))
        else manage.append(labeled('작업 종류',job))
        if(smithTeam){
          const selector=select('담당 제련소',foundryChoices,foundry===undefined?'':String(foundry))
          selector.disabled=w.over
          selector.onchange=()=>{
            if(changeTeamFoundry(w,team,parseFoundry(selector.value)))commit(org)
            else{
              selector.value=foundry===undefined?'':String(foundry)
              feedback('담당 제련소에 자리가 부족해요. 팀 인원을 먼저 조정해 주세요.')
            }
          }
          manage.append(labeled('담당 제련소',selector))
        }
        if(jobId==='forgeSupply')manage.append(node('small','창고에서 제련 예약 자재를 받아 제련소까지 운반합니다.'))
        if(jobId==='haul'){
          const priorities:[string,string][]=[['','자동 · 공물 → 부족 재고 → 거리'],...resources.map((name,index)=>[String(index),name] as [string,string])]
          const priority=select('운반 우선 자원',priorities,team.haulPriority===undefined?'':String(team.haulPriority))
          priority.dataset.orgFocus='haul-'+team.id
          priority.onchange=()=>{
            if(priority.value==='')delete team.haulPriority
            else team.haulPriority=Number(priority.value)
            commit(org)
          }
          manage.append(labeled('공물 다음에 옮길 자원',priority))
        }
        manage.append(actions)
        if(members){
          const list=node('ul',undefined,'org-worker-tools')
          list.setAttribute('aria-label',team.name+' 인부 장비')
          list.tabIndex=0
          const usesPick=teamCanDig(w,team)||teamCanMine(w,team)
          for(const worker of w.workers.filter(member=>member.team===team.id)){
            const item=node('li')
            const pick=tools.get(worker.id)
            const gear=node('span',pick?'#'+pick.id+' '+pickTitle(pick):usesPick?'기본 곡괭이':'곡괭이 미사용')
            if(pick)gear.style.color=rarities[pick.rarity].color
            item.append(node('strong',worker.name),gear)
            if(pick)item.append(node('small',pickDetail(pick)))
            list.append(item)
          }
          manage.append(node('strong','인부 장비 · 자동 장착'),list)
        }
      }
      if(!active)continue
      settings.hidden=false;settings.append(card)
      const footer=node('div',undefined,'org-part-actions')
      const createTeam=action('+ 팀 추가',()=>{addingTeam=addingTeam===part.id?undefined:part.id;org()})
      createTeam.dataset.orgFocus='add-'+part.id
      createTeam.setAttribute('aria-expanded',String(addingTeam===part.id))
      createTeam.setAttribute('aria-controls','org-add-team-'+part.id)
      const {detail}=disclosure('파트 설정',openedPartMenus.has(part.id),open=>open?openedPartMenus.add(part.id):openedPartMenus.delete(part.id),'org-part-settings')
      const partActions=node('div',undefined,'org-settings-actions')
      const deletePart=action('파트 삭제',()=>{
        if(confirm('파트를 삭제하고 인부와 직책자를 미배치로 이동할까요?')&&removePart(w,part.id)){
          openedPart=undefined;openedPartMenus.delete(part.id)
          for(const t of teams)openedTeams.delete(t.id)
          commit(org)
        }
      })
      deletePart.classList.add('org-danger')
      partActions.append(deletePart)
      partActions.prepend(assignment(`part:${part.id}`,'파트장'))
      detail.append(partActions)
      footer.append(createTeam,detail)
      if(addingTeam===part.id){
        const form=node('div',undefined,'org-add-team')
        form.id='org-add-team-'+part.id
        const allowed=jobsFor(part.role,w.specializedRoles)
        const categories=teamCategories.filter(category=>category.jobs.some(job=>allowed.includes(job)))
        const category=select('팀 분야',categories.map((kind,index)=>[String(index),kind.label]))
        const specialty=select('세부 작업',[])
        const assignedForge=select('새 팀 담당 제련소',foundryChoices)
        const foundryField=labeled('담당 제련소',assignedForge)
        const add=action('',()=>{
          const team=addTeam(w,part.id,specialty.value as Job,parseFoundry(assignedForge.value))
          if(team){
            addingTeam=undefined;openedPart=undefined;openedPartMenus.clear();openedTeams.clear();openedTeams.add(team.id)
            revealSettingsOnRender=true;commit(org)
          }
        },w.over)
        const previewTeam=()=>{
          foundryField.hidden=specialty.value!=='smelt'
          add.textContent=nextTeamName(w,specialty.value as Job,parseFoundry(assignedForge.value))+' 추가'
        }
        const chooseSpecialty=()=>{
          const jobs=categories[Number(category.value)].jobs.filter(job=>allowed.includes(job))
          specialty.replaceChildren(...jobs.map(job=>new Option(teamPresets[job]+'팀',job)))
          previewTeam()
        }
        category.onchange=chooseSpecialty
        specialty.onchange=previewTeam
        assignedForge.onchange=previewTeam
        chooseSpecialty()
        form.append(labeled('팀 분야',category),labeled('세부 작업',specialty),foundryField,add)
        footer.append(form)
      }
      card.append(footer)
    }
    if(candidate&&target&&positions(w).some(slot=>slot.id===target)){
      const comparison=appointmentPanel(w,candidate,target,()=>{
        body.querySelector<HTMLElement>('.org-appointment-choice[aria-pressed="true"]')?.focus()
      })
      dashboard.append(comparison)
      requestAnimationFrame(()=>{
        if(!comparison.isConnected)return
        comparison.querySelector('h3')?.focus({preventScroll:true})
        if(dialog){
          const headHeight=dialog.querySelector('.panel-head')?.getBoundingClientRect().height??0
          dialog.scrollTop+=comparison.getBoundingClientRect().top-dialog.getBoundingClientRect().top-headHeight-6
        }
      })
    }
    body.append(dashboard)
    if(!candidate&&revealSettingsOnRender){revealSettingsOnRender=false;revealSettings()}
    if(!candidate&&returning&&focused){
      const next=dashboard.querySelector<HTMLElement>('[data-org-focus="'+CSS.escape(focused)+'"]')
      if(next?.matches(':disabled')){
        const alternate=next.closest('.org-team-staff')?.querySelector<HTMLButtonElement>('button:not(:disabled)')
        const fallback=alternate??next.closest('.org-team')?.querySelector<HTMLButtonElement>('.org-team-toggle')??
          next.closest('details')?.firstElementChild
        if(fallback instanceof HTMLElement)fallback.focus({preventScroll:true})
      }else next?.focus({preventScroll:true})
    }
    dialog?.scrollTo(0,scrollTop)
  }

  function automaticAppointment(back:()=>void,guided=false){
    const w=world(),recruit=guided?tutorialOfficerId(w):undefined
    const plan=planAutoAppointment(w,recruit),preview=previewAutoAppointment(w,plan)
    show('직책자 자동 임명')
    const panel=node('section',undefined,'org-auto-preview stack')
    panel.setAttribute('aria-label','직책자 자동 임명 미리보기')
    const intro=node('p',preview?'추천 조직도입니다. 사장과 파트장 중 바뀌는 자리에만 표시했어요.':'현재 사장·파트장 배치입니다.','org-auto-intro')
    intro.setAttribute('role','status')
    const nav=node('div',undefined,'org-compare-actions')
    const exit=action('돌아가기',back)
    nav.append(exit)
    if(preview){
      const confirmAuto=action('재배치 확정',()=>{
        if(world()!==w||!applyAutoAppointment(w,plan,recruit)){
          automaticAppointment(back,guided)
          feedback('조직이 바뀌었어요. 추천을 다시 확인해 주세요.')
          return
        }
        commit(()=>{
          // The proposal is now the live organization. Keep its chart,
          // old-vs-new highlights and measured effects on screen to review.
          panel.setAttribute('aria-label','직책자 자동 임명 완료')
          panel.dataset.applied='true'
          intro.textContent='재배치 완료 · 직책자 '+plan.length+'명. 바뀐 자리를 조직도에서 확인하세요.'
          confirmAuto.remove()
          exit.focus({preventScroll:true})
        })
      })
      confirmAuto.classList.add('primary')
      if(recruit!==undefined){
        confirmAuto.dataset.officerTutorial='appoint'
        confirmAuto.dataset.lessonButton='true'
      }
      nav.append(confirmAuto)
    }
    panel.append(intro,nav,automaticOrganizationChart(w,preview??w))
    if(preview)panel.append(node('small','변경 표시가 없는 자리는 그대로입니다. 잠긴 직책자는 이동하지 않아요.'))
    body.append(panel)
    body.closest('dialog')?.scrollTo(0,0)
    if(!preview){
      panel.append(node('strong',w.over?'종료된 회차입니다.':'지금보다 효율이 좋은 배치를 찾지 못했어요.'))
      if(recruit!==undefined){
        const appointed=w.officers.some(o=>o.id===recruit&&o.position!==null)
        panel.append(node('small',appointed?'새로 모집한 직책자는 이미 임명돼 있어요.':'지금은 새 직책자를 임명할 수 있는 빈자리가 없어요. 명부에는 계속 남아 있어요.'),
          action('확인하고 안내 마치기',()=>{if(world()===w&&finishOfficerTutorial(w,recruit))commit(back)},w.over))
      }
      return
    }
    const effects=node('div',undefined,'org-compare-effects')
    const row=(label:string,before:string,after:string,delta:number,caption?:string)=>{
      const item=node('div',undefined,'org-compare-effect')
      item.append(node('span',label),node('b',before+' → '+after),node('small',(delta>0?'+':'')+rateNumber(delta*100)+'%',delta<0?'loss':'gain'))
      if(caption)item.title=caption
      return item
    }
    const live=compareProduction(w,preview)
    if(live.length){
      effects.append(node('strong','현재 현장 기준'))
      for(const {label,before,after,delta,assumption} of live)
        effects.append(row(label,before,after,delta,assumption))
    }
    effects.append(node('strong','배치 변경 효과 · 전 → 후'),
      node('small','채굴·제련은 1명 기준. 현장 인원·장비에 따라 달라질 수 있어요.','org-rate-context'))
    const all=autoAppointmentEffects(w,preview).map(({team,label,context,before,after,delta,load})=>{
      const display=(value:number)=>load?rateNumber(value)+'개/회':workMeasurement(w,context,value)||rateNumber(value*100)+'%'
      return row(team.name+' · '+label,display(before),display(after),delta)
    })
    effects.append(...all.slice(0,5))
    if(all.length>5){
      const more=node('details')
      more.append(node('summary','다른 변화 '+(all.length-5)+'개'),...all.slice(5))
      effects.append(more)
    }
    panel.append(effects)
  }

  function appointmentPanel(w:World,candidate:Officer,target:Position,back:()=>void){
    const current=officerAt(w,target),title=positionName(w,target)
    const panel=node('section',undefined,'org-compare-panel')
    panel.setAttribute('aria-label','직책 후보 비교')
    const heading=node('h3',title)
    heading.tabIndex=-1
    const head=node('div',undefined,'org-compare-head')
    const actions=node('div',undefined,'org-compare-actions')
    actions.append(action('자리 다시 보기',back))
    head.append(heading,actions)
    panel.append(head)
    const cards=node('div',undefined,'org-compare-cards')
    const identity=(label:string,person?:Officer)=>{
      const box=node('section',undefined,'org-compare-officer')
      box.append(node('small',label))
      if(person){
        box.append(collectible(person,positionName(w,person.position),'detail',!!person.profile.pending))
        const optionsPane=node('details')
        optionsPane.append(node('summary','능력 옵션 5개'),profileView(person.profile))
        box.append(optionsPane)
      }else box.append(node('strong','공석','org-compare-vacant'))
      return box
    }
    cards.append(identity('현재',current),identity('임명 후보',candidate))
    panel.append(cards)
    const impact=appointmentImpact(w,candidate,target)
    if(impact){
      const changes=node('div',undefined,'org-compare-effects')
      const production=appointmentProduction(w,candidate,target)
      if(production.length){
        changes.append(node('strong','현재 현장 기준'))
        for(const {label,before,after,delta,assumption} of production){
          const row=node('div',undefined,'org-compare-effect org-live-rate')
          row.append(node('span',label),node('b',before+' → '+after),node('small',percent(delta),delta<0?'loss':'gain'))
          row.title=assumption
          changes.append(row,node('small',assumption,'org-rate-context'))
        }
      }
      changes.append(node('strong','작업별 기준 비교'),node('small','채굴·제련은 1명 기준, 게임 시간으로 표시','org-rate-context'))
      const lines=(rows:typeof impact,place:HTMLElement)=>{
        for(const entry of rows){
          const {team,label,before,after,delta,unit,context}=entry
          const old=workMeasurement(w,context,before),next=workMeasurement(w,context,after)
          const measure=unit==='load'?before+' → '+after+'개/회':old&&next?old+' → '+next:percent(before-1)+' → '+percent(after-1)
          const row=node('div',undefined,'org-compare-effect')
          row.append(node('span',team.name+' · '+label),node('b',measure),node('small',percent(delta),delta<0?'loss':'gain'))
          place.append(row)
        }
      }
      if(!impact.length)changes.append(node('small','바뀌는 작업 보너스 없음'))
      lines(impact.slice(0,3),changes)
      if(impact.length>3){
        const all=node('details')
        all.append(node('summary','다른 변화 '+(impact.length-3)+'개'))
        lines(impact.slice(3),all);changes.append(all)
      }
      panel.append(changes)
    }
    const note=w.over?'회차가 끝났어요.':current===candidate?'현재 이 자리에 임명되어 있어요.':current?.locked
      ?'잠긴 직책자는 교체할 수 없어요.':current
      ?current.name+' → '+positionName(w,candidate.position):''
    if(note)head.after(node('small',note,'org-compare-note'))
    const apply=action(current&&current!==candidate?'교체':'임명',()=>{
      if(appoint(w,candidate,target)){
        commit(()=>renderOrg(candidate.id,target))
        feedback(candidate.name+' · '+title+' 임명 완료')
      }
    },!impact)
    apply.classList.add('primary')
    actions.append(apply)
    return panel
  }

  const workforcePageSize=12
  function workforcePage(label:string,active:'officers'|'training'){
    show(label)
    const board=node('section',undefined,'workforce-board')
    const navigation=node('div',undefined,'workforce-nav')
    for(const [key,title,render] of [['officers','직책자 명부',officers],['training','재훈련',retraining],['org','조직으로',org]] as const){
      const button=action(title,()=>{render();body.closest('dialog')?.scrollTo(0,0)})
      if(key===active)button.setAttribute('aria-current','page')
      navigation.append(button)
    }
    board.append(navigation)
    body.append(board)
    return board
  }
  function pagination(items:number,page:number,go:(page:number)=>void){
    const pages=Math.max(1,Math.ceil(items/workforcePageSize))
    const row=node('div',undefined,'workforce-pages')
    if(pages<2)return row
    row.append(action('이전',()=>go(page-1),page===0),node('span',(page+1)+' / '+pages+'쪽'),action('다음',()=>go(page+1),page>=pages-1))
    return row
  }
  function officerIdentity(w:World,officer:Officer){
    const tier=rarities[officer.profile.rarity]
    const info=node('span',undefined,'workforce-identity')
    const name=node('span',undefined,'workforce-name')
    const rank=node('span',tier.name,'workforce-rarity')
    rank.style.setProperty('--rarity',tier.color)
    name.append(node('strong',officer.name),rank)
    info.append(name,node('span',positionName(w,officer.position)+(officer.locked?' · 잠금':''),'workforce-role'))
    return info
  }

  function officers(){
    const dialog=body.closest('dialog')
    if(!dialog?.open||!body.querySelector('.officer-roster')){bulkMode=false;bulkIds.clear()}
    const board=workforcePage('직책자 명부','officers')
    board.classList.add('officer-roster')
    const w=world()
    const filters=node('div',undefined,'workforce-tools roster-tools')
    const tier=select('희귀도',[['all','모든 희귀도'],...rarities.map((r,i)=>[String(i),r.name] as [string,string])],rarity)
    const assigned=select('임명 상태',[['all','모든 상태'],['seated','임명 중'],['reserve','예비']],status)
    const order=select('정렬',[['assignment','조직 순'],['rarity','희귀도 순'],['newest','최근 모집순'],['name','이름순']],rosterSort)
    const resetFilter=()=>{officerPage=0;bulkIds.clear();officers();dialog?.scrollTo(0,0)}
    tier.onchange=()=>{rarity=tier.value;resetFilter()}
    assigned.onchange=()=>{status=assigned.value;resetFilter()}
    order.onchange=()=>{rosterSort=order.value as RosterSort;officerPage=0;officers();dialog?.scrollTo(0,0)}
    const toggleBulk=action(bulkMode?'선택 모드 닫기':'일괄 해고',()=>{
      bulkMode=!bulkMode;bulkIds.clear();officers()
      body.querySelector<HTMLButtonElement>('.roster-bulk-toggle')?.focus({preventScroll:true})
    },w.over)
    toggleBulk.classList.add('roster-bulk-toggle')
    toggleBulk.setAttribute('aria-expanded',String(bulkMode))
    filters.append(node('p','전체 '+w.officers.length+' / '+officerLimit+'명 · 임명 '+(w.officers.length-reserveCount(w))+'명 · 예비 '+reserveCount(w)+'명'),tier,assigned,order,action('자동 임명',()=>automaticAppointment(officers),w.over),toggleBulk)
    board.append(filters)
    const available=sortOfficers(w,rosterSort).filter(o=>(rarity==='all'||Number(rarity)===o.profile.rarity)
      &&(status==='all'||(status==='seated'?!!o.position:!o.position)))
    const currentIndex=available.findIndex(o=>o.id===officerId)
    officerPage=Math.max(0,Math.min(officerPage,Math.ceil(available.length/workforcePageSize)-1))
    const split=node('div',undefined,'workforce-split')
    const list=node('div',undefined,'workforce-officer-list')
    list.setAttribute('aria-label','직책자 카드')
    const officer=currentIndex>=0&&Math.floor(currentIndex/workforcePageSize)===officerPage?available[currentIndex]:available[officerPage*workforcePageSize]

    const eligible=bulkMode?available.filter(person=>canBulkDismiss(w,person)):[]
    const eligibleIds=new Set(eligible.map(person=>person.id))
    for(const id of bulkIds)if(!eligibleIds.has(id))bulkIds.delete(id)
    const checks=new Map<number,HTMLButtonElement>()
    const count=node('small',undefined,'roster-bulk-count')
    count.setAttribute('role','status')
    const selectAll=action('조건에 맞는 예비 전부 선택',()=>{
      for(const person of eligible)bulkIds.add(person.id)
      refreshSelection()
    })
    const clear=action('선택 해제',()=>{bulkIds.clear();refreshSelection()})
    const release=action('',()=>{
      const chosen=w.officers.filter(person=>bulkIds.has(person.id)&&canBulkDismiss(w,person))
      if(!chosen.length)return
      const names=chosen.slice(0,3).map(person=>person.name).join(', ')+(chosen.length>3?' 외 '+(chosen.length-3)+'명':'')
      if(!confirm('예비 직책자 '+chosen.length+'명을 해고할까요? 이 작업은 되돌릴 수 없습니다.\n'+names))return
      const removed=bulkDismiss(w,chosen.map(person=>person.id))
      bulkIds.clear()
      if(removed){commit(officers);feedback('예비 직책자 '+removed+'명 해고 완료')}
      else refreshSelection()
    })
    release.classList.add('roster-bulk-release')
    const refreshSelection=()=>{
      count.textContent=bulkIds.size+'명 선택 · 임명·잠금 제외'
      selectAll.disabled=bulkIds.size===eligible.length
      clear.disabled=!bulkIds.size
      release.disabled=!bulkIds.size
      release.textContent='선택 '+bulkIds.size+'명 해고'
      for(const [id,item] of checks)item.setAttribute('aria-pressed',String(bulkIds.has(id)))
    }
    for(const candidate of available.slice(officerPage*workforcePageSize,(officerPage+1)*workforcePageSize)){
      const item=action('',()=>{
        if(bulkMode){
          if(!eligibleIds.has(candidate.id))return
          if(bulkIds.has(candidate.id))bulkIds.delete(candidate.id);else bulkIds.add(candidate.id)
          refreshSelection();return
        }
        const top=dialog?.scrollTop??0
        if(officerId!==candidate.id)trainingSlot=null
        officerId=candidate.id;officers()
        dialog?.scrollTo(0,top)
      },bulkMode&&!eligibleIds.has(candidate.id))
      item.append(collectible(candidate,positionName(w,candidate.position)+(candidate.locked?' · 잠금':''),'roster',!!candidate.profile.pending,!!candidate.position))
      item.classList.add('workforce-officer')
      item.classList.toggle('is-appointed',!!candidate.position)
      if(bulkMode){
        checks.set(candidate.id,item)
        item.setAttribute('aria-label',candidate.name+(candidate.position?' · 임명 중 · 보호':candidate.locked?' · 잠금 · 보호':' · 일괄 해고 선택'))
        if(eligibleIds.has(candidate.id)){
          const check=node('span',undefined,'officer-bulk-check')
          check.setAttribute('aria-hidden','true')
          item.append(check)
        }
      }else item.setAttribute('aria-pressed',String(candidate.id===officer?.id))
      list.append(item)
    }
    const pages=pagination(available.length,officerPage,page=>{officerPage=page;officers();dialog?.scrollTo(0,0)})
    if(bulkMode){
      const toolbar=node('div',undefined,'roster-bulk-tools')
      toolbar.append(count,selectAll,clear,release)
      list.classList.add('roster-bulk-list')
      board.append(toolbar,list,pages)
      if(!available.length)board.append(node('p','조건에 맞는 직책자가 없습니다.','workforce-empty'))
      refreshSelection()
      return
    }
    list.append(pages)
    split.append(list)
    if(!officer){board.append(node('p','조건에 맞는 직책자가 없습니다.','workforce-empty'));return}
    if(officerId!==officer.id)trainingSlot=null
    officerId=officer.id
    const profile=officer.profile
    const detail=node('section',undefined,'workforce-detail')
    detail.setAttribute('aria-label','선택한 직책자 상세')
    const officerHead=node('div',undefined,'workforce-head')
    officerHead.append(collectible(officer,positionName(w,officer.position)+(officer.locked?' · 잠금':''),'detail',!!profile.pending,!!officer.position))
    const recommended=recommendPosition(w,officer)
    if(recommended){
      const hint=action('추천 직책 · '+recommended.slot.name,()=>renderOrg(officer.id,recommended.slot.id))
      hint.classList.add('officer-recommendation')
      officerHead.append(hint)
    }
    detail.append(officerHead)
    const controls=node('div',undefined,'row workforce-controls')
    const openChart=action('조직도에서 임명',()=>renderOrg(officer.id),w.over)
    openChart.classList.add('primary')
    controls.append(openChart)
    if(officer.position)controls.append(action('해임',()=>{
      if(confirm(officer.name+'을 예비 명부로 보낼까요?')&&appoint(w,officer,null))commit(officers)
    },officer.locked||w.over))
    controls.append(action(officer.locked?'잠금 해제':'잠금',()=>{
      officer.locked=!officer.locked;commit(officers)
    }),action('해고',()=>{
      if(confirm(officer.name+'을 해고할까요? 곡괭이는 창고로 돌아갑니다.')&&dismiss(w,officer))commit(officers)
    },officer.locked))
    detail.append(controls)
    const pick=w.pickaxes.find(p=>p.id===officer.pickaxe)
    if(pick){
      const previous=node('div',undefined,'group')
      previous.append(node('strong','기존 장착 · #'+pick.id+' '+pickTitle(pick)),node('small',pickDetail(pick)),
        action('장비 해제 및 자동 배치',()=>{if(equip(w,officer,null))commit(officers)},w.over))
      detail.append(previous)
    }
    detail.append(node('h3','능력 옵션 5개'),profileView(profile))
    split.append(detail)
    board.append(split)
  }

  function retraining(){
    const board=workforcePage('재훈련','training')
    const w=world()
    const pending=w.officers.filter(o=>o.profile.pending)
    const officer=w.officers.find(o=>o.id===officerId)??pending[0]??w.officers[0]
    if(!officer){board.append(node('p','재훈련할 직책자가 없습니다.','workforce-empty'));return}
    if(officerId!==officer.id)trainingSlot=null
    officerId=officer.id
    const profile=officer.profile
    const controls=node('div',undefined,'workforce-tools')
    const chooser=select('재훈련할 직책자',w.officers.map(o=>[String(o.id),o.name+' · '+positionName(w,o.position)+(o.profile.pending?' · 결과 대기':'')]),String(officer.id))
    chooser.onchange=()=>{officerId=Number(chooser.value);trainingSlot=null;retraining()}
    controls.append(chooser,node('p','보유 석재 '+w.stock[trainingResource]+'개 · 재훈련 '+profile.attempts+'회'))
    if(pending.length)controls.append(node('small','미확정 결과 '+pending.length+'명','workforce-pending'))
    board.append(controls)
    const header=node('div',undefined,'workforce-head workforce-training-head')
    header.append(officerIdentity(w,officer),node('p',profile.slot===null?'옵션 5개 중 하나만 영구 재훈련 슬롯으로 지정할 수 있습니다.':(profile.slot+1)+'번 슬롯 고정 · 나머지 옵션은 변경할 수 없습니다.'))
    board.append(header)
    const currentSlot=profile.slot??trainingSlot
    const grid=node('div',undefined,'workforce-training-slots')
    grid.setAttribute('aria-label','재훈련 옵션 5개')
    for(const [slot,perk] of profile.perks.entries()){
      const button=action('',()=>{
        trainingSlot=slot;retraining()
        body.querySelector<HTMLElement>('.workforce-training-slots button[aria-pressed=true]')?.focus({preventScroll:true})
      },profile.slot!==null&&profile.slot!==slot)
      button.setAttribute('aria-pressed',String(slot===currentSlot))
      button.append(node('small',String(slot+1)+'번'+(slot===profile.slot?' · 고정':'')),node('span',optionName(perk.id)),node('strong','+'+perk.value+'%'))
      grid.append(button)
    }
    if(profile.pending&&profile.slot!==null){
      const existing=profile.perks[profile.slot],fresh=profile.pending
      const result=node('div',undefined,'workforce-result')
      for(const [label,perk] of [['기존 옵션',existing],['신규 옵션',fresh]] as const){
        const box=node('div',undefined,'workforce-result-option')
        box.append(node('small',label),node('strong',optionName(perk.id)+' +'+perk.value+'%'))
        result.append(box)
      }
      const choices=node('div',undefined,'row workforce-training-actions')
      for(const [accept,label] of [[false,'기존 옵션 유지'],[true,'신규 옵션 적용']] as const){
        const button=action(label,()=>{
          const before=structuredClone(profile)
          resolveTraining(profile,accept)
          if(officer.legacy&&!remember(snapshot(officer))){Object.assign(profile,before);feedback('계승 명부를 저장할 수 없습니다.');return}
          commit(retraining)
        })
        if(accept)button.classList.add('primary')
        choices.append(button)
      }
      board.append(result,choices)
      return
    }
    board.append(grid)
    const cost=trainingCost(profile)
    const confirmTools=node('div',undefined,'row workforce-training-actions')
    const reroll=action('재훈련 시작 · 석재 '+cost+'개',()=>{
      if(currentSlot===null)return
      if(profile.slot===null&&!confirm((currentSlot+1)+'번을 영구 재훈련 슬롯으로 지정할까요?'))return
      const before=structuredClone(profile),stone=w.stock[trainingResource]
      if(!train(profile,currentSlot,w,Math.random,true)){feedback('재훈련 석재와 대기 중인 결과를 확인하세요.');return}
      if(officer.legacy&&!remember(snapshot(officer))){Object.assign(profile,before);w.stock[trainingResource]=stone;feedback('계승 명부를 저장할 수 없습니다.');return}
      commit(retraining)
    },currentSlot===null||w.stock[trainingResource]<cost||w.over)
    reroll.classList.add('primary')
    confirmTools.append(reroll,node('small',w.stock[trainingResource]<cost?'석재 '+(cost-w.stock[trainingResource])+'개 부족':currentSlot===null?'위에서 재훈련할 옵션을 선택하세요.':'선택한 옵션만 다시 뽑습니다.'))
    board.append(confirmTools)
  }

  function openRecruitRoster(officer?:Officer){
    if(officer){
      rarity=status='all';trainingSlot=null;officerId=officer.id
      officerPage=Math.floor(sortOfficers(world(),rosterSort).indexOf(officer)/workforcePageSize)
    }
    officers()
    body.closest('dialog')?.scrollTo(0,0)
  }
  function revealRecruitment(batch:Officer[]){
    if(!batch.length)return
    show('길드의 금고')
    const dialog=body.closest('dialog')
    dialog?.scrollTo(0,0)
    if(dialog)dialog.dataset.recruiting='true'
    const stage=node('section',undefined,'recruit-reveal')
    stage.setAttribute('aria-label','직책자 카드 공개')
    const featured=batch.reduce((best,card)=>card.profile.rarity>best.profile.rarity?card:best)
    const highest=featured.profile.rarity,tier=rarities[highest]
    stage.dataset.rarity=String(highest)
    stage.dataset.phase='arrive'
    stage.style.setProperty('--reveal-color',tier.color)
    const viewport=node('div',undefined,'reveal-vault')
    viewport.setAttribute('aria-hidden','true')
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const film=createRecruitFilm(!reduced)
    viewport.append(film.scene)
    const aura=node('div',undefined,'vault-aura')
    const rings=node('div',undefined,'vault-rings')
    rings.append(node('i'),node('i'),node('i'))
    const beam=node('div',undefined,'vault-beam')
    const sparks=node('div',undefined,'vault-sparks')
    for(let i=0;i<(highest>=3?24:16);i++){
      const spark=node('i'),angle=i*2.399963
      const radius=50+(i*29%77)
      spark.style.setProperty('--x',Math.round(Math.cos(angle)*radius*1.7)+'px')
      spark.style.setProperty('--y',Math.round(Math.sin(angle)*radius*.72-36)+'px')
      spark.style.setProperty('--spark-delay',(i*17%180)+'ms')
      spark.style.setProperty('--spark-size',(i%4+2)+'px')
      sparks.append(spark)
    }
    const portrait=node('div',undefined,'vault-feature')
    const turn=node('div',undefined,'vault-feature-turn')
    const cardBack=node('div',undefined,'vault-feature-back')
    cardBack.append(node('i'),node('b','◆'))
    const cardFace=node('div',undefined,'vault-feature-face')
    const grade=node('span',tier.name,'vault-feature-tier')
    cardFace.append(grade,officerPortrait(featured.id),node('strong',featured.name,'vault-feature-name'))
    turn.append(cardBack,cardFace)
    portrait.append(turn)
    viewport.append(aura,rings,beam,sparks,portrait)
    const title=node('p','지하 길드 금고','reveal-status')
    title.setAttribute('role','status')
    const heading=node('div',undefined,'vault-reveal-header')
    const badge=node('span',batch.length+'장 모집','vault-round')
    heading.append(title,badge)
    const controls=node('div',undefined,'vault-quick')
    const progress=node('div',undefined,'vault-progress')
    progress.setAttribute('aria-hidden','true')
    progress.append(node('i'))
    const results=node('div',undefined,'reveal-results')
    results.hidden=true
    const cards=node('div',undefined,'reveal-card-grid')
    cards.dataset.count=String(batch.length)
    const counts=node('div',undefined,'vault-result-tallies')
    for(const [i,grade] of [...rarities.entries()].reverse()){
      const count=batch.filter(card=>card.profile.rarity===i).length
      if(count===0)continue
      const label=node('span',grade.name+' '+count+'장')
      label.style.setProperty('--result-tier',grade.color)
      counts.append(label)
    }
    batch.forEach((card,index)=>{
      const open=action('',()=>openRecruitRoster(card))
      open.setAttribute('aria-label',card.name+' '+rarities[card.profile.rarity].name+' 명부에서 보기')
      open.style.setProperty('--reveal-order',String(index))
      open.style.setProperty('--single-tier',rarities[card.profile.rarity].color)
      open.dataset.tier=String(card.profile.rarity)
      open.append(collectible(card,'','candidate'),node('span','명부에서 보기','vault-open-card'))
      cards.append(open)
    })
    const actions=node('div',undefined,'row reveal-actions')
    const back=action('모집으로',()=>recruitment())
    actions.append(back,action('직책자 명부',()=>openRecruitRoster(featured)))
    if(officerTutorialStep(world())==='officer-appoint'){
      const tip=node('p','닫고 하단 조직의 자동 임명을 누르세요.','starter-lesson-tag')
      actions.append(tip)
      const close=body.closest('dialog')?.querySelector<HTMLElement>('#close')
      if(close)close.dataset.lessonButton='true'
    }
    const repeat=node('section',undefined,'reveal-repeat')
    repeat.setAttribute('aria-label','연속 모집')
    results.append(counts,cards,actions,repeat)
    const timeline=recruitRevealTimeline(highest,batch.length,reduced)
    const total=timeline.at(-1)!.at
    stage.style.setProperty('--reveal-duration',total+'ms')
    const timers:number[]=[]
    const clear=()=>{
      timers.splice(0).forEach(id=>window.clearTimeout(id))
      if(!film.video.paused)film.video.pause()
    }
    const finish=(quick:boolean)=>{
      clear()
      if(!stage.isConnected||!dialog?.open||!results.hidden)return
      delete dialog.dataset.recruiting
      stage.dataset.phase='results'
      if(quick)stage.dataset.quick='true'
      const moveFocus=document.activeElement===skip
      viewport.hidden=true;controls.hidden=true;results.hidden=false
      title.textContent=batch.length+'명 · 직책자 명부에 등록'
      repeat.append(node('h3','다시 모집'),officerDrawControls(world()))
      if(moveFocus)cards.querySelector('button')?.focus({preventScroll:true})
    }
    const skip=action('빠른 공개',()=>finish(true))
    skip.classList.add('reveal-skip')
    controls.append(progress,skip)
    stage.append(heading,viewport,controls,results)
    body.append(stage)
    if(!total){finish(true);return}
    skip.focus({preventScroll:true})
    const captions:Partial<Record<RevealPhase,string>>={
      awaken:'봉인 해제',open:'열리는 금고',portrait:tier.name+' 직책자 등장',
    }
    let started=false
    const begin=(hasFilm:boolean)=>{
      if(!stage.isConnected||!dialog?.open||!results.hidden){clear();return}
      if(started)return
      started=true
      stage.classList.add('vault-clock-started')
      if(hasFilm)stage.dataset.film='playing'
      else film.video.pause()
      for(const {phase,at} of timeline.slice(1)){
        timers.push(window.setTimeout(()=>{
          if(!stage.isConnected||!dialog?.open){clear();return}
          if(phase==='results'){finish(false);return}
          stage.dataset.phase=phase
          if(captions[phase])title.textContent=captions[phase]!
        },at))
      }
    }
    timers.push(window.setTimeout(()=>begin(false),650))
    film.video.play().then(()=>{
      if(started){film.video.pause();return}
      begin(true)
    },()=>begin(false))
  }

  function recruitChip(icon:SVGSVGElement,amount:number,label:string,short=false){
    const wrap=node('span',undefined,'recruit-art-chip'+(short?' is-short':''))
    wrap.append(icon,node('b',String(amount)))
    wrap.title=label
    return wrap
  }

  function officerDrawControls(w:World,firstTicket=false){
    // A tutorial defaults to tickets for this panel only. Normal recruitment
    // remembers the player's choice independently of this guided draw.
    let guidedPayment:RecruitPayment='tickets'
    const payment=()=>firstTicket?guidedPayment:recruitPayment
    const panel=node('div',undefined,'officer-draw-controls')
    const methods=node('div',undefined,'recruit-payment')
    methods.setAttribute('aria-label','모집 재료')
    const summary=node('div',undefined,'officer-draw-summary')
    const capacity=node('small')
    const stock=node('div',undefined,'recruit-art-costs')
    summary.append(capacity,stock)
    const draws=node('div',undefined,'recruit-art-actions')
    const buttons=new Map<RecruitPayment,HTMLButtonElement>()
    for(const method of ['ingots','tickets'] as const){
      const choose=action('',()=>{if(firstTicket)guidedPayment=method;else recruitPayment=method;refresh()})
      buttons.set(method,choose)
      methods.append(choose)
    }
    const batchButtons=batchSizes.map(count=>{
      const button=action('',()=>{
        const batch=recruitToRoster(w,count,payment())
        if(batch)commit(()=>revealRecruitment(batch))
        else{refresh();feedback('명부 자리 또는 모집 재료를 확인하세요.')}
      })
      const recipe=node('span',undefined,'recruit-art-costs')
      const label=node('strong',count+'장')
      button.append(label,recipe)
      draws.append(button)
      return {count,button,recipe,label}
    })
    const tutorialTitle=node('strong')
    const tutorialCopy=node('span')
    if(firstTicket){
      panel.dataset.guidedDraw='true'
      const lesson=node('div',undefined,'first-ticket-draw')
      lesson.setAttribute('aria-label','첫 직책자 모집 안내')
      lesson.append(node('small','첫 직책자 모집'),tutorialTitle,tutorialCopy)
      const firstDraw=batchButtons.find(entry=>entry.count===1)!.button
      firstDraw.classList.add('first-ticket-action')
      // Keep the only guided action above the fold on short landscape phones.
      panel.append(lesson,firstDraw)
    }
    panel.append(methods,summary,draws)
    let signature=''
    function refresh(){
      const tickets=w.recruitTickets??0,room=officerSlots(w),money=ingotNames.map((_,i)=>spendable(w,i,true))
      const selectedPayment=payment()
      const key=[selectedPayment,tickets,room,w.officers.length,w.over,w.cards.length,...money].join('/')
      if(signature===key)return
      signature=key
      const byTicket=selectedPayment==='tickets'
      if(firstTicket){
        const hint=firstTicketDrawHint({tickets,room,pending:w.cards.length>0,usingTickets:byTicket})
        tutorialTitle.textContent=hint.title
        tutorialCopy.textContent=hint.tip
      }
      buttons.get('ingots')!.textContent='주괴'
      buttons.get('tickets')!.textContent='뽑기권 '+tickets+'장'
      for(const [method,button] of buttons)button.setAttribute('aria-pressed',String(selectedPayment===method))
      capacity.textContent='명부 '+w.officers.length+' / '+officerLimit+'명'+(room?'':' · 가득 참')
      stock.replaceChildren(...(!byTicket?money.map((amount,i)=>recruitChip(ingotIcon(i),amount,ingotNames[i]+' '+amount+'개')):[]))
      stock.hidden=byTicket
      for(const {count,button,recipe,label} of batchButtons){
        const missing=cardsMissing(w,count)
        const shortage=byTicket?tickets<count:missing.some(Boolean)
        const reason=w.cards.length?' · 대기 카드 먼저 처리':room<count?' · 명부 자리 '+(count-room)+'개 부족':byTicket
          ?shortage?' · 뽑기권 '+(count-tickets)+'장 부족':' · 뽑기권 '+count+'장'
          :shortage?' · 부족 '+missing.flatMap((n,i)=>n?[ingotNames[i]+' '+n]:[]).join(', '):''
        const ticketStep=firstTicket&&byTicket&&count===1
        const activeStep=ticketStep&&!w.over&&!w.cards.length&&room>=1&&!shortage
        const title=ticketStep?'뽑기권 1장으로 뽑기'+(activeStep?'':reason):count+'장 모집'+reason
        label.textContent=ticketStep?'뽑기권 1장으로 뽑기':count+'장'
        button.setAttribute('aria-label',title)
        button.title=title
        button.disabled=w.over||w.cards.length>0||room<count||shortage
        button.classList.toggle('primary',activeStep)
        if(activeStep)button.dataset.officerTutorial='draw'
        else delete button.dataset.officerTutorial
        if(byTicket&&!ticketStep){
          const ticket=node('span',undefined,'recruit-art-chip recruit-ticket-chip'+(shortage?' is-short':''))
          ticket.append(node('span','🎟'),node('b',String(count)))
          recipe.replaceChildren(ticket)
        }else if(ticketStep)recipe.replaceChildren()
        else recipe.replaceChildren(...ingotNames.map((name,i)=>recruitChip(ingotIcon(i),count,name+' '+count+'개'+(missing[i]?' · '+missing[i]+'개 부족':''),!!missing[i])))
      }
    }
    refresh()
    const tick=()=>{
      if(!panel.isConnected||!panel.closest('dialog')?.open)return
      refresh()
      window.setTimeout(tick,400)
    }
    window.setTimeout(tick,400)
    return panel
  }

  function recruitment(focusDetail=false,hireResult?:{before:number;reserve:number}){
    const w=world(),firstTicket=officerTutorialStep(w)==='officer-draw'
    const pendingTicketCheck=firstTicket&&w.officerTutorial?.step==='draw'&&!w.officerTutorial.ticketEnsured
    if(pendingTicketCheck){
      ensureOfficerTutorialTicket(w)
      // Save the once-only check even if an existing ticket was sufficient.
      commit(()=>recruitment(focusDetail))
      return
    }
    show('모집')
    const beds=Math.max(0,housingCapacity(w)-w.workers.length)
    const controls=node('div',undefined,'recruit-art-grid')
    const section=(title:string,icon:'worker'|'officer')=>{
      const card=node('section',undefined,'recruit-art-card')
      const heading=node('div',undefined,'recruit-art-heading')
      heading.append(organizationArt(icon),node('h3',title))
      card.append(heading)
      return card
    }
    const labor=section('일반 인부','worker')
    const laborStock=node('div',undefined,'recruit-art-costs')
    laborStock.append(recruitChip(organizationArt('beds'),beds,'빈 숙소 '+beds+'칸'),
      recruitChip(organizationArt('stone'),w.stock[4],'보유 석재 '+w.stock[4]+'개'))
    labor.append(laborStock)
    if(housingTutorialStep(w)==='housing-hire'){
      labor.append(node('small','빛나는 ‘인부 모집 1명’을 누르세요.','starter-lesson-tag'))
    }else if(housingTutorialStep(w)==='housing-assign'&&hireResult){
      const result=node('div',undefined,'starter-staff-result')
      result.setAttribute('role','status')
      result.append(node('strong','인부 모집 +'+(w.workers.length-hireResult.before)+' · '+hireResult.before+'명 → '+w.workers.length+'명'),
        node('small','미배치 '+hireResult.reserve+'명 → '+teamSize(w,null)+'명. 닫고 하단 조직을 누르세요.'))
      labor.append(result)
      const close=body.closest('dialog')?.querySelector<HTMLElement>('#close')
      if(close)close.dataset.lessonButton='true'
    }
    const crew=node('div',undefined,'recruit-art-actions')
    for(const count of batchSizes){
      const cost=workerHireCost(w,count),name=count+'명 · 석재 '+cost+'개'
      const add=action('',()=>{
        const before=w.workers.length,reserve=teamSize(w,null)
        if(!hireWorkers(w,count)){feedback('숙소 정원이나 자원이 부족합니다.');return}
        if(housingTutorialStep(w)==='housing-assign'){
          commit(()=>recruitment(false,{before,reserve}))
          body.querySelector('.starter-staff-result')?.scrollIntoView({block:'nearest'})
        }else commit(recruitment)
      },w.over||beds<count||w.stock[4]<cost)
      add.setAttribute('aria-label',name)
      add.title=name+(beds<count?' · 숙소 부족':'')
      const guided=count===1&&housingTutorialStep(w)==='housing-hire'
      if(guided){
        add.dataset.lessonButton='true'
        add.setAttribute('aria-label','인부 모집 1명 · 석재 '+cost+'개')
      }
      add.append(node('strong',guided?'인부 모집 1명':count+'명'),recruitChip(organizationArt('stone'),cost,name,w.stock[4]<cost))
      crew.append(add)
    }
    labor.append(crew)
    const officers=section('직책자 카드','officer')
    const room=officerSlots(w)
    officers.append(officerDrawControls(w,firstTicket))
    controls.append(...(firstTicket?[officers,labor]:[labor,officers]))
    const links=node('div',undefined,'row')
    links.append(action('직책자 명부',()=>openRecruitRoster()),action('조직으로',org))
    body.append(links)
    if(!w.cards.length){body.append(controls);return}
    links.append(node('small','미처리 카드 '+w.cards.length+'장 · 결과를 처리한 뒤 새로 모집할 수 있습니다.'))
    links.append(action('예비 명부에 모두 넣기',()=>{
      if(storePendingCards(w)){cardId=undefined;markedCards.clear();commit(recruitment)}
    },w.over||room<w.cards.length))
    const grid=node('div',undefined,'candidate-grid')
    for(const card of w.cards){
      const tier=rarities[card.profile.rarity]
      const box=node('div',undefined,'candidate-card')
      box.style.setProperty('--guild-rarity',tier.color)
      box.classList.toggle('candidate-selected',cardId===card.id)
      const info=action('',()=>{cardId=card.id;recruitment(true)})
      info.setAttribute('aria-label',card.name+' '+tier.name+' 카드 상세')
      info.setAttribute('aria-pressed',String(cardId===card.id))
      info.append(collectible(card,'','candidate'))
      const chosen=node('label',undefined,'card-check')
      const check=node('input')
      check.type='checkbox';check.checked=markedCards.has(card.id)
      check.setAttribute('aria-label',card.name+' 일괄 포기 선택')
      check.onchange=()=>{if(check.checked)markedCards.add(card.id);else markedCards.delete(card.id)}
      chosen.append(check)
      box.append(info,chosen);grid.append(box)
    }
    body.append(grid,action('선택 카드 일괄 포기',()=>{
      if(markedCards.size&&confirm('선택한 카드를 포기할까요? 모집 비용은 그대로 소모됩니다.')){
        discardCards(w,[...markedCards]);markedCards.clear();commit(recruitment)
      }
    }))
    const selected=w.cards.find(c=>c.id===cardId)
    if(!selected){body.append(controls);return}
    const card=selected
    const found=comparisons(w,card),recommend=found.find(entry=>!entry.incumbent?.locked&&entry.delta>0)
    const description=recommend
      ?recommend.slot.name+' · '+recommend.team.name+' '+recommend.duty.label+' '+percent(recommend.delta)
      :'교체 가능한 비교 대상 없음'
    const heading=node('h3',card.name+' · '+rarities[card.profile.rarity].name,'card-detail-start')
    body.append(heading,
      node('p',recommend?'추천 직책 · '+recommend.slot.name:'추천할 직책 없음'),node('p','예상 효율 차이 · '+description))
    const slots=positions(w)
    const target=select('비교할 직책',[['','예비 보유'],...slots.map(s=>[s.id,s.name+' · '+displayName(officerAt(w,s.id))] as [string,string])],recommend?.slot.id??'')
    const comparison=node('div',undefined,'org-grid')
    const buttons=node('div',undefined,'row')
    const apply=action('보유',()=>{
      const position=target.value as Position||null
      const current=position?officerAt(w,position):undefined
      if(current&&!confirm('기존 직책자 '+current.name+'을 교체할까요? 장비는 창고에 남습니다.'))return
      if(keepCard(w,card.id,position,!!current))commit(recruitment)
      else feedback('예비 슬롯이 가득 찼거나 해당 직책자가 잠겨 있습니다.')
    })
    function compare(){
      const position=target.value as Position||null
      const old=position?officerAt(w,position):undefined
      const record=found.find(entry=>entry.slot.id===position)
      const next=node('div',undefined,'stack')
      next.append(node('strong','신규 후보'),collectible(card,'','detail'),profileView(card.profile))
      const previous=node('div',undefined,'stack')
      previous.append(node('strong',old?'기존 직책자':'비교 직책자 없음'))
      if(old)previous.append(collectible(old,positionName(w,old.position),'detail'),profileView(old.profile))
      if(record)previous.append(node('small',record.duty.label+' · 예상 효율 '+percent(record.before-1)+' → '+percent(record.after-1)+' · 차이 '+percent(record.delta)))
      apply.textContent=old?'기존 직책자 교체':position?'보유 후 임명':'예비 보유'
      apply.disabled=!!old?.locked||!old&&!officerSlots(w)
      comparison.replaceChildren(next,previous)
    }
    target.onchange=compare
    buttons.append(target,apply,action('포기',()=>{if(confirm('이 카드를 포기할까요?')&&discardCards(w,[card.id]))commit(recruitment)}))
    body.append(buttons,comparison,controls)
    compare()
    if(focusDetail)heading.scrollIntoView({block:'start'})
  }

  function housing(anchor?:number){
    if(anchor!==undefined)roomAnchor=anchor
    show('숙소')
    const w=world()
    body.append(action('조직으로',org))
    const onSurface=w.rulesVersion===2
    body.append(node('h3','일반 인부 '+w.workers.length+' / 정원 '+housingCapacity(w)))
    body.append(node('small','숙소 크기를 고른 후 지도에서 빈 땅이나 완공된 숙소 지붕을 누르세요. '+(w.specializedRoles?'건설팀':'건설팀 또는 종합작업팀')+'이 완공하면 정원이 늘어납니다.'))
    for(const facility of w.housing){
      if(anchor!==undefined&&anchor!==housingPlot(facility))continue
      const type=housingTypes[facility.kind],line=node('div',undefined,'group')
      const removable=canRemoveHousing(w,facility.id)
      line.append(node('strong',type.name),
        node('p','수용 '+housingOccupancy(w,facility.id)+' / '+type.beds+'명 · '+(facility.surface?'지상 '+((facility.level??0)+1)+'층':'지하')+
          ' · '+(housingReady(facility)?'완공':'건설 '+Math.floor(100*facility.progress/type.seconds)+'%')),
        action('철거',()=>{if(confirm('숙소를 철거할까요? 기존 인부는 유지됩니다.')&&removeHousing(w,facility.id))commit(()=>housing())},!removable))
      if(!removable&&!w.over)line.append(node('small','위에 지은 숙소를 먼저 철거하세요.'))
      body.append(line)
    }
    if(anchor!==undefined)body.append(action('전체 숙소 보기',()=>housing()))
    body.append(action('숙소 상태 새로고침',()=>housing()))
    for(const [kind,type] of housingTypes.entries()){
      const cost=housingBuildCost(w,kind)
      const line=node('div',undefined,'group')
      line.append(node('strong',type.name+' · +'+type.beds+'명 · '+type.width+'×'+type.height),
        node('small',[cost.soil?'흙 '+cost.soil:'','석재 '+cost.stone,cost.iron?'철괴 '+cost.iron:''].filter(Boolean).join(' · ')))
      const surfaceAvailable=housingSurfacePlots(w,kind).length>0
      line.append(action(surfaceAvailable?'지도에서 '+type.name+' 자리 선택':'빈 지상 부지가 필요합니다',()=>api.placeHousing(kind),!surfaceAvailable||!canAffordHousing(w,kind)))
      if(!onSurface){
        const choices=w.cells.flatMap((cell,id)=>cell.room&&housingFits(w,id,kind)?[[String(id),'방 '+xAt(id)+', '+yAt(id)] as [string,string]]:[])
        if(choices.length){
          const point=select('설치할 기존 방',choices,roomAnchor!==undefined&&choices.some(([id])=>id===String(roomAnchor))?String(roomAnchor):undefined)
          line.append(point,action('기존 방에 숙소 건설',()=>{
            if(buildHousing(w,Number(point.value),kind))commit(()=>housing());else feedback('완성된 빈 방과 건설 자재를 확인하세요.')
          },!canAffordHousing(w,kind)))
        }
      }
      body.append(line)
    }
  }
  function reset(){
    officerId=undefined;cardId=undefined;roomAnchor=undefined;rarity='all';status='all';markedCards.clear();bulkMode=false;bulkIds.clear();rosterSort='assignment'
    addingTeam=undefined;officerPage=0;trainingSlot=null;recruitPayment='ingots'
    openedTeams.clear();openedPartMenus.clear();openedPart=undefined;orgToolsOpen=orgLeaderOpen=false
  }
  return {org,officers,retraining,recruitment,housing,reset}
}
