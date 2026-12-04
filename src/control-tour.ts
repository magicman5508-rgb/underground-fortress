import type {FirstShift} from './first-shift.ts'

// Follow the toolbar from left to right, then show the three controls above it.
export const controlTour=[
  {id:'pan',name:'지도',tip:'화면을 밀어 지상과 지하를 둘러봐요.'},
  {id:'dig',name:'터널 굴착',tip:'열린 곳에서 선을 그으면 굴착팀이 파요.'},
  {id:'ore-mine',name:'광석 채굴',tip:'발견한 광맥을 눌러 채굴팀을 정해요.'},
  {id:'work',name:'작업 현황',tip:'진행 중인 명령을 확인하고 일시정지하거나 취소해요.'},
  {id:'org',name:'조직',tip:'팀에 인부를 배치하고 파트장과 사장을 임명해요.'},
  {id:'roster',name:'직책자 명부',tip:'직책자 카드의 능력을 비교하고 재훈련해요.'},
  {id:'construction',name:'건설',tip:'숙소·제련소·창고를 짓고 확장해요.'},
  {id:'market',name:'창고',tip:'모아 둔 재료와 남은 보관 공간을 확인해요.'},
  {id:'forge',name:'제련',tip:'광석은 주괴로, 흙은 석재로 가공해요.'},
  {id:'recruit',name:'모집',tip:'일반 인부를 고용하거나 직책자 카드를 뽑아요.'},
  {id:'saveMenu',name:'저장',tip:'현재 회차를 저장하거나 백업하고 홈으로 돌아가요.'},
  {id:'expedition',name:'공물',tip:'드래곤에게 바칠 재료와 마감 시간을 확인해요.'},
  {id:'pause',name:'일시정지',tip:'필요할 때 시간을 멈추고 계획을 세워요.'},
  {id:'speed',name:'배속',tip:'1배·2배·4배로 게임 속도를 바꿔요.'},
] as const

export function shouldExplainControls(state:{day:number;over:boolean;tribute:number;hasTunnel:boolean;tutorial?:string;tutorialIntro?:true}){
  return !state.over&&state.tribute===0&&state.day===1&&!state.hasTunnel&&!state.tutorial&&!state.tutorialIntro
}

export function firstShiftTarget(phase:FirstShift,draft:boolean,digActive:boolean){
  if(phase==='dig')return 'dig'
  if(phase==='aim')return draft?'apply':undefined
  if(phase==='collect')return digActive?'work':'dig'
  return 'tribute-summary'
}
