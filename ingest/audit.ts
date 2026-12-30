import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { DataIndex, QuarterField, ReitDetail, ReitSummary } from '../src/core/types.ts'
import { guideFor } from '../src/core/assumptions.ts'
import { DEFAULT_INCLUDE, valueReit } from '../src/core/valuation.ts'

/** npm run data:audit: what is covered, what is missing and which numbers look wrong. */
const idx = JSON.parse(await readFile(join(import.meta.dirname, '..', 'public', 'data', 'index.json'), 'utf8')) as DataIndex
const eq = idx.reits.filter((r) => r.category === 'equity')
const pct = (n: number, d: number) => `${n}/${d}`
const has = (f: (r: ReitSummary) => unknown) => pct(eq.filter((r) => f(r) != null).length, eq.length)

console.log(`Generated ${idx.generatedAt}. ${eq.length} equity and ${idx.reits.length - eq.length} mortgage REITs, ${idx.excluded.length} left out.\n`)
console.log('Coverage, equity REITs')
for (const [k, f] of Object.entries<(r: ReitSummary) => unknown>({
  price: (r) => r.price.close, 'NOI (quarter)': (r) => r.noi.quarterAnnualized.v, 'NOI (12 months)': (r) => r.noi.ltm.v, 'net debt': (r) => r.netDebt.v, 'shares and units': (r) => r.units.v,
  'FFO per share': (r) => r.ffoPerShareQ.v, 'FFO, 12 months': (r) => r.ffoPerShareLtm.v, 'Core FFO': (r) => r.coreFfoPerShareQ.v, AFFO: (r) => r.affoPerShareQ.v, dividend: (r) => r.dividendAnnual.v, EBITDAre: (r) => r.netDebtToEbitdare.v, 'secured split': (r) => r.unsecuredPct.v,
})) console.log(`  ${k.padEnd(18)} ${has(f)}`)
const conf = (c: string) => eq.filter((r) => r.noiConfidence === c).length
console.log(`  NOI confidence     high ${conf('high')}, medium ${conf('medium')}, low ${conf('low')}`)

console.log('\nNo NOI')
for (const r of eq.filter((x) => x.noi.quarterAnnualized.v == null)) console.log(`  ${r.ticker.padEnd(6)} ${r.quarterLabel} ${r.noi.quarterAnnualized.why}`)
console.log('\nImplied cap rate outside 3% to 15%, or lagging quarter')
const count = new Map<string, number>()
for (const r of idx.reits) if (r.quarterEnd) count.set(r.quarterEnd, (count.get(r.quarterEnd) ?? 0) + 1)
const newest = [...count].sort((a, b) => b[1] - a[1])[0]![0]
for (const r of eq) {
  const v = valueReit(r, { capRate: guideFor(r.capKey).ref, basis: 'quarter', customNoi: null, include: DEFAULT_INCLUDE })
  const c = v.impliedCap.value
  const odd = c != null && (c < 0.03 || c > 0.15)
  const late = (r.quarterEnd ?? '') < newest.slice(0, 7)
  if (odd || late) console.log(`  ${r.ticker.padEnd(6)} ${r.quarterLabel} cap ${c == null ? 'n/a' : (c * 100).toFixed(1) + '%'} NOI ${r.noiConfidence}`)
}
console.log('\nQuarters far from the company median (unit slips and bad derivations look like this)')
const WATCH: [QuarterField, number][] = [['ffoPerShare', 8], ['affoPerShare', 10], ['totalUnits', 4], ['noi', 6], ['netDebt', 6]]
let far = 0
for (const s of idx.reits) {
  const d = JSON.parse(await readFile(join(import.meta.dirname, '..', 'public', 'data', 'reits', `${s.ticker}.json`), 'utf8')) as ReitDetail
  for (const [f, k] of WATCH) {
    const xs = d.quarters.flatMap((q) => (q.d[f]?.v ? [{ q: q.label, v: q.d[f]!.v! }] : []))
    if (xs.length < 4) continue
    const med = xs.map((x) => Math.abs(x.v)).sort((a, b) => a - b)[Math.floor(xs.length / 2)]!
    const bad = xs.filter((x) => Math.abs(x.v) > med * k)
    if (bad.length) { far++; console.log(`  ${s.ticker.padEnd(6)} ${f.padEnd(13)} median ${med.toPrecision(4)}: ${bad.slice(0, 4).map((x) => `${x.q} ${x.v.toPrecision(4)}`).join(', ')}`) }
  }
}
if (!far) console.log('  none')
console.log('\nLeft out')
for (const e of idx.excluded) console.log(`  ${e.ticker.padEnd(6)} ${e.name}: ${e.why}`)
