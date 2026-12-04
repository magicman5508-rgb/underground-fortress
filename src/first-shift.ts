import type { TributeReport } from './expedition.ts'

export type FirstShift = 'dig' | 'aim' | 'offer'
export type TutorialState = 'done' | 'skipped'

export function firstShift(state: {
  day: number; over: boolean; tribute: number; hasTunnel: boolean; digging: boolean;
  tutorial?: TutorialState; earlyOfferLocked?: boolean; report: TributeReport
}): FirstShift | undefined {
  if (state.over || state.tribute !== 0 || state.tutorial) return
  if (!state.earlyOfferLocked && state.report.resources.length && state.report.resources.every(item => item.missing === 0)) return 'offer'
  if (state.hasTunnel || state.day > 2) return
  return state.digging ? 'aim' : 'dig'
}
