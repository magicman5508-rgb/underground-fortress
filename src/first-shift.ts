import type { TributeReport } from './expedition.ts'

export type FirstShift = 'dig' | 'aim' | 'collect' | 'check' | 'offer'
export type TutorialState = 'done' | 'skipped'

export function firstShift(state: {
  day: number; over: boolean; tribute: number; hasTunnel: boolean; digging: boolean;
  tutorial?: TutorialState; report: TributeReport
}): FirstShift | undefined {
  if (state.over || state.tribute !== 0 || state.day > 2 || state.tutorial) return
  if (state.report.resources.length && state.report.resources.every(item => item.missing === 0)) return 'offer'
  if (state.hasTunnel) return state.report.resources.some(item => item.available > 0) ? 'check' : 'collect'
  return state.digging ? 'aim' : 'dig'
}
