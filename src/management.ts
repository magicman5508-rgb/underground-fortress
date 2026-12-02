import {options,rarities,train,trainingCost,resolveTraining,type Profile} from './recruit.ts'
import {equipmentOptions,equip,ingotNames,materials,nextTribute,snapshot,type Legacy,type Pickaxe} from './expedition.ts'
import {soilResource,xAt,yAt,type World} from './world.ts'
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

function profileView(profile:Profile,controls?:(slot:number)=>HTMLElement|undefined){
  const list=node('div',undefined,'option-list')
  const tier=rarities[profile.rarity]
  for(const [slot,perk] of profile.perks.entries()){
    const quality=(perk.value-tier.min)/(tier.max-tier.min)
    const row=node('div',undefined,'group option-detail'+(quality>=.9?' high-option':''))
    const title=node('strong',options[perk.id]+' +'+perk.value+'%')
    row.append(title)
    if(quality===1)title.append(node('span',' ★','option-star'))
    const meter=node('meter')
    meter.min=0;meter.max=1;meter.value=quality
    meter.setAttribute('aria-label',options[perk.id]+' 옵션 품질')
    row.append(meter,node('small',tier.min+'–'+tier.max+'%'+(optionActive(perk.id)?'':' · 향후 기능용')))
    const button=controls?.(slot)
    if(button)row.append(button)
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
  let rarity='all',duty='all'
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
    navigation.append(action('직책자 관리',()=>switchTo(officers)),action('모집',()=>switchTo(recruitment)),action('숙소',()=>switchTo(housing)),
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

  function officers(){
    show('직책자 관리')
    const w=world()
    body.append(node('p','예비 직책자 '+reserveCount(w)+' / '+reserveLimit+' · 총괄 리더 '+displayName(officerAt(w,'leader'))))
    const filters=node('div',undefined,'row')
    const tier=select('희귀도',[['all','모든 희귀도'],...rarities.map((r,i)=>[String(i),r.name] as [string,string])],rarity)
    const duties=[...new Set(w.officers.map(o=>dutyLabel(o.profile)))]
    const role=select('추천 직무',[['all','모든 직무'],...duties.map(d=>[d,d] as [string,string])],duty)
    tier.onchange=()=>{rarity=tier.value;officers()}
    role.onchange=()=>{duty=role.value;officers()}
    filters.append(tier,role,action('모집',recruitment),action('조직으로',org))
    body.append(filters)
    const available=w.officers.filter(o=>(rarity==='all'||Number(rarity)===o.profile.rarity)&&(duty==='all'||dutyLabel(o.profile)===duty))
    const list=node('div',undefined,'row')
    for(const officer of available){
      const name=displayName(officer)+' · '+positionName(w,officer.position)+(officer.locked?' · 잠금':'')
      const item=action(name,()=>{officerId=officer.id;officers()})
      item.style.color=rarities[officer.profile.rarity].color
      list.append(item)
    }
    body.append(list)
    const officer=available.find(o=>o.id===officerId)??available[0]
    if(!officer)return
    officerId=officer.id
    const profile=officer.profile
    body.append(node('h3',displayName(officer)),node('p','추천 직무 · '+dutyLabel(profile)))
    const slots=positions(w)
    const seat=select('임명할 직책',[['','미임명'],...slots.map(s=>[s.id,s.name+(officerAt(w,s.id)?.locked?' · 잠금':'')] as [string,string])],officer.position??'')
    const picks=select('장착 곡괭이',[['','기본 장비'],...w.pickaxes.filter(p=>!w.officers.some(o=>o!==officer&&o.pickaxe===p.id)).map(p=>[String(p.id),'#'+p.id+' '+pickTitle(p)] as [string,string])],officer.pickaxe===null?'':String(officer.pickaxe))
    picks.onchange=()=>{if(equip(w,officer,Number(picks.value)||null))commit(officers);else feedback('장비를 장착할 수 없습니다.')}
    const controls=node('div',undefined,'row')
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
    body.append(controls)
    const pick=w.pickaxes.find(p=>p.id===officer.pickaxe)
    if(pick)body.append(node('small',pickDetail(pick)))
    body.append(profileView(profile,slot=>{
      if(profile.slot!==null&&slot!==profile.slot)return
      return action('재훈련 '+trainingCost(profile)+' G',()=>{
        if(profile.slot===null&&!confirm('이 슬롯을 영구 재훈련 슬롯으로 지정할까요?'))return
        const before=structuredClone(profile),coins=w.coins
        if(!train(profile,slot,w)){feedback('재훈련 자금과 대기 중인 결과를 확인하세요.');return}
        if(officer.legacy&&!remember(snapshot(officer))){Object.assign(profile,before);w.coins=coins;feedback('계승 명부를 저장할 수 없습니다.');return}
        commit(officers)
      },!!profile.pending)
    }))
    if(profile.pending&&profile.slot!==null){
      const existing=profile.perks[profile.slot]
      const box=node('div',undefined,'group'),row=node('div',undefined,'row')
      box.append(node('p','기존 · '+options[existing.id]+' +'+existing.value+'%'),
        node('p','신규 · '+options[profile.pending.id]+' +'+profile.pending.value+'%'))
      for(const [accept,label] of [[false,'기존 옵션 유지'],[true,'신규 옵션 수락']] as const)row.append(action(label,()=>{
        const before=structuredClone(profile)
        resolveTraining(profile,accept)
        if(officer.legacy&&!remember(snapshot(officer))){Object.assign(profile,before);feedback('계승 명부를 저장할 수 없습니다.');return}
        commit(officers)
      }))
      box.append(row);body.append(box)
    }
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
      box.style.borderColor=tier.color
      const info=action('',()=>{cardId=card.id;recruitment(true)})
      info.setAttribute('aria-label',card.name+' '+tier.name+' 카드 상세')
      info.append(node('span',card.name,'card-name'),node('strong',tier.name),node('small',dutyLabel(card.profile)),node('small','신규 후보'))
      info.style.color=tier.color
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
      next.append(node('strong','신규 · '+card.name),profileView(card.profile))
      const previous=node('div',undefined,'stack')
      previous.append(node('strong',old?'기존 · '+displayName(old):'비교 직책자 없음'))
      if(old)previous.append(profileView(old.profile))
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
    body.append(node('h3','일반 인부 '+w.workers.length+' / 정원 '+housingCapacity(w)))
    for(const facility of w.housing){
      if(anchor!==undefined&&anchor!==facility.anchor)continue
      const type=housingTypes[facility.kind],line=node('div',undefined,'group')
      line.append(node('strong',type.name+' #'+facility.id),
        node('p','수용 '+housingOccupancy(w,facility.id)+' / '+type.beds+'명 · 위치 '+xAt(facility.anchor)+', '+yAt(facility.anchor)+
          ' · '+(housingReady(facility)?'완공':'건설 '+Math.floor(100*facility.progress/type.seconds)+'%')),
        action('철거',()=>{if(confirm('숙소를 철거할까요? 기존 인부는 유지됩니다.')&&removeHousing(w,facility.id))commit(()=>housing())}))
      body.append(line)
    }
    if(anchor!==undefined)body.append(action('전체 숙소 보기',()=>housing()))
    body.append(action('숙소 상태 새로고침',()=>housing()))
    for(const [kind,type] of housingTypes.entries()){
      const choices=w.cells.flatMap((cell,id)=>cell.room&&housingFits(w,id,kind)?[[String(id),'방 '+xAt(id)+', '+yAt(id)] as [string,string]]:[])
      const line=node('div',undefined,'group')
      line.append(node('strong',type.name+' · +'+type.beds+'명 · '+type.width+'×'+type.height),
        node('small','흙 '+type.soil+' · 석재 '+type.stone+' · 철괴 '+type.iron+' · '+type.coins+' G'))
      const point=select('설치할 방',choices.length?choices:[['','완성된 방이 필요합니다']],roomAnchor!==undefined&&choices.some(([id])=>id===String(roomAnchor))?String(roomAnchor):undefined)
      line.append(point,action('건설 명령',()=>{
        if(buildHousing(w,Number(point.value),kind))commit(()=>housing());else feedback('완성된 빈 방과 건설 자재를 확인하세요.')
      },!choices.length||w.stock[soilResource]<type.soil||w.stock[4]<type.stone||w.ingots[1]<type.iron||w.coins<type.coins))
      body.append(line)
    }
  }
  function reset(){
    officerId=undefined;cardId=undefined;roomAnchor=undefined;rarity='all';duty='all';markedCards.clear()
    openedTeams.clear();openedPartMenus.clear();orgTransferOpen=false;orgPartAddOpen=false;transferFrom='';transferTo='';transferCount='1'
  }
  return {org,officers,recruitment,housing,reset}
}
