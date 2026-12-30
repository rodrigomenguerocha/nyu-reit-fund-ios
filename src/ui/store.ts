import { useSyncExternalStore } from 'react'
import { guideFor } from '../core/assumptions.ts'
import type { ReitSummary } from '../core/types.ts'
import { DEFAULT_INCLUDE, type Assumptions, type BridgeKey } from '../core/valuation.ts'

export type Theme = 'system' | 'light' | 'dark'
interface State {
  theme: Theme
  basis: 'quarter' | 'ltm'
  /** Deslocamento de todos os cap rates de referência, em pontos-base */
  shiftBps: number
  caps: Record<string, number>
  customNoi: Record<string, number>
  customOn: Record<string, boolean>
  include: Record<BridgeKey, boolean>
}
const KEY = 'reit-nav'
const initial: State = { theme: 'system', basis: 'quarter', shiftBps: 0, caps: {}, customNoi: {}, customOn: {}, include: DEFAULT_INCLUDE }

let state: State = (() => {
  try { return { ...initial, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<State>) } } catch { return initial }
})()
const subs = new Set<() => void>()
export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* navegação privada */ }
  subs.forEach((f) => f())
}
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => state)

export const setCap = (t: string, c: number) => set((s) => ({ caps: { ...s.caps, [t]: c } }))
export const resetCap = (t: string) => set((s) => { const { [t]: _, ...caps } = s.caps; return { caps } })
export const toggleInclude = (k: BridgeKey) => set((s) => ({ include: { ...s.include, [k]: !s.include[k] } }))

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
