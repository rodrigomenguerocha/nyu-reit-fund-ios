import { describe, expect, it } from 'vitest'
import { buildReit, summarize, weekly, type BuildInput } from './build.ts'
import { FactStore, type Fact } from './xbrl.ts'

// Empresa fictícia mínima: um trimestre com linhas fáceis de somar de cabeça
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
  entry: { ticker: 'T', category: 'equity', sector: 'S', subsector: 'S', capKey: 'office' }, name: 'T', cik: 1, exchange: 'NYSE',
  filings: [{ form: '10-Q', filed: '2026-10-30', period: end, accn: b.accn, url: 'https://x', items: '' }],
  store: new FactStore(facts(over)), factsCollectedAt: 'z', price: { why: 'sem fonte' }, releases: [], now: '2026-12-01', ...x,
})

describe('montagem do REIT', () => {
  it('NOI por dois caminhos que concordam tem confiança alta e fonte rastreável', () => {
    const r = buildReit(input())
    expect(r.noi.quarterAnnualized.v).toBe(2800) // (1.000 - 300) × 4
    expect(r.noiConfidence).toBe('alta')
    expect(r.netDebt.v).toBe(4800)
    expect(r.ffoPerShareQ.v).toBeCloseTo(5.5, 10) // (150 + 400) / 100
    const src = r.sources[r.netDebt.s![0]!]!
    expect(src.accn).toBe(b.accn)
    expect(src.url).toContain('sec.gov/Archives/edgar/data/1/')
  })
  it('todo número presente tem fonte ou motivo de ausência', () => {
    const r = buildReit(input())
    for (const [k, d] of Object.entries(r.quarters[0]!.d)) expect(d!.v === null ? !!d!.why : (d!.s?.length ?? 0) > 0, k).toBe(true)
  })
  it('sem despesas nem resultado operacional, NOI fica indisponível com motivo', () => {
    const none = { units: {} }
    const r = buildReit(input({ CostOfRealEstateRevenue: none, OperatingIncomeLoss: none, InterestExpense: none }))
    expect(r.noi.quarterAnnualized.v).toBeNull()
    expect(r.noi.quarterAnnualized.why).toMatch(/despesa/)
  })
  it('conferência manual substitui o cálculo e registra o documento', () => {
    const r = buildReit(input({}, { curated: { docs: { d: { label: 'Suplemento', url: 'https://y', collectedAt: 'z' } }, quarters: { [end]: { noi: { v: 710, doc: 'd', where: 'p. 9' } } } } }))
    expect(r.noi.quarterAnnualized.v).toBe(2840)
    expect(r.sources[r.noi.quarterAnnualized.s![0]!]).toMatchObject({ kind: 'curated', label: 'Suplemento', concept: 'p. 9' })
  })
  it('sem preço, guarda o motivo; doze meses incompletos não viram estimativa', () => {
    const r = buildReit(input())
    expect(r.price.why).toBe('sem fonte')
    expect(r.noi.ltm.v).toBeNull()
  })
  it('resumo da lista não carrega histórico', () => {
    const s = summarize(buildReit(input()))
    expect('quarters' in s).toBe(false)
    expect(s.sources).toEqual([])
  })
  it('histórico semanal guarda o último fechamento da semana', () => {
    expect(weekly([{ d: '2026-12-21', c: 1 }, { d: '2026-12-24', c: 2 }, { d: '2026-12-28', c: 3 }])).toEqual([{ d: '2026-12-24', c: 2 }, { d: '2026-12-28', c: 3 }])
  })
})
