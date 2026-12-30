/**
 * EXAMPLE DATA, ALL OF IT MADE UP. Only for working on the interface without a network.
 * It is written to public/data-example (kept out of git) and the interface shows a fixed warning when it is in use.
 * It goes through the same buildReit as real data, so it also exercises the pipeline.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { DataIndex } from '../src/core/types.ts'
import { buildReit, summarize } from './build.ts'
import type { Filing } from './edgar.ts'
import { FactStore, type CompanyFacts, type Fact } from './xbrl.ts'
import type { UniverseEntry } from './universe.ts'

const OUT = join(import.meta.dirname, '..', 'public', 'data-example')
const ENDS: string[] = []
for (let y = 2020; y <= 2026; y++) for (const md of ['03-31', '06-30', '09-30', '12-31']) if (`${y}-${md}` <= '2026-09-30') ENDS.push(`${y}-${md}`)
const startOf = (e: string) => `${e.slice(0, 5)}${{ '03': '01', '06': '04', '09': '07', '12': '10' }[e.slice(5, 7)]}-01`

interface Spec { e: UniverseEntry; name: string; rev: number; margin: number; growth: number; debt: number; shares: number; price: number; noDebt?: boolean; noExpenses?: boolean }
const u = (ticker: string, sector: string, subsector: string, capKey: string, category: 'equity' | 'mortgage' = 'equity'): UniverseEntry => ({ cik: 0, ticker, sector, subsector, capKey, category })
const SPECS: Spec[] = [
  { e: u('XOFA', 'Office', 'Example', 'office-sunbelt'), name: 'Example Office A', rev: 240e6, margin: 0.66, growth: 0.012, debt: 3.1e9, shares: 168e6, price: 27 },
  { e: u('XRES', 'Residential', 'Example', 'multifamily-coastal'), name: 'Example Apartments B', rev: 470e6, margin: 0.7, growth: 0.009, debt: 6.6e9, shares: 66e6, price: 262 },
  { e: u('XIND', 'Industrial', 'Example', 'industrial'), name: 'Example Warehouses C', rev: 180e6, margin: 0.75, growth: 0.02, debt: 1.4e9, shares: 90e6, price: 98 },
  { e: u('XRET', 'Retail', 'Example', 'shopping-center'), name: 'Example Retail D', rev: 320e6, margin: 0.71, growth: 0.007, debt: 5.2e9, shares: 300e6, price: 21 },
  { e: u('XHOT', 'Hotels', 'Example', 'hotel'), name: 'Example Hotels E', rev: 210e6, margin: 0.31, growth: 0.004, debt: 1.1e9, shares: 200e6, price: 8.4 },
  { e: u('XSEM', 'Healthcare', 'Example', 'healthcare'), name: 'Example without NOI F', rev: 90e6, margin: 0.7, growth: 0.01, debt: 0.9e9, shares: 80e6, price: 15, noExpenses: true },
  { e: u('XCXA', 'Self storage', 'Example', 'storage'), name: 'Example net cash G', rev: 60e6, margin: 0.72, growth: 0.015, debt: 0.02e9, shares: 55e6, price: 58 },
  { e: u('XMTG', 'Mortgage', 'Example', 'mortgage', 'mortgage'), name: 'Example Mortgage H', rev: 110e6, margin: 0.4, growth: 0.002, debt: 4e9, shares: 120e6, price: 11 },
]

function facts(s: Spec): CompanyFacts {
  const flows: Record<string, Fact[]> = {}
  const stocks: Record<string, Fact[]> = {}
  const shares: Record<string, Fact[]> = {}
  const ps: Record<string, Fact[]> = {}
  ENDS.forEach((end, i) => {
    const w = 1 + 0.03 * Math.sin(i * 1.7)
    const rev = s.rev * (1 + s.growth) ** (i - ENDS.length + 1) * w
    const noi = rev * s.margin, dep = rev * 0.34, ga = rev * 0.045, int = s.debt * 0.0105, gain = i % 6 === 2 ? rev * 0.1 : 0
    const ni = noi - dep - ga - int + gain
    const base = { accn: `0000000000-${end.slice(2, 4)}-${String(i).padStart(6, '0')}`, form: end.endsWith('12-31') ? '10-K' : '10-Q', filed: new Date(Date.parse(end) + 32 * 864e5).toISOString().slice(0, 10) }
    const fl = (k: string, val: number) => (flows[k] ??= []).push({ start: startOf(end), end, val, ...base })
    const stk = (k: string, val: number) => (stocks[k] ??= []).push({ end, val, ...base })
    fl('Revenues', rev)
    if (!s.noExpenses) { fl('CostOfRealEstateRevenue', rev - noi); fl('DepreciationDepletionAndAmortization', dep); fl('InterestExpense', int); fl('ProfitLoss', ni) }
    fl('GeneralAndAdministrativeExpense', ga); fl('NetIncomeLossAvailableToCommonStockholdersBasic', ni); fl('GainLossOnSaleOfProperties', gain)
    if (s.e.capKey.startsWith('office')) fl('PaymentsForCapitalImprovements', rev * 0.12)
    if (!s.noDebt) stk('LongTermDebt', s.debt * (0.9 + (0.1 * i) / ENDS.length))
    stk('CashAndCashEquivalentsAtCarryingValue', s.rev * 0.4 + (s.e.ticker === 'XCXA' ? 9e7 : 0)); stk('StockholdersEquity', s.shares * s.price * 0.8)
    stk('EquityMethodInvestments', s.rev * 0.8); stk('DevelopmentInProcess', s.rev * 1.1); stk('AccountsPayableAndAccruedLiabilitiesCurrentAndNoncurrent', s.rev * 0.9)
    ;(shares.WeightedAverageNumberOfDilutedSharesOutstanding ??= []).push({ start: startOf(end), end, val: s.shares, ...base })
    ;(ps.CommonStockDividendsPerShareDeclared ??= []).push({ start: startOf(end), end, val: Math.round(s.price * 1.05) / 100, ...base })
  })
  const wrap = (o: Record<string, Fact[]>, unit: string) => Object.entries(o).map(([k, v]) => [k, { units: { [unit]: v } }])
  return { cik: 0, entityName: s.name, facts: { 'us-gaap': Object.fromEntries([...wrap(flows, 'USD'), ...wrap(stocks, 'USD'), ...wrap(shares, 'shares'), ...wrap(ps, 'USD/shares')]) } }
}

const now = '2026-12-30T12:00:00.000Z'
const details = SPECS.map((s) => {
  const filings: Filing[] = [...ENDS].reverse().map((end) => ({ form: end.endsWith('12-31') ? '10-K' : '10-Q', filed: end, period: end, accn: 'example', url: 'https://example.com', items: '' }))
  const points = Array.from({ length: 1250 }, (_, i) => ({ d: new Date(Date.parse('2026-12-29') - (1249 - i) * 1.45 * 864e5).toISOString().slice(0, 10), c: s.price * (0.82 + 0.18 * (i / 1249) + 0.09 * Math.sin(i / 90) * (1 - i / 1249) + 0.012 * Math.sin(i * 2.1) * (i < 1249 ? 1 : 0)) }))
  return buildReit({ entry: s.e, name: s.name, cik: 0, exchange: 'Example', filings, store: new FactStore(facts(s)), factsCollectedAt: now, price: { provider: 'example', label: 'Made-up price', series: { points, dividends: [], splits: [], sourceUrl: 'https://example.com', collectedAt: now } }, releases: [], now })
})
await mkdir(join(OUT, 'reits'), { recursive: true })
for (const d of details) await writeFile(join(OUT, 'reits', `${d.ticker}.json`), JSON.stringify(d))
const index: DataIndex = { generatedAt: now, dataset: 'example', priceProvider: 'Made-up price', reits: details.map(summarize), excluded: [{ ticker: 'XOUT', name: 'Example left out', why: 'Example of a company without enough data' }] }
await writeFile(join(OUT, 'index.json'), JSON.stringify(index))
console.log(`Made-up example written to public/data-example (${details.length} companies).`)
