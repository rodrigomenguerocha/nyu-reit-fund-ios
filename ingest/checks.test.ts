import { describe, expect, it } from 'vitest'
import type { Datum, QuarterRow } from '../src/core/types.ts'
import { checkHistory, marginJumps, structureIssue } from './build.ts'
import { depreciationFor } from './extract.ts'
import { FactStore, type Fact } from './xbrl.ts'

const q = (label: string, ffo: number | null, units = 100, m: Datum['m'] = 'calculated'): QuarterRow => ({ end: label, label, d: { ffoPerShare: { v: ffo, m }, totalUnits: { v: units, m: 'reported' } } }) as QuarterRow
const ffo = (rows: QuarterRow[]) => rows.map((r) => r.d.ffoPerShare!.v)

describe('second look at the quarterly history', () => {
  it('drops a quarter whose share count was filed in the wrong unit', () => {
    const rows = [q('3Q26', 1), q('2Q26', 1), q('1Q26', 1000, 0.1)]
    checkHistory(rows, true)
    expect(rows[2]!.d.totalUnits!.v).toBeNull()
    expect(ffo(rows)).toEqual([1, 1, null])
    expect(rows[2]!.d.ffoPerShare!.why).toMatch(/20 times/)
  })
  it('drops a calculated FFO with an untagged gain, and keeps its neighbors', () => {
    const rows = [q('3Q26', 0.6), q('2Q26', 1.12), q('1Q26', 0.62), q('4Q25', 0.6), q('3Q25', 0.58)]
    checkHistory(rows, true)
    expect(ffo(rows)).toEqual([0.6, null, 0.62, 0.6, 0.58])
  })
  it('never touches a figure read from the company', () => {
    const rows = [q('3Q26', 0.6), q('2Q26', 1.12, 100, 'curated'), q('1Q26', 0.62), q('4Q25', 0.6)]
    checkHistory(rows, true)
    expect(rows[1]!.d.ffoPerShare!.v).toBe(1.12)
  })
  it('leaves seasonal businesses alone', () => {
    const rows = [q('3Q26', 0.6), q('2Q26', 1.2), q('1Q26', 0.3), q('4Q25', 0.6)]
    checkHistory(rows, false)
    expect(ffo(rows)).toEqual([0.6, 1.2, 0.3, 0.6])
  })
})

describe('NOI margin', () => {
  const n = (end: string, noi: number, m: Datum['m'] = 'calculated') => ({ end, label: end, d: { noi: { v: noi, m }, revenue: { v: 100 } } }) as QuarterRow
  it('flags a quarter far from the others', () => {
    const j = marginJumps([n('d', 90), n('c', 71), n('b', 75), n('a', 75), n('z', 74)])
    expect([...j.keys()]).toEqual(['d'])
    expect(j.get('d')).toMatch(/90% of revenue this quarter, against about 74%/)
  })
  it('accepts normal movement and figures checked by hand', () => {
    expect(marginJumps([n('d', 77), n('c', 71), n('b', 75), n('a', 75)]).size).toBe(0)
    expect(marginJumps([n('d', 90, 'curated'), n('c', 75), n('b', 75), n('a', 75)]).size).toBe(0)
  })
})

describe('ownership', () => {
  const base = { jv: null, partners: null, equity: 600, debt: 400, jvIncome: 0, unitsMissing: null }
  it('accepts a simple structure', () => expect(structureIssue({ ...base, jv: 50, partners: 20 })).toBeNull())
  it('flags large joint ventures', () => expect(structureIssue({ ...base, jv: 370 })).toMatch(/Joint ventures are 37%/))
  it('flags large outside partners', () => expect(structureIssue({ ...base, partners: 250 })).toMatch(/Outside partners hold 20%/))
  it('flags joint venture income with no tagged value', () => expect(structureIssue({ ...base, jvIncome: 0.18 })).toMatch(/18% of income/))
})

describe('depreciation', () => {
  const f = (start: string, end: string, val: number): Fact => ({ start, end, val, accn: 'a', form: '10-Q', filed: '2026-08-01' })
  const store = (small: number) => new FactStore({ cik: 1, entityName: 't', facts: { 'us-gaap': {
    OtherDepreciationAndAmortization: { units: { USD: [f('2026-04-01', '2026-06-30', small)] } },
    DepreciationDepletionAndAmortization: { units: { USD: [f('2026-01-01', '2026-03-31', 160), f('2026-01-01', '2026-06-30', 325)] } },
  } } })
  it('prefers the main line when the quarterly tag is only office equipment', () => expect(depreciationFor(store(5), '2026-06-30')!.v).toBe(165))
  it('keeps the quarterly tag when both are close', () => expect(depreciationFor(store(160), '2026-06-30')!.v).toBe(160))
})
