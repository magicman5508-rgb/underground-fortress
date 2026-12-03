import type { TributeReport } from './expedition.ts'

export type FirstShift = 'dig' | 'aim' | 'collect' | 'offer'
export function firstShift(state: {
  over: boolean; tribute: number; hasTunnel: boolean; digging: boolean; report: TributeReport
}): FirstShift | undefined {
  if (state.over || state.tribute !== 0) return
  if (state.report.resources.every(item => item.missing === 0)) return 'offer'
  if (state.hasTunnel) return 'collect'
  return state.digging ? 'aim' : 'dig'
}
