import {officerPortrait} from './officer-portrait.ts'
import {options,rarities,train,trainingCost,trainingResource,resolveTraining,type Profile} from './recruit.ts'
import {autoWorkerTools,equipmentOptions,equip,ingotNames,materials,nextTribute,snapshot,type Legacy,type Pickaxe} from './expedition.ts'
import {resources,soilResource,xAt,yAt,type World,type Role} from './world.ts'
import {addPart,addTeam,changeTeamJob,applyStarterRoster,planStarterRoster,nextPartName,nextTeamName,partPresets,shownTeamEffects,teamCategories,teamPresets,appoint,batchSizes,bestDuty,buildHousing,cardsMissing,comparisons,discardCards,dismiss,drawCards,hireWorkers,
  canRemoveHousing,housingCapacity,housingFits,housingOccupancy,housingPlot,housingReady,housingSurfacePlots,housingTypes,jobNames,jobsFor,keepCard,moveWorkers,
  officerAt,optionActive,positionName,positions,profileEffect,removeHousing,removePart,removeTeam,reserveCount,
  reserveLimit,teamCanDig,teamCanMine,teamJob,teamLimit,teamSize,traitActive,workerCost,type Officer,type Position,type Job} from './organization.ts'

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
const dutyLabel=(profile:Profile)=>{
  const duty=bestDuty(profile)
  return profileEffect(profile,duty.context)>0?duty.label:'현행 직무 보너스 없음'
}
export const pickTitle=(pick:Pickaxe)=>materials[pick.material].name+' 곡괭이 · '+rarities[pick.rarity].name
export const pickDetail=(pick:Pickaxe)=>pick.perks.map(perk=>equipmentOptions[perk.id]+' +'+perk.value+'%').join(' · ')

// Keep the visible rarity label: card borders and ranks are not color-only cues.
function collectible(card:Pick<Officer,'id'|'name'|'profile'>,role:string,variant:'roster'|'candidate'|'detail',waiting=false){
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
  if(waiting)badges.append(node('span','결과 대기','guild-card-pending'))
  identity.append(name,badges,roleLabel)
  frame.append(officerPortrait(card.id),identity)
  return frame
}

function organizationSlot(role:string,officer?:Officer){
  const card=node('span',undefined,'org-slot'+(officer?' org-slot-filled':' org-slot-empty'))
  const details=node('span',undefined,'org-slot-text')
  const identity=node('span',undefined,'org-slot-identity')
  details.append(node('small',role,'org-slot-role'))
  identity.append(node('strong',officer?.name??'공석','org-slot-name'))
  if(officer){
    const tier=rarities[officer.profile.rarity]
    card.style.setProperty('--guild-rarity',tier.color)
    card.append(officerPortrait(officer.id))
    identity.append(node('span',tier.name,'org-slot-tier'))
  }else{
    const empty=node('span',undefined,'org-empty-portrait')
    empty.setAttribute('aria-hidden','true')
    card.append(empty)
  }
  details.append(identity)
  card.append(details)
  return card
}

function profileView(profile:Profile){
  const list=node('div',undefined,'option-list')
  const tier=rarities[profile.rarity]
  for(const perk of profile.perks){
    const quality=(perk.value-tier.min)/(tier.max-tier.min)
    const row=node('div',undefined,'group option-detail'+(quality>=.9?' high-option':''))
    const title=node('strong',options[perk.id]+' +'+perk.value+'%')
    row.append(title)
    if(quality===1)title.append(node('span',' ★','option-star'))
    const meter=node('meter')
    meter.min=0;meter.max=1;meter.value=quality
    meter.setAttribute('aria-label',options[perk.id]+' 옵션 품질')
    row.append(meter,node('small',tier.min+'–'+tier.max+'%'+(optionActive(perk.id)?'':' · 향후 기능용')))
    list.append(row)
  }
  for(const trait of profile.traits)list.append(node('small',trait+(traitActive(trait)?'':' · 향후 적용')))
  return list
}

export function management(api:{
  world:()=>World;body:HTMLElement;show:(title:string)=>void;commit:(render:()=>void)=>void;
  feedback:(text:string)=>void;remember:(entry:Legacy)=>boolean;placeHousing:(kind:number)=>void;
}){
  const {body,show,commit,feedback,remember}=api
  const world=api.world
  let openedPart:number|undefined
  let orgToolsOpen=false,orgLeaderOpen=false
  const openedTeams=new Set<number>()
  const openedPartMenus=new Set<number>()
  let addingTeam:number|undefined
  let orgTransferOpen=false,orgPartAddOpen=false
  let transferFrom='',transferTo='',transferCount='1'
  let officerId:number|undefined,cardId:number|undefined
  let rarity='all',duty='all',officerPage=0
  let trainingSlot:number|null=null
  const markedCards=new Set<number>()
  let roomAnchor:number|undefined
  let quickStaffFocus:string|undefined
  let revealSettingsOnRender=false

  function org(){
    const dialog=body.closest('dialog')
    const returning=!!body.querySelector('.org-dashboard')
    const scrollTop=returning?dialog?.scrollTop??0:0
    const focused=quickStaffFocus??(document.activeElement instanceof HTMLElement?document.activeElement.dataset.orgFocus:undefined)
    quickStaffFocus=undefined
    if(!dialog?.open){
      openedPart=undefined;openedTeams.clear();openedPartMenus.clear();addingTeam=undefined
      orgToolsOpen=orgLeaderOpen=orgTransferOpen=orgPartAddOpen=false
    }
    show('조직도')
    const w=world(), unassigned=teamSize(w,null), tools=autoWorkerTools(w)
    const dashboard=node('section',undefined,'org-dashboard')
    const stat=(label:string,value:string,kind='')=>{
      const item=node('div',undefined,'org-stat'+(kind?' '+kind:''))
      item.append(node('span',label),node('strong',value))
      return item
    }
    const toolbar=node('div',undefined,'org-chart-toolbar')
    const workforce=node('div',undefined,'org-chart-counts')
    workforce.append(stat('인부 / 정원',w.workers.length+' / '+housingCapacity(w)+'명'),
      stat('미배치',unassigned+'명',unassigned?'org-unassigned':''))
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
    navigation.append(action('직책자 명부',()=>switchTo(officers)),action('재훈련',()=>switchTo(retraining)),
      action('모집',()=>switchTo(recruitment)),action('숙소',()=>switchTo(housing)),
      toolToggle('인원 이동','org-transfer-panel',orgTransferOpen,()=>{orgTransferOpen=!orgTransferOpen;orgPartAddOpen=false}),
      toolToggle('파트 추가','org-add-panel',orgPartAddOpen,()=>{orgPartAddOpen=!orgPartAddOpen;orgTransferOpen=false}))
    if(w.specializedRoles&&orgToolsOpen){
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
    toolbar.append(workforce,managementToggle)
    toolsPanel.append(navigation)
    dashboard.append(toolbar,toolsPanel)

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
      },incumbent.locked||reserveCount(w)>=reserveLimit||w.over))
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
    const entries:[string,string][]=[['','미배치 ('+unassigned+'명)'],...w.parts.flatMap(part=>w.teams.filter(t=>t.part===part.id).map(t=>
      [String(t.id),part.name+' / '+t.name+' ('+teamSize(w,t.id)+'명)'] as [string,string]))]
    if(!entries.some(([id])=>id===transferFrom))transferFrom=''
    if(!entries.some(([id])=>id===transferTo))transferTo=''
    const from=select('보내는 팀',entries,transferFrom)
    const to=select('받는 팀',entries,transferTo)
    const count=node('input')
    count.type='number';count.min='1';count.inputMode='numeric';count.value=transferCount
    const transfer=node('div',undefined,'org-transfer')
    const hint=node('small',undefined,'org-transfer-hint')
    const move=action('이동',()=>{
      if(moveWorkers(w,Number(transferFrom)||null,Number(transferTo)||null,Number(transferCount)))commit(org)
      else feedback('보내는 팀의 인원과 받는 팀의 빈자리를 확인하세요.')
    })
    move.dataset.orgFocus='move'
    const refreshTransfer=()=>{
      transferFrom=from.value;transferTo=to.value;transferCount=count.value
      const source=teamSize(w,Number(from.value)||null)
      const capacity=to.value?teamLimit-teamSize(w,Number(to.value)):source
      const limit=from.value===to.value?0:Math.max(0,Math.min(source,capacity))
      count.max=String(limit)
      move.disabled=!Number.isSafeInteger(Number(count.value))||Number(count.value)<1||Number(count.value)>limit
      hint.textContent=from.value===to.value?'서로 다른 팀을 선택하세요.':'최대 '+limit+'명 이동 가능'
    }
    from.onchange=refreshTransfer;to.onchange=refreshTransfer;count.oninput=refreshTransfer
    refreshTransfer()
    transfer.append(labeled('보내는 팀',from),labeled('받는 팀',to),labeled('인원',count),move,hint)
    transfer.id='org-transfer-panel'
    transfer.hidden=!orgTransferOpen
    const addButtons=node('div',undefined,'org-add-part')
    const partType=select('파트 종류',Object.entries(partPresets).map(([role,label])=>[role,label+'파트']))
    const createPart=action('',()=>{
      if(addPart(w,partType.value as Role)){orgPartAddOpen=false;commit(org)}
    },w.over)
    function previewPart(){
      createPart.textContent=nextPartName(w,partType.value as Role)+' 추가'
    }
    partType.onchange=previewPart
    previewPart()
    addButtons.append(labeled('파트 종류',partType),createPart)
    addButtons.id='org-add-panel'
    addButtons.hidden=!orgPartAddOpen
    toolsPanel.append(transfer,addButtons)

    const chart=node('section',undefined,'org-chart')
    chart.setAttribute('aria-label','총괄 리더와 소속 파트')
    const root=node('div',undefined,'org-chart-root')
    const rootToggle=toolToggle('','org-chart-leader',orgLeaderOpen,()=>{orgLeaderOpen=!orgLeaderOpen})
    rootToggle.classList.add('org-chart-leader','org-team-toggle')
    rootToggle.append(organizationSlot('총괄 리더',officerAt(w,'leader')))
    const leaderPanel=node('div',undefined,'org-chart-leader-panel')
    leaderPanel.id='org-chart-leader';leaderPanel.hidden=!orgLeaderOpen
    if(orgLeaderOpen)leaderPanel.append(assignment('leader','총괄 리더'))
    root.append(rootToggle,leaderPanel)
    const hierarchy=node('div',undefined,'org-chart-branches')
    hierarchy.style.setProperty('--org-columns',String(Math.max(1,w.parts.length)))
    if(w.parts.length===1)hierarchy.classList.add('org-chart-single')
    if(w.parts.length>5)hierarchy.classList.add('org-chart-many')
    if(!w.parts.length)hierarchy.append(node('p','관리 → 파트 추가에서 새 파트를 만들 수 있어요.','org-empty'))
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
    for(const part of w.parts){
      const teams=w.teams.filter(t=>t.part===part.id)
      const total=teams.reduce((sum,t)=>sum+teamSize(w,t.id),0)
      const partLeader=officerAt(w,`part:${part.id}`)
      const active=openedPart===part.id
      const branch=node('section',undefined,'org-chart-branch org-role-'+part.role)
      branch.setAttribute('aria-label',part.name)
      const partToggle=toolToggle('',settings.id,active,()=>{
        openedPart=active?undefined:part.id
        openedTeams.clear();openedPartMenus.clear();addingTeam=undefined
        revealSettingsOnRender=!active
      })
      partToggle.dataset.orgFocus='part-'+part.id
      partToggle.classList.add('org-chart-part','org-team-toggle')
      partToggle.setAttribute('aria-label',part.name+' 설정 · '+displayName(partLeader)+' · '+teams.length+'팀 · '+total+'명')
      const symbols:Record<Role,string>={mine:'⛏',dig:'↧',haul:'⬒',build:'⚒',smelt:'♨'}
      const symbol=node('span',symbols[part.role], 'org-chart-symbol')
      symbol.setAttribute('aria-hidden','true')
      const partName=node('strong',part.name,'org-chart-part-name')
      const partCount=node('small',teams.length+'팀 · '+total+'명','org-chart-part-count')
      partToggle.append(symbol,partName,partCount,organizationSlot('파트장',partLeader))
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
          const measurement=effect.kind==='haul'?' +'+effect.extraLoad+'개/회':' 속도 '+percent(effect.bonus)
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
        const leader=officerAt(w,`team:${team.id}`)
        const detail=node('section',undefined,'org-team')
        const teamOpen=openedTeams.has(team.id)
        const toggle=toolToggle('',settings.id,teamOpen,()=>{
          openedPart=undefined;openedTeams.clear();openedPartMenus.clear();addingTeam=undefined
          if(!teamOpen){
            openedTeams.add(team.id)
            revealSettingsOnRender=true
          }
        })
        toggle.classList.add('org-team-toggle','org-chart-team-toggle')
        toggle.setAttribute('aria-label',team.name+' 상세 · '+displayName(leader))
        toggle.dataset.orgFocus='team-'+team.id
        const title=node('span',undefined,'org-team-title')
        title.append(node('strong',team.name))
        toggle.append(title,organizationSlot('팀장',leader))
        const staff=node('div',undefined,'org-team-staff')
        staff.setAttribute('role','group')
        staff.setAttribute('aria-label',team.name+' 인원')
        const adjust=(adding:boolean)=>{
          const label=adding?'1명 배치':'1명 미배치'
          const key=(adding?'plus-':'minus-')+team.id
          const button=action(adding?'+':'−',()=>{
            if(moveWorkers(w,adding?null:team.id,adding?team.id:null,1)){
              quickStaffFocus=key
              commit(org)
            }
          },w.over||(adding?!unassigned||members>=teamLimit:!members))
          button.setAttribute('aria-label',team.name+' '+label)
          button.title=label
          button.dataset.orgFocus=key
          return button
        }
        const teamInfo=node('strong',members+'/'+teamLimit+'명','org-team-info')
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
        manage.append(assignment(`team:${team.id}`,'팀장'),renderEffects(effects,false))
        if(job.disabled)manage.append(node('small','고정 작업 · '+jobNames[jobId]))
        else manage.append(labeled('작업 종류',job))
        if(jobId==='forgeSupply')manage.append(node('small','창고에서 제련 예약 자재를 받아 제련소까지 운반합니다.'))
        if(jobId==='haul'){
          const priorities:[string,string][]=[['','자동 · 가까운 적치물부터'],...resources.map((name,index)=>[String(index),name] as [string,string])]
          const priority=select('운반 우선 자원',priorities,team.haulPriority===undefined?'':String(team.haulPriority))
          priority.dataset.orgFocus='haul-'+team.id
          priority.onchange=()=>{
            if(priority.value==='')delete team.haulPriority
            else team.haulPriority=Number(priority.value)
            commit(org)
          }
          manage.append(labeled('운반 우선 자원',priority))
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
        const add=action('',()=>{
          const team=addTeam(w,part.id,specialty.value as Job)
          if(team){
            addingTeam=undefined;openedPart=undefined;openedPartMenus.clear();openedTeams.clear();openedTeams.add(team.id)
            revealSettingsOnRender=true;commit(org)
          }
        },w.over)
        const previewTeam=()=>{add.textContent=nextTeamName(w,specialty.value as Job)+' 추가'}
        const chooseSpecialty=()=>{
          const jobs=categories[Number(category.value)].jobs.filter(job=>allowed.includes(job))
          specialty.replaceChildren(...jobs.map(job=>new Option(teamPresets[job]+'팀',job)))
          previewTeam()
        }
        category.onchange=chooseSpecialty
        specialty.onchange=previewTeam
        chooseSpecialty()
        form.append(labeled('팀 분야',category),labeled('세부 작업',specialty),add)
        footer.append(form)
      }
      card.append(footer)
    }
    body.append(dashboard)
    if(revealSettingsOnRender){revealSettingsOnRender=false;revealSettings()}
    if(returning&&focused){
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
    const board=workforcePage('직책자 명부','officers')
    const w=world()
    const filters=node('div',undefined,'workforce-tools')
    const tier=select('희귀도',[['all','모든 희귀도'],...rarities.map((r,i)=>[String(i),r.name] as [string,string])],rarity)
    const duties=[...new Set(w.officers.map(o=>dutyLabel(o.profile)))]
    if(duty!=='all'&&!duties.includes(duty))duty='all'
    const role=select('추천 직무',[['all','모든 직무'],...duties.map(d=>[d,d] as [string,string])],duty)
    tier.onchange=()=>{rarity=tier.value;officerPage=0;officers()}
    role.onchange=()=>{duty=role.value;officerPage=0;officers()}
    filters.append(node('p','전체 '+w.officers.length+'명 · 임명 '+(w.officers.length-reserveCount(w))+'명 · 예비 '+reserveCount(w)+' / '+reserveLimit+'명'),tier,role,action('모집',()=>{recruitment();body.closest('dialog')?.scrollTo(0,0)}))
    board.append(filters)
    const available=w.officers.filter(o=>(rarity==='all'||Number(rarity)===o.profile.rarity)&&(duty==='all'||dutyLabel(o.profile)===duty))
    const currentIndex=available.findIndex(o=>o.id===officerId)
    officerPage=Math.max(0,Math.min(officerPage,Math.ceil(available.length/workforcePageSize)-1))
    const split=node('div',undefined,'workforce-split')
    const list=node('div',undefined,'workforce-officer-list')
    list.setAttribute('aria-label','직책자 카드')
    const officer=currentIndex>=0&&Math.floor(currentIndex/workforcePageSize)===officerPage?available[currentIndex]:available[officerPage*workforcePageSize]
    for(const candidate of available.slice(officerPage*workforcePageSize,(officerPage+1)*workforcePageSize)){
      const item=action('',()=>{if(officerId!==candidate.id)trainingSlot=null;officerId=candidate.id;officers()})
      item.append(collectible(candidate,positionName(w,candidate.position)+(candidate.locked?' · 잠금':''),'roster',!!candidate.profile.pending))
      item.classList.add('workforce-officer')
      item.setAttribute('aria-pressed',String(candidate.id===officer?.id))
      list.append(item)
    }
    list.append(pagination(available.length,officerPage,page=>{officerPage=page;officers()}))
    split.append(list)
    if(!officer){board.append(node('p','조건에 맞는 직책자가 없습니다.','workforce-empty'));return}
    if(officerId!==officer.id)trainingSlot=null
    officerId=officer.id
    const profile=officer.profile
    const detail=node('section',undefined,'workforce-detail')
    detail.setAttribute('aria-label','선택한 직책자 상세')
    const officerHead=node('div',undefined,'workforce-head')
    officerHead.append(collectible(officer,positionName(w,officer.position)+(officer.locked?' · 잠금':''),'detail',!!profile.pending),
      node('p','추천 직무 · '+dutyLabel(profile)))
    detail.append(officerHead)
    const slots=positions(w)
    const seat=select('임명할 직책',[['','미임명'],...slots.map(s=>[s.id,s.name+(officerAt(w,s.id)?.locked?' · 잠금':'')] as [string,string])],officer.position??'')
    const controls=node('div',undefined,'row workforce-controls')
    controls.append(seat,action('직책 적용',()=>{
      const target=seat.value as Position||null
      const incumbent=target?officerAt(w,target):undefined
      if(incumbent&&incumbent!==officer&&!confirm(displayName(incumbent)+'와 직책을 교체할까요?'))return
      if(appoint(w,officer,target))commit(officers);else feedback('예비 슬롯과 잠긴 직책자를 확인하세요.')
    }),action(officer.locked?'잠금 해제':'잠금',()=>{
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
      button.append(node('small',String(slot+1)+'번'+(slot===profile.slot?' · 고정':'')),node('span',options[perk.id]),node('strong','+'+perk.value+'%'))
      grid.append(button)
    }
    if(profile.pending&&profile.slot!==null){
      const existing=profile.perks[profile.slot],fresh=profile.pending
      const result=node('div',undefined,'workforce-result')
      for(const [label,perk] of [['기존 옵션',existing],['신규 옵션',fresh]] as const){
        const box=node('div',undefined,'workforce-result-option')
        box.append(node('small',label),node('strong',options[perk.id]+' +'+perk.value+'%'))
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
      if(!train(profile,currentSlot,w)){feedback('재훈련 석재와 대기 중인 결과를 확인하세요.');return}
      if(officer.legacy&&!remember(snapshot(officer))){Object.assign(profile,before);w.stock[trainingResource]=stone;feedback('계승 명부를 저장할 수 없습니다.');return}
      commit(retraining)
    },currentSlot===null||w.stock[trainingResource]<cost||w.over)
    reroll.classList.add('primary')
    confirmTools.append(reroll,node('small',w.stock[trainingResource]<cost?'석재 '+(cost-w.stock[trainingResource])+'개 부족':currentSlot===null?'위에서 재훈련할 옵션을 선택하세요.':'선택한 옵션만 다시 뽑습니다.'))
    board.append(confirmTools)
  }

  function recruitment(focusDetail=false){
    show('모집')
    const w=world(),beds=Math.max(0,housingCapacity(w)-w.workers.length)
    const controls=node('div',undefined,'stack')
    controls.append(node('h3','일반 인부'),
      node('p','빈 숙소 '+beds+'칸 · 석재 '+w.stock[4]+'개'))
    const crew=node('div',undefined,'row')
    for(const count of batchSizes)crew.append(action(count+'명 · 석재 '+count*workerCost.stone+'개',()=>{
      if(hireWorkers(w,count))commit(recruitment);else feedback('숙소 정원이나 자원이 부족합니다.')
    },beds<count||w.stock[4]<workerCost.stone*count))
    controls.append(crew,node('h3','직책자 카드'),node('p','카드 1장당 철괴·구리괴·금괴 각 1개 · 소지 '+ingotNames.map((name,i)=>name+' '+w.ingots[i]).join(' / ')))
    const due=nextTribute(w)
    const tributeIngots=due.ingots.flatMap((count,index)=>count?[ingotNames[index]+' '+count]:[])
    if(tributeIngots.length)controls.append(node('small',due.day+'일 차 공물 · '+tributeIngots.join(' / ')+' · 모집과 같은 재고를 사용합니다.'))
    const draws=node('div',undefined,'row')
    for(const count of batchSizes){
      const missing=cardsMissing(w,count)
      const title=missing.some(Boolean)?count+'장 · 부족 '+missing.flatMap((n,i)=>n?[ingotNames[i]+' '+n]:[]).join(', '):count+'장 모집'
      draws.append(action(title,()=>{
        if(drawCards(w,count)){
          cardId=undefined;markedCards.clear();commit(recruitment)
          body.closest('dialog')?.scrollTo(0,0)
        }
      },w.cards.length>0||missing.some(Boolean)))
    }
    controls.append(draws)
    const links=node('div',undefined,'row')
    links.append(action('조직으로',org))
    body.append(links)
    if(!w.cards.length){body.append(controls);return}
    links.append(node('small','미처리 카드 '+w.cards.length+'장 · 결과를 처리한 뒤 새로 모집할 수 있습니다.'))
    const grid=node('div',undefined,'candidate-grid')
    for(const card of w.cards){
      const tier=rarities[card.profile.rarity]
      const box=node('div',undefined,'candidate-card')
      box.style.setProperty('--guild-rarity',tier.color)
      box.classList.toggle('candidate-selected',cardId===card.id)
      const info=action('',()=>{cardId=card.id;recruitment(true)})
      info.setAttribute('aria-label',card.name+' '+tier.name+' 카드 상세')
      info.setAttribute('aria-pressed',String(cardId===card.id))
      info.append(collectible(card,dutyLabel(card.profile),'candidate'))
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
    const found=comparisons(w,card),recommend=found.find(entry=>!entry.incumbent?.locked)
    const description=recommend
      ?recommend.slot.name+' · '+recommend.team.name+' '+recommend.duty.label+' '+percent(recommend.delta)
      :'교체 가능한 비교 대상 없음'
    const heading=node('h3',card.name+' · '+rarities[card.profile.rarity].name,'card-detail-start')
    body.append(heading,
      node('p','추천 직무 · '+dutyLabel(card.profile)),node('p','예상 효율 차이 · '+description))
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
      next.append(node('strong','신규 후보'),collectible(card,dutyLabel(card.profile),'detail'),profileView(card.profile))
      const previous=node('div',undefined,'stack')
      previous.append(node('strong',old?'기존 직책자':'비교 직책자 없음'))
      if(old)previous.append(collectible(old,positionName(w,old.position),'detail'),profileView(old.profile))
      if(record)previous.append(node('small',record.duty.label+' · 예상 효율 '+percent(record.before-1)+' → '+percent(record.after-1)+' · 차이 '+percent(record.delta)))
      apply.textContent=old?'기존 직책자 교체':position?'보유 후 임명':'예비 보유'
      apply.disabled=!!old?.locked||!position&&reserveCount(w)>=reserveLimit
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
      const line=node('div',undefined,'group')
      line.append(node('strong',type.name+' · +'+type.beds+'명 · '+type.width+'×'+type.height),
        node('small','흙 '+type.soil+' · 석재 '+type.stone+' · 철괴 '+type.iron))
      const surfaceAvailable=housingSurfacePlots(w,kind).length>0
      line.append(action(surfaceAvailable?'지도에서 '+type.name+' 자리 선택':'빈 지상 부지가 필요합니다',()=>api.placeHousing(kind),!surfaceAvailable||w.over))
      if(!onSurface){
        const choices=w.cells.flatMap((cell,id)=>cell.room&&housingFits(w,id,kind)?[[String(id),'방 '+xAt(id)+', '+yAt(id)] as [string,string]]:[])
        if(choices.length){
          const point=select('설치할 기존 방',choices,roomAnchor!==undefined&&choices.some(([id])=>id===String(roomAnchor))?String(roomAnchor):undefined)
          line.append(point,action('기존 방에 숙소 건설',()=>{
            if(buildHousing(w,Number(point.value),kind))commit(()=>housing());else feedback('완성된 빈 방과 건설 자재를 확인하세요.')
          },w.stock[soilResource]<type.soil||w.stock[4]<type.stone||w.ingots[1]<type.iron))
        }
      }
      body.append(line)
    }
  }
  function reset(){
    officerId=undefined;cardId=undefined;roomAnchor=undefined;rarity='all';duty='all';markedCards.clear()
    addingTeam=undefined;officerPage=0;trainingSlot=null
    openedTeams.clear();openedPartMenus.clear();orgTransferOpen=false;orgPartAddOpen=false;transferFrom='';transferTo='';transferCount='1'
  }
  return {org,officers,retraining,recruitment,housing,reset}
}
