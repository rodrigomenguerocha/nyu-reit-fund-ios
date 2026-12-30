import { describe, expect, it } from 'vitest'
import { DEFAULT_INCLUDE, bridgeTotals, valueReit, type Assumptions } from './valuation.ts'
import type { Datum, ReitSummary } from './types.ts'
import { sliderBounds, CAP_RATE_GUIDE } from './assumptions.ts'

const d = (v: number | null, why?: string): Datum => ({ v, ...(why ? { why } : {}) })
export const reit = (over: Partial<ReitSummary> = {}): ReitSummary => ({
  ticker: 'TST', name: 'Test', cik: '0', exchange: 'NYSE', category: 'equity', sector: 'Office', subsector: 'Office', capKey: 'office',
  price: { close: 10, prevClose: 9.8, date: '2026-01-02', provider: 'test' },
  quarterEnd: '2025-12-31', quarterLabel: '4Q25', filedAt: '2026-02-01', updatedAt: '2026-02-02',
  noi: { quarterAnnualized: d(100), ltm: d(96) }, netDebt: d(600), units: d(100),
  bridge: { jvInvestments: d(30), development: d(20), otherAssets: d(null), preferred: d(100), jvInterests: d(10), otherLiabilities: d(40) },
  bookPerShare: d(8), ffoPerShareQ: d(0.25), ffoPerShareLtm: d(1), coreFfoPerShareQ: d(null), coreFfoPerShareLtm: d(null),
  affoPerShareQ: d(null), affoPerShareLtm: d(0.8), dividendAnnual: d(0.5), noiGrowthYoY: d(0.02), sameStoreNoiGrowth: d(null), occupancy: d(null),
  leasingSpread: d(null), debtMaturityYears: d(null), netDebtToEbitdare: d(6), interestCoverage: d(3), unsecuredPct: d(0.8), ffoGrowthYoY: d(0.03),
  noiConfidence: 'high', noiConfidenceWhy: null, structureIssue: null, sources: [], ...over,
})
const a: Assumptions = { capRate: 0.05, basis: 'quarter', customNoi: null, include: DEFAULT_INCLUDE }

describe('valueReit', () => {
  it('builds the bridge with the included assets and liabilities', () => {
    expect(bridgeTotals(reit().bridge, DEFAULT_INCLUDE)).toEqual({ assets: 50, liabilities: 150 })
    const v = valueReit(reit(), a)
    expect(v.navPerShare.value).toBeCloseTo(13, 8)
    expect(v.premium.value).toBeCloseTo(10 / 13 - 1, 8)
    expect(v.impliedCap.value).toBeCloseTo(100 / 1700, 10)
    expect(v.marketCap.value).toBe(1000)
    expect(v.enterpriseValue.value).toBe(1710)
  })
  it('simple version: with everything off, only property value minus net debt remains', () => {
    const none = Object.fromEntries(Object.keys(DEFAULT_INCLUDE).map((k) => [k, false])) as Assumptions['include']
    expect(valueReit(reit(), { ...a, include: none }).navPerShare.value).toBeCloseTo(14, 8)
  })
  it('switches the NOI basis', () => {
    expect(valueReit(reit(), { ...a, basis: 'ltm' }).propertyValue.value).toBeCloseTo(1920, 8)
    expect(valueReit(reit(), { ...a, basis: 'custom', customNoi: 120 }).propertyValue.value).toBeCloseTo(2400, 8)
    expect(valueReit(reit(), { ...a, basis: 'custom' }).navPerShare.reason).toBe('Enter an annual NOI')
  })
  it('carries the reason for missing NOI through to the result', () => {
    const r = reit({ noi: { quarterAnnualized: d(null, 'Revenue is not in the filing'), ltm: d(null) } })
    expect(valueReit(r, a).navPerShare.reason).toBe('Revenue is not in the filing')
    expect(valueReit(r, a).impliedCap.reason).toBe('Revenue is not in the filing')
  })
  it('a mortgage REIT gets no property NAV but does get price to book', () => {
    const v = valueReit(reit({ category: 'mortgage', capKey: 'mortgage' }), a)
    expect(v.applicable).toBe(false)
    expect(v.navPerShare.value).toBeNull()
    expect(v.impliedCap.value).toBeNull()
    expect(v.priceToBook.value).toBeCloseTo(1.25, 8)
  })
  it('missing multiples do not become zero', () => {
    const v = valueReit(reit(), a)
    expect(v.pFfo.value).toBe(10)
    expect(v.pAffo.value).toBeCloseTo(12.5, 8)
    expect(v.pCoreFfo.value).toBeNull()
  })
})

describe('cap rate assumptions', () => {
  it('every range is consistent', () => {
    for (const [k, g] of Object.entries(CAP_RATE_GUIDE)) {
      if (g.fit === 'none') continue
      expect(g.low, k).toBeLessThan(g.ref)
      expect(g.ref, k).toBeLessThan(g.high)
    }
  })
  it('the slider always reaches the implied cap rate', () => {
    const b = sliderBounds(CAP_RATE_GUIDE.office!, 0.12)
    expect(b.max).toBeGreaterThanOrEqual(0.125 - 1e-9)
    expect(b.min).toBeLessThan(0.065)
  })
})
