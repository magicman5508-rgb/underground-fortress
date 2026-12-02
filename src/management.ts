import {surfaceChoices} from './facilities.ts'
import {officerPortrait} from './officer-portrait.ts'
import {options,rarities,train,trainingCost,resolveTraining,type Profile} from './recruit.ts'
import {equipmentOptions,equip,ingotNames,materials,nextTribute,snapshot,type Legacy,type Pickaxe} from './expedition.ts'
import {resources,soilResource,xAt,yAt,type World} from './world.ts'
import {appoint,batchSizes,bestDuty,buildHousing,cardsMissing,comparisons,discardCards,dismiss,drawCards,hireWorkers,
  housingCapacity,housingFits,housingOccupancy,housingReady,housingTypes,jobNames,jobsFor,keepCard,moveWorkers,
  officerAt,optionActive,positionName,positions,profileEffect,removeHousing,removePart,removeTeam,reserveCount,
  reserveLimit,teamJob,teamLimit,teamSize,traitActive,workerCost,type Officer,type Position,type Job} from './organization.ts'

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
const renamed=(current:string)=>window.prompt('이름을 입력하세요.',current)?.trim().slice(0,24)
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
  feedback:(text:string)=>void;remember:(entry:Legacy)=>boolean;
}){
  const {body,show,commit,feedback,remember}=api
  const world=api.world
  const openedTeams=new Set<number>()
  const openedPartMenus=new Set<number>()
  let orgTransferOpen=false,orgPartAddOpen=false
  let transferFrom='',transferTo='',transferCount='1'
  let officerId:number|undefined,cardId:number|undefined
  let rarity='all',duty='all',workerTeam='all',officerPage=0
  let trainingSlot:number|null=null
  const markedCards=new Set<number>()
  let roomAnchor:number|undefined

  function org(){
    const dialog=body.closest('dialog')
    const returning=!!body.querySelector('.org-dashboard')
    const scrollTop=returning?dialog?.scrollTop??0:0
    const focused=document.activeElement instanceof HTMLElement?document.activeElement.dataset.orgFocus:undefined
    show('조직')
    const w=world(), unassigned=teamSize(w,null)
    const dashboard=node('section',undefined,'org-dashboard')
    const counts=node('div',undefined,'org-overview')
    const stat=(label:string,value:string,kind='')=>{
      const item=node('div',undefined,'org-stat'+(kind?' '+kind:''))
      item.append(node('span',label),node('strong',value))
      return item
    }
    const leader=officerAt(w,'leader')
    const lead=stat('총괄 리더',leader?.name??'공석')
    if(leader)lead.append(node('small',rarities[leader.profile.rarity].name))
    counts.append(stat('일반 인부 / 정원',w.workers.length+' / '+housingCapacity(w)+'명'),stat('배치',w.workers.length-unassigned+'명'),
      stat('미배치',unassigned+'명',unassigned?'org-unassigned':''),lead)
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
    navigation.append(action('인부 명부',()=>switchTo(workers)),action('직책자 관리',()=>switchTo(officers)),action('재훈련',()=>switchTo(retraining)),
      action('모집',()=>switchTo(recruitment)),action('숙소',()=>switchTo(housing)),
      toolToggle('인원 이동','org-transfer-panel',orgTransferOpen,()=>{orgTransferOpen=!orgTransferOpen;orgPartAddOpen=false}),
      toolToggle('파트 추가','org-add-panel',orgPartAddOpen,()=>{orgPartAddOpen=!orgPartAddOpen;orgTransferOpen=false}))
    dashboard.append(counts,navigation)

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
    const roles=[['mine','광산'],['haul','운반'],['build','건설']] as const
    const roleLabels={mine:'광산',haul:'운반',build:'건설'}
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
    for(const [role,label] of roles)addButtons.append(action(label+' 파트',()=>{
      const name=renamed(label+'파트')
      if(name){w.parts.push({id:w.serial++,name,role});orgPartAddOpen=false;commit(org)}
    }))
    addButtons.id='org-add-panel'
    addButtons.hidden=!orgPartAddOpen
    dashboard.append(transfer,addButtons)

    const hierarchy=node('div',undefined,'org-hierarchy')
    if(!w.parts.length)hierarchy.append(node('p','아직 파트가 없습니다. 위의 ‘파트 추가’에서 시작하세요.','org-empty'))
    for(const part of w.parts){
      const teams=w.teams.filter(t=>t.part===part.id)
      const total=teams.reduce((sum,t)=>sum+teamSize(w,t.id),0)
      const card=node('article',undefined,'org-part org-role-'+part.role)
      const header=node('div',undefined,'org-part-head')
      const title=node('div',undefined,'org-title')
      const partLeader=officerAt(w,`part:${part.id}`)
      title.append(node('span',roleLabels[part.role]+' 파트','org-role-label'),
        node('h3',part.name),node('small','파트장 · '+displayName(partLeader)))
      const countArea=node('div',undefined,'org-part-count')
      countArea.append(node('strong',total+'명'),node('small',teams.length+'팀'))
      header.append(title,countArea)
      card.append(header)
      const group=node('div',undefined,'org-teams')
      if(!teams.length)group.append(node('p','등록된 팀 없음','org-empty'))
      for(const team of teams){
        const members=teamSize(w,team.id),jobId=teamJob(w,team)??jobsFor(part.role)[0]
        const leader=officerAt(w,`team:${team.id}`)
        const {detail,header}=disclosure('',openedTeams.has(team.id),open=>open?openedTeams.add(team.id):openedTeams.delete(team.id),'org-team')
        const title=node('span',undefined,'org-team-title')
        title.append(node('strong',team.name),node('small',jobNames[jobId]))
        const teamInfo=node('span',undefined,'org-team-info')
        teamInfo.append(node('strong',members+' / '+teamLimit+'명'),node('small','팀장 · '+displayName(leader)))
        header.dataset.orgFocus='team-'+team.id
        header.append(title,teamInfo)
        const job=select('작업 종류',jobsFor(part.role).map(id=>[id,jobNames[id]]),jobId)
        job.disabled=jobsFor(part.role).length===1
        job.dataset.orgFocus='job-'+team.id
        job.onchange=()=>{team.job=job.value as Job;commit(org)}
        const plus=action('+1 배치',()=>{if(moveWorkers(w,null,team.id,1))commit(org)},!unassigned||members>=teamLimit)
        const minus=action('−1 미배치',()=>{if(moveWorkers(w,team.id,null,1))commit(org)},!members)
        plus.dataset.orgFocus='plus-'+team.id
        minus.dataset.orgFocus='minus-'+team.id
        const manage=node('div',undefined,'org-team-manage')
        const actions=node('div',undefined,'org-team-actions')
        const renameTeam=action('이름 변경',()=>{const name=renamed(team.name);if(name){team.name=name;commit(org)}})
        renameTeam.dataset.orgFocus='rename-'+team.id
        const deleteTeam=action('팀 삭제',()=>{
          if(confirm('소속 인부와 직책자를 미배치로 이동하고 팀 명령을 취소할까요?')&&removeTeam(w,team.id)){
            openedTeams.delete(team.id);commit(org)
          }
        })
        deleteTeam.classList.add('org-danger')
        actions.append(plus,minus,renameTeam,deleteTeam)
        if(job.disabled)manage.append(node('small','고정 작업 · '+jobNames[jobId]))
        else manage.append(labeled('작업 종류',job))
        if(part.role==='haul'){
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
        detail.append(manage)
        group.append(detail)
      }
      card.append(group)
      const footer=node('div',undefined,'org-part-actions')
      const createTeam=action('+ 팀 추가',()=>{
        const name=renamed('새 팀')
        if(name){
          const id=w.serial++
          w.teams.push({id,name,part:part.id,job:jobsFor(part.role)[0]})
          openedTeams.add(id);commit(org)
        }
      })
      createTeam.dataset.orgFocus='add-'+part.id
      const {detail}=disclosure('파트 설정',openedPartMenus.has(part.id),open=>open?openedPartMenus.add(part.id):openedPartMenus.delete(part.id),'org-part-settings')
      const partActions=node('div',undefined,'org-settings-actions')
      const deletePart=action('파트 삭제',()=>{
        if(confirm('파트를 삭제하고 인부와 직책자를 미배치로 이동할까요?')&&removePart(w,part.id)){
          openedPartMenus.delete(part.id)
          for(const t of teams)openedTeams.delete(t.id)
          commit(org)
        }
      })
      deletePart.classList.add('org-danger')
      partActions.append(action('이름 변경',()=>{const name=renamed(part.name);if(name){part.name=name;commit(org)}}),deletePart)
      detail.append(partActions)
      footer.append(createTeam,detail)
      card.append(footer)
      hierarchy.append(card)
    }
    dashboard.append(hierarchy)
    body.append(dashboard)
    if(returning&&focused){
      const next=dashboard.querySelector<HTMLElement>('[data-org-focus="'+CSS.escape(focused)+'"]')
      if(next?.matches(':disabled')&&next.closest('details')?.firstElementChild instanceof HTMLElement){
        (next.closest('details')!.firstElementChild as HTMLElement).focus({preventScroll:true})
      }else next?.focus({preventScroll:true})
    }
    dialog?.scrollTo(0,scrollTop)
  }

  const workforcePageSize=12
  function workforcePage(label:string,active:'workers'|'officers'|'training'){
    show(label)
    const board=node('section',undefined,'workforce-board')
    const navigation=node('div',undefined,'workforce-nav')
    for(const [key,title,render] of [['workers','인부 명부',workers],['officers','직책자 관리',officers],['training','재훈련',retraining],['org','조직으로',org]] as const){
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
  function workers(){
    const board=workforcePage('인부 명부','workers')
    const w=world()
    const teamMap=new Map(w.teams.map(team=>[team.id,team]))
    const partMap=new Map(w.parts.map(part=>[part.id,part.name]))
    const teamLabel=(team:typeof w.teams[number])=>[partMap.get(team.part),team.name].filter(Boolean).join(' / ')
    if(workerTeam!=='all'&&workerTeam!==''&&!teamMap.has(Number(workerTeam)))workerTeam='all'
    const members=new Map<string,typeof w.workers>()
    for(const worker of w.workers){
      const key=worker.team!==null&&teamMap.has(worker.team)?String(worker.team):''
      const group=members.get(key)??[]
      group.push(worker)
      members.set(key,group)
    }
    const tools=node('div',undefined,'workforce-tools')
    const options:[string,string][]=[['','미배치'],...w.teams.map(team=>[String(team.id),teamLabel(team)] as [string,string])]
    const filter=select('소속 팀',[['all','전체 팀'],...options],workerTeam)
    filter.onchange=()=>{workerTeam=filter.value;workers()}
    tools.append(node('p','일반 인부 '+w.workers.length+'명 · 미배치 '+(members.get('')?.length??0)+'명'),filter)
    board.append(tools)
    const groups=node('div',undefined,'worker-groups')
    const updates:Array<()=>void>=[]
    for(const [key,label] of options){
      if(workerTeam!=='all'&&workerTeam!==key)continue
      const people=members.get(key)??[]
      const detail=node('details',undefined,'worker-group')
      detail.open=workerTeam===key
      const summary=node('summary')
      const info=node('span',undefined,'worker-group-title')
      const job=teamJob(w,teamMap.get(Number(key)))
      info.append(node('strong',label))
      if(job)info.append(node('small',jobNames[job]))
      summary.append(info,node('strong',people.length+'명','worker-group-count'))
      detail.append(summary)
      const list=node('ul',undefined,'worker-list')
      for(const worker of people){
        const row=node('li')
        const status=node('span',undefined,'worker-status')
        const updateStatus=()=>{
          const value=!key&&!worker.load?'배치 대기':worker.status==='미배치'&&key?'작업 명령 대기':worker.status||'대기'
          if(status.textContent!==value)status.textContent=value
        }
        updateStatus()
        updates.push(()=>{if(detail.open)updateStatus()})
        row.append(node('span',worker.name),status)
        list.append(row)
      }
      detail.ontoggle=()=>{if(detail.open)for(const update of updates)update()}
      detail.append(people.length?list:node('p','소속 인부가 없습니다.','workforce-empty'))
      groups.append(detail)
    }
    board.append(groups)
    if(updates.length){
      const dialog=body.closest('dialog')
      const statusTimer=window.setInterval(()=>{
        if(!groups.isConnected||!dialog?.open){window.clearInterval(statusTimer);return}
        for(const update of updates)update()
      },500)
    }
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
    const board=workforcePage('직책자 관리','officers')
    const w=world()
    const filters=node('div',undefined,'workforce-tools')
    const tier=select('희귀도',[['all','모든 희귀도'],...rarities.map((r,i)=>[String(i),r.name] as [string,string])],rarity)
    const duties=[...new Set(w.officers.map(o=>dutyLabel(o.profile)))]
    if(duty!=='all'&&!duties.includes(duty))duty='all'
    const role=select('추천 직무',[['all','모든 직무'],...duties.map(d=>[d,d] as [string,string])],duty)
    tier.onchange=()=>{rarity=tier.value;officerPage=0;officers()}
    role.onchange=()=>{duty=role.value;officerPage=0;officers()}
    filters.append(node('p','예비 직책자 '+reserveCount(w)+' / '+reserveLimit+'명'),tier,role,action('모집',()=>{recruitment();body.closest('dialog')?.scrollTo(0,0)}))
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
    const picks=select('장착 곡괭이',[['','기본 장비'],...w.pickaxes.filter(p=>!w.officers.some(o=>o!==officer&&o.pickaxe===p.id)).map(p=>[String(p.id),'#'+p.id+' '+pickTitle(p)] as [string,string])],officer.pickaxe===null?'':String(officer.pickaxe))
    picks.onchange=()=>{if(equip(w,officer,Number(picks.value)||null))commit(officers);else feedback('장비를 장착할 수 없습니다.')}
    const controls=node('div',undefined,'row workforce-controls')
    controls.append(seat,action('직책 적용',()=>{
      const target=seat.value as Position||null
      const incumbent=target?officerAt(w,target):undefined
      if(incumbent&&incumbent!==officer&&!confirm(displayName(incumbent)+'와 직책을 교체할까요?'))return
      if(appoint(w,officer,target))commit(officers);else feedback('예비 슬롯과 잠긴 직책자를 확인하세요.')
    }),picks,action(officer.locked?'잠금 해제':'잠금',()=>{
      officer.locked=!officer.locked;commit(officers)
    }),action('해고',()=>{
      if(confirm(officer.name+'을 해고할까요? 곡괭이는 창고로 돌아갑니다.')&&dismiss(w,officer))commit(officers)
    },officer.locked))
    detail.append(controls)
    const pick=w.pickaxes.find(p=>p.id===officer.pickaxe)
    if(pick)detail.append(node('small',pickDetail(pick)))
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
    controls.append(chooser,node('p','보유 자금 '+w.coins+' G · 재훈련 '+profile.attempts+'회'))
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
    const reroll=action('재훈련 시작 · '+cost+' G',()=>{
      if(currentSlot===null)return
      if(profile.slot===null&&!confirm((currentSlot+1)+'번을 영구 재훈련 슬롯으로 지정할까요?'))return
      const before=structuredClone(profile),coins=w.coins
      if(!train(profile,currentSlot,w)){feedback('재훈련 자금과 대기 중인 결과를 확인하세요.');return}
      if(officer.legacy&&!remember(snapshot(officer))){Object.assign(profile,before);w.coins=coins;feedback('계승 명부를 저장할 수 없습니다.');return}
      commit(retraining)
    },currentSlot===null||w.coins<cost||w.over)
    reroll.classList.add('primary')
    confirmTools.append(reroll,node('small',w.coins<cost?'재훈련 자금 '+(cost-w.coins)+' G 부족':currentSlot===null?'위에서 재훈련할 옵션을 선택하세요.':'선택한 옵션만 다시 뽑습니다.'))
    board.append(confirmTools)
  }

  function recruitment(focusDetail=false){
    show('모집')
    const w=world(),beds=Math.max(0,housingCapacity(w)-w.workers.length)
    const controls=node('div',undefined,'stack')
    controls.append(node('h3','일반 인부'),
      node('p','빈 숙소 '+beds+'칸 · 자금 '+w.coins+' G · 석재 '+w.stock[4]+'개'))
    const crew=node('div',undefined,'row')
    for(const count of batchSizes)crew.append(action(count+'명 · '+count*workerCost.coins+' G + 석재 '+count*workerCost.stone,()=>{
      if(hireWorkers(w,count))commit(recruitment);else feedback('숙소 정원이나 자원이 부족합니다.')
    },beds<count||w.coins<workerCost.coins*count||w.stock[4]<workerCost.stone*count))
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
    if(onSurface)body.append(node('small','지상 부지를 고르세요. 건설팀 또는 굴착·채굴·시공팀이 완공하면 정원이 늘어납니다.'))
    for(const facility of w.housing){
      if(anchor!==undefined&&anchor!==facility.anchor)continue
      const type=housingTypes[facility.kind],line=node('div',undefined,'group')
      line.append(node('strong',type.name+' #'+facility.id),
        node('p','수용 '+housingOccupancy(w,facility.id)+' / '+type.beds+'명 · '+(facility.surface?'지상 부지 '+(xAt(facility.anchor)+1)+'번':'위치 '+xAt(facility.anchor)+', '+yAt(facility.anchor))+
          ' · '+(housingReady(facility)?'완공':'건설 '+Math.floor(100*facility.progress/type.seconds)+'%')),
        action('철거',()=>{if(confirm('숙소를 철거할까요? 기존 인부는 유지됩니다.')&&removeHousing(w,facility.id))commit(()=>housing())}))
      body.append(line)
    }
    if(anchor!==undefined)body.append(action('전체 숙소 보기',()=>housing()))
    body.append(action('숙소 상태 새로고침',()=>housing()))
    for(const [kind,type] of housingTypes.entries()){
      const sites=onSurface?surfaceChoices(type.width):w.cells.flatMap((cell,id)=>cell.room?[id]:[])
      const choices=sites.filter(id=>housingFits(w,id,kind)).map(id=>[String(id),onSurface?'지상 부지 '+(xAt(id)+1)+'번':'방 '+xAt(id)+', '+yAt(id)] as [string,string])
      const line=node('div',undefined,'group')
      line.append(node('strong',type.name+' · +'+type.beds+'명 · '+type.width+'×'+type.height),
        node('small','흙 '+type.soil+' · 석재 '+type.stone+' · 철괴 '+type.iron+' · '+type.coins+' G'))
      const point=select(onSurface?'설치할 지상 부지':'설치할 방',choices.length?choices:[['',onSurface?'빈 지상 부지가 필요합니다':'완성된 방이 필요합니다']],roomAnchor!==undefined&&choices.some(([id])=>id===String(roomAnchor))?String(roomAnchor):undefined)
      line.append(point,action('건설 명령',()=>{
        if(buildHousing(w,Number(point.value),kind))commit(()=>housing());else feedback(onSurface?'빈 지상 부지와 건설 자재를 확인하세요.':'완성된 빈 방과 건설 자재를 확인하세요.')
      },!choices.length||w.stock[soilResource]<type.soil||w.stock[4]<type.stone||w.ingots[1]<type.iron||w.coins<type.coins))
      body.append(line)
    }
  }
  function reset(){
    officerId=undefined;cardId=undefined;roomAnchor=undefined;rarity='all';duty='all';markedCards.clear()
    workerTeam='all';officerPage=0;trainingSlot=null
    openedTeams.clear();openedPartMenus.clear();orgTransferOpen=false;orgPartAddOpen=false;transferFrom='';transferTo='';transferCount='1'
  }
  return {org,workers,officers,retraining,recruitment,housing,reset}
}
