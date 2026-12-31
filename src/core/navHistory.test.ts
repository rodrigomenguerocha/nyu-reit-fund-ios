import { describe, expect, it } from 'vitest'
import { bookHistory, navHistory, valueOn } from './navHistory.ts'
import { DEFAULT_INCLUDE, valueReit, type Assumptions } from './valuation.ts'
import { reit } from './valuation.test.ts'
import type { Datum, QuarterField, QuarterRow, ReitDetail } from './types.ts'

const d = (v: number | null): Datum => ({ v })
const q = (label: string, end: string, filed: string, f: Partial<Record<QuarterField, number | null>>, odd?: string): QuarterRow => ({
  label, end, filed, d: { ...Object.fromEntries(Object.entries({ noi: 25, netDebt: 600, totalUnits: 100, ...f }).map(([k, v]) => [k, d(v)])), noi: { v: f.noi === undefined ? 25 : f.noi, ...(odd ? { odd } : {}) } },
})
const last = q('4Q25', '2025-12-31', '2026-02-10', { jvInvestments: 30, development: 20, preferred: 100, jvInterests: 10, otherLiabilities: 40 })
const make = (...past: QuarterRow[]): ReitDetail => ({ ...reit(), quarters: [...past, last], priceHistory: [], dividends: [], filings: [] })
const a: Assumptions = { capRate: 0.05, basis: 'quarter', customNoi: null, include: DEFAULT_INCLUDE }
const same = { jvInvestments: 30, development: 20, preferred: 100, jvInterests: 10, otherLiabilities: 40 }

describe('NAV over time', () => {
  it('ends on the NAV of the page and dates each value by its filing', () => {
    const r = make(q('3Q25', '2025-09-30', '2025-11-05', { ...same, noi: 20 }))
    const { points } = navHistory(r, a)
    // 20 x 4 / 5% = 1600, minus 600 of debt, plus 50, minus 150, over 100 shares
    expect(points).toEqual([{ from: '2025-11-05', label: '3Q25', v: 9 }, { from: '2026-02-10', label: '4Q25', v: valueReit(r, a).navPerShare.value }])
  })
  it('holds a line published once a year, and ignores one that is not in the NAV of today', () => {
    const r = make(q('2Q25', '2025-06-30', '2025-08-05', { ...same, otherAssets: 500 }), q('3Q25', '2025-09-30', '2025-11-05', { ...same, development: null }))
    expect(navHistory(r, a).points.map((p) => p.v)).toEqual([13, 13, 13])
  })
  it('ignores a balance sheet line that jumps for one quarter', () => {
    const r = make(q('1Q25', '2025-03-31', '2025-05-05', same), q('2Q25', '2025-06-30', '2025-08-05', { ...same, jvInvestments: 900 }), q('3Q25', '2025-09-30', '2025-11-05', same))
    expect(navHistory(r, a).points.map((p) => p.v)).toEqual([13, 13, 13, 13])
  })
  it('leaves out a quarter with an odd NOI or a share count that comes back, and says why', () => {
    const r = make(q('1Q25', '2025-03-31', '2025-05-05', same), q('2Q25', '2025-06-30', '2025-08-05', { ...same, totalUnits: 160 }), q('3Q25', '2025-09-30', '2025-11-05', same, 'NOI is 92% of revenue'))
    const h = navHistory(r, a)
    expect(h.points.map((p) => p.label)).toEqual(['1Q25', '4Q25'])
    expect(h.skipped.map((s) => s.label)).toEqual(['2Q25', '3Q25'])
    expect(h.skipped[1]!.why).toMatch(/92%/)
  })
  it('keeps an NOI typed by hand out of the past', () => {
    const r = make(q('3Q25', '2025-09-30', '2025-11-05', same))
    expect(navHistory(r, { ...a, basis: 'custom', customNoi: 120 }).points).toEqual([{ from: '2026-02-10', label: '4Q25', v: 17 }])
  })
  it('has nothing to draw when there is no NAV today', () => {
    expect(navHistory({ ...make(), netDebt: d(null) }, a).points).toEqual([])
  })
  it('gives the value public on a day', () => {
    const { points } = navHistory(make(q('3Q25', '2025-09-30', '2025-11-05', { ...same, noi: 20 })), a)
    expect(valueOn(points, '2025-11-04')).toBeNull()
    expect(valueOn(points, '2026-02-09')!.label).toBe('3Q25')
    expect(valueOn(points, '2026-02-10')!.label).toBe('4Q25')
  })
  it('tracks book value for a mortgage REIT', () => {
    const r = make(q('3Q25', '2025-09-30', '2025-11-05', { equityCommon: 1000, preferred: 100, dilutedShares: 100 }))
    expect(bookHistory(r).points.map((p) => p.v)).toEqual([9, 8])
  })
})
