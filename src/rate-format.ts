const twoDecimals=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2})
export const rateNumber=(value:number)=>twoDecimals.format(value)
export const durationText=(seconds:number)=>seconds>0&&seconds<.01
  ?rateNumber(seconds*1000)+'ms':rateNumber(seconds)+'초'
export function secondsPerUnit(seconds:number){
  return Number.isFinite(seconds)&&seconds>0?'1개 / '+durationText(seconds):''
}
