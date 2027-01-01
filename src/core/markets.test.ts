import { describe, expect, it } from 'vitest'
import { averageOf, belowPeers, marketGroups } from './markets.ts'
import { DEFAULT_INCLUDE, type Assumptions } from './valuation.ts'
import type { ReitSummary } from './types.ts'
import { reit } from './valuation.test.ts'

const assume = (): Assumptions => ({ capRate: 0.05, basis: 'quarter', customNoi: null, include: DEFAULT_INCLUDE })
// Price, units and net debt make the property value: price × 100 + 600 + 150 − 50
const at = (ticker: string, cap: number, o: Partial<ReitSummary> = {}) => reit({ ticker, price: { close: (100 / cap - 700) / 100, prevClose: null, date: '2026-01-02', provider: 't' }, ...o })
const run = (rs: ReitSummary[], o: Partial<Parameters<typeof marketGroups>[2]> = {}) => marketGroups(rs, assume, { by: 'market', average: 'simple', ...o })

describe('average of a market', () => {
  it('weighted by size, simple and median give different answers', () => {
    const x = [{ cap: 0.04, noi: 400 }, { cap: 0.06, noi: 60 }, { cap: 0.1, noi: 10 }]
    expect(averageOf(x, 'size')).toBeCloseTo(470 / (10000 + 1000 + 100), 10)
    expect(averageOf(x, 'simple')).toBeCloseTo(0.2 / 3, 10)
    expect(averageOf(x, 'median')).toBe(0.06)
    expect(averageOf(x.slice(0, 2), 'median')).toBeCloseTo(0.05, 10)
    expect(averageOf([], 'simple')).toBeNull()
  })
  it('marks who is below, in line and above', () => {
    const [g] = run([at('LOW', 0.05), at('MID', 0.0655), at('TOP', 0.08)])
    expect(g!.average).toBeCloseTo(0.0651666, 5)
    expect(g!.peers.map((p) => [p.r.ticker, p.side])).toEqual([['LOW', 'below'], ['MID', 'line'], ['TOP', 'above']])
    expect(belowPeers([g!]).map((x) => x.p.r.ticker)).toEqual(['LOW'])
  })
  it('below the average and above NAV at the average are the same thing', () => {
    const [g] = run([at('A', 0.05), at('B', 0.06), at('C', 0.085)])
    for (const p of g!.peers) expect(Math.sign(p.r.price.close! - p.navAtAverage.value!)).toBe(-Math.sign(p.gap!))
  })
})

describe('who counts', () => {
  const base = [at('A', 0.05), at('B', 0.06), at('C', 0.07)]
  const avg = run(base)[0]!.average
  it('uncertain NOI shows up but does not move the average, unless asked', () => {
    const rs = [...base, at('LOW', 0.12, { noiConfidence: 'low' })]
    const g = run(rs)[0]!
    expect(g.average).toBe(avg)
    expect(g.peers.at(-1)).toMatchObject({ out: 'Uncertain NOI', side: null })
    expect(run(rs, { loose: true })[0]!.average).toBeGreaterThan(avg!)
  })
  it('leaves out stopped prices, joint ventures with no value and impossible cap rates', () => {
    const g = run([...base, at('STOP', 0.05, { price: { close: 13, prevClose: null, date: '2026-01-02', provider: 't', stopped: true } }), at('JV', 0.05, { jvUntagged: true }), at('ODD', 0.01), at('NONE', 0.05, { price: { close: null, prevClose: null, date: null, provider: null, why: 'No price' } })])[0]!
    expect(g.average).toBe(avg)
    expect(Object.fromEntries(g.peers.filter((p) => p.out).map((p) => [p.r.ticker, p.out]))).toMatchObject({ STOP: expect.stringContaining('No closing price after'), JV: expect.stringContaining('Joint venture'), ODD: expect.stringContaining('outside'), NONE: 'Price unavailable' })
  })
  it('one REIT is not an average, two are a weak one, and weak markets name nobody', () => {
    expect(run([at('A', 0.05)])[0]).toMatchObject({ average: null, weak: expect.stringContaining('Only one') })
    const two = run([at('A', 0.05), at('B', 0.08)])
    expect(two[0]!.weak).toContain('Only two')
    expect(belowPeers(two)).toEqual([])
    expect(run(base.map((r) => ({ ...r, sector: 'Specialty' })))[0]!.weak).toContain('different kinds')
  })
  it('says when one REIT is most of a weighted average, and skips mortgage REITs', () => {
    const big = at('BIG', 0.05, { units: { v: 5000 }, noi: { quarterAnnualized: { v: 3000 }, ltm: { v: 3000 } } })
    expect(run([big, ...base], { average: 'size' })[0]!.lead).toMatchObject({ ticker: 'BIG' })
    expect(run(base)[0]!.lead).toBeNull()
    expect(run(base.map((r) => ({ ...r, category: 'mortgage' as const })))).toEqual([])
  })
})
