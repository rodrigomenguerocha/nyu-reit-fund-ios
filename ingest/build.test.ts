import { describe, expect, it } from 'vitest'
import { buildReit, markStopped, summarize, thin, type BuildInput } from './build.ts'
import { FactStore, type Fact } from './xbrl.ts'

// Minimal made-up company: one quarter with lines that are easy to add up by hand
const end = '2026-09-30', start = '2026-07-01'
const b = { accn: '0000000001-26-000001', form: '10-Q', filed: '2026-10-30' }
const fl = (val: number): Fact[] => [{ start, end, val, ...b }]
const st = (val: number): Fact[] => [{ end, val, ...b }]
const usd = (o: Record<string, Fact[]>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { units: { USD: v } }]))
const facts = (over: Record<string, unknown> = {}) => ({ cik: 1, entityName: 'T', facts: { 'us-gaap': {
  ...usd({
    Revenues: fl(1000), CostOfRealEstateRevenue: fl(300), OperatingIncomeLoss: fl(250), DepreciationDepletionAndAmortization: fl(400), GeneralAndAdministrativeExpense: fl(50),
    InterestExpense: fl(100), ProfitLoss: fl(150), NetIncomeLossAvailableToCommonStockholdersBasic: fl(150), LongTermDebt: st(5000), CashAndCashEquivalentsAtCarryingValue: st(200), StockholdersEquity: st(4000),
  }),
  WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: fl(100) } }, ...over,
} } })
const input = (over: Record<string, unknown> = {}, x: Partial<BuildInput> = {}): BuildInput => ({
  entry: { cik: 1, ticker: 'T', category: 'equity', sector: 'S', subsector: 'S', capKey: 'office' }, name: 'T', cik: 1, exchange: 'NYSE',
  filings: [{ form: '10-Q', filed: '2026-10-30', period: end, accn: b.accn, url: 'https://x', items: '' }],
  store: new FactStore(facts(over)), factsCollectedAt: 'z', price: { why: 'no source' }, releases: [], now: '2026-12-01', ...x,
})

describe('building a REIT record', () => {
  it('NOI from two paths that agree is high confidence and traceable', () => {
    const r = buildReit(input())
    expect(r.noi.quarterAnnualized.v).toBe(2800) // (1,000 - 300) × 4
    expect(r.noiConfidence).toBe('high')
    expect(r.netDebt.v).toBe(4800)
    expect(r.ffoPerShareQ.v).toBeCloseTo(5.5, 10) // (150 + 400) / 100
    const src = r.sources[r.netDebt.s![0]!]!
    expect(src.accn).toBe(b.accn)
    expect(src.url).toContain('sec.gov/Archives/edgar/data/1/')
  })
  it('every field has a source or a reason for being missing', () => {
    const r = buildReit(input())
    for (const [k, d] of Object.entries(r.quarters[0]!.d)) expect(d!.v === null ? !!d!.why : (d!.s?.length ?? 0) > 0, k).toBe(true)
  })
  it('without expenses or operating income, NOI is unavailable and says why', () => {
    const none = { units: {} }
    const r = buildReit(input({ CostOfRealEstateRevenue: none, OperatingIncomeLoss: none, InterestExpense: none }))
    expect(r.noi.quarterAnnualized.v).toBeNull()
    expect(r.noi.quarterAnnualized.why).toMatch(/expense/i)
  })
  it('a hand-checked value replaces the calculation and records the document', () => {
    const r = buildReit(input({}, { curated: { docs: { d: { label: 'Supplement', url: 'https://y', collectedAt: 'z' } }, quarters: { [end]: { noi: { v: 710, doc: 'd', where: 'p. 9' } } } } }))
    expect(r.noi.quarterAnnualized.v).toBe(2840)
    expect(r.sources[r.noi.quarterAnnualized.s![0]!]).toMatchObject({ kind: 'curated', label: 'Supplement', concept: 'p. 9' })
  })
  it('without a price it keeps the reason, and an incomplete year is not estimated', () => {
    const r = buildReit(input())
    expect(r.price.why).toBe('no source')
    expect(r.noi.ltm.v).toBeNull()
  })
  it('the list summary carries no history', () => {
    const s = summarize(buildReit(input()))
    expect('quarters' in s).toBe(false)
    expect(s.sources).toEqual([])
  })
  it('history keeps every recent close and one a week before that', () => {
    const old = [{ d: '2026-01-05', c: 1 }, { d: '2026-01-08', c: 2 }]
    const recent = [{ d: '2026-12-21', c: 3 }, { d: '2026-12-24', c: 4 }, { d: '2026-12-28', c: 5 }]
    expect(thin([...old, ...recent])).toEqual([old[1], ...recent])
  })
})

it('marks a stock that stopped trading, and only that one', () => {
  const q = (date: string | null) => ({ price: { close: 1, prevClose: 1, date, provider: 'x' } as { close: number; prevClose: number; date: string | null; provider: string; stopped?: true } })
  const all = [q('2026-12-30'), q('2026-12-23'), q('2026-12-04'), q(null)]
  expect(markStopped(all)).toEqual([all[2]])
  expect(all.map((r) => r.price.stopped)).toEqual([undefined, undefined, true, undefined])
})
