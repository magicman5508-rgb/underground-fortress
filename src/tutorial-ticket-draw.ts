export function firstTicketDrawHint({tickets,room,pending,usingTickets}:{
  tickets:number;room:number;pending:boolean;usingTickets:boolean
}){
  if(room<1)return {title:'명부에 자리가 없어요',tip:'직책자 명부에서 한 자리를 비운 뒤 돌아오세요.'}
  if(pending)return {title:'대기 중인 카드가 있어요',tip:'기존 카드를 명부에 넣거나 정리한 뒤 다시 모집하세요.'}
  if(!tickets)return {title:'보유 뽑기권 0장',tip:'다음 공물을 미리 내거나, 주괴 모집을 이용할 수 있어요.'}
  if(!usingTickets)return {title:'보유 뽑기권 '+tickets+'장',tip:'뽑기권 탭을 누르면 주괴를 쓰지 않고 1장을 뽑을 수 있어요.'}
  return {title:'보유 뽑기권 '+tickets+'장',tip:'아래 버튼을 누르면 뽑기권 1장만 써요. 주괴는 줄지 않아요.'}
}
