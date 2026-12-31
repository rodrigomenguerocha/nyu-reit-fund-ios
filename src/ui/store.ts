import { useSyncExternalStore } from 'react'
import { guideFor } from '../core/assumptions.ts'
import type { ReitSummary } from '../core/types.ts'
import { DEFAULT_INCLUDE, type Assumptions, type BridgeKey } from '../core/valuation.ts'

export type Theme = 'system' | 'light' | 'dark'
/** What the button at the right of each row shows, as in Stocks */
export type Shown = 'change' | 'premium' | 'implied' | 'yield' | 'mcap'
export type SortBy = 'mcap' | 'ticker' | 'shown'
interface State {
  v: 2
  theme: Theme
  /** REITs the user follows, in the order they were added */
  mine: string[]
  /** REITs picked for the comparison */
  picked: string[]
  /** List open in the sidebar: 'mine', 'all' or a property type */
  list: string
  shown: Shown
  sort: SortBy
  /** Period of the price chart */
  range: Range
  basis: 'quarter' | 'ltm'
  /** Shift applied to every reference cap rate, in basis points */
  shiftBps: number
  caps: Record<string, number>
  customNoi: Record<string, number>
  customOn: Record<string, boolean>
  include: Record<BridgeKey, boolean>
}
export type Range = '1M' | '3M' | '6M' | 'YTD' | '1Y' | '2Y'
const KEY = 'reit-nav'
const initial: State = { v: 2, theme: 'dark', mine: [], picked: [], list: 'all', shown: 'change', sort: 'mcap', range: '6M', basis: 'quarter', shiftBps: 0, caps: {}, customNoi: {}, customOn: {}, include: DEFAULT_INCLUDE }

let state: State = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<State>
    // Before version 2 the look followed the system. Keep the person's numbers, start on the new default
    return { ...initial, ...saved, ...(saved.v === 2 ? {} : { v: 2 as const, theme: initial.theme }) }
  } catch { return initial }
})()
const subs = new Set<() => void>()
export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private browsing */ }
  subs.forEach((f) => f())
}
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => state)

export const setCap = (t: string, c: number) => set((s) => ({ caps: { ...s.caps, [t]: c } }))
export const resetCap = (t: string) => set((s) => { const { [t]: _, ...caps } = s.caps; return { caps } })
export const toggleInclude = (k: BridgeKey) => set((s) => ({ include: { ...s.include, [k]: !s.include[k] } }))

export const toggleMine = (t: string) => set((s) => ({ mine: s.mine.includes(t) ? s.mine.filter((x) => x !== t) : [...s.mine, t] }))

export const referenceCap = (r: Pick<ReitSummary, 'capKey'>, shiftBps = 0) => Math.max(0.02, guideFor(r.capKey).ref + shiftBps / 1e4)

export function assumptionsFor(r: ReitSummary, s: State): Assumptions {
  return {
    capRate: s.caps[r.ticker] ?? referenceCap(r, s.shiftBps),
    basis: s.customOn[r.ticker] ? 'custom' : s.basis,
    customNoi: s.customNoi[r.ticker] ?? null,
    include: s.include,
  }
}

export function applyTheme(t: Theme) {
  if (t === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = t
  set({ theme: t })
}
