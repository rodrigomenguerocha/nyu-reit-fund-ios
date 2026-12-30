import { describe, expect, it } from 'vitest'
import { FactStore, ltm, quarterLabel, type Fact } from './xbrl.ts'

const f = (start: string | undefined, end: string, val: number, filed = '2026-01-01'): Fact => ({ ...(start ? { start } : {}), end, val, accn: `a-${end}-${filed}`, form: '10-Q', filed })
const store = (facts: Fact[], tag = 'X') => new FactStore({ cik: 1, entityName: 't', facts: { 'us-gaap': { [tag]: { units: { USD: facts } } } } })

describe('quarters from XBRL', () => {
  it('uses the direct quarterly value when there is one', () => {
    const p = store([f('2025-01-01', '2025-06-30', 210), f('2025-04-01', '2025-06-30', 110)]).quarter('X', '2025-06-30')!
    expect(p.v).toBe(110)
    expect(p.derived).toBe(false)
  })
  it('derives the quarter from year-to-date values and keeps both facts', () => {
    const p = store([f('2025-01-01', '2025-03-31', 100), f('2025-01-01', '2025-06-30', 210)]).quarter('X', '2025-06-30')!
    expect(p.v).toBe(110)
    expect(p.derived).toBe(true)
    expect(p.facts).toHaveLength(2)
  })
  it('derives the fourth quarter as full year minus nine months', () => {
    const p = store([f('2025-01-01', '2025-09-30', 330), f('2025-01-01', '2025-12-31', 450)]).quarter('X', '2025-12-31')!
    expect(p.v).toBe(120)
  })
  it('derives the fourth quarter from the other three when there is no nine-month value', () => {
    const p = store([f('2025-01-01', '2025-03-31', 100), f('2025-04-01', '2025-06-30', 110), f('2025-07-01', '2025-09-30', 120), f('2025-01-01', '2025-12-31', 450)]).quarter('X', '2025-12-31')!
    expect(p.v).toBe(120)
    expect(p.derived).toBe(true)
  })
  it('returns null when only the year-to-date value exists', () => {
    expect(store([f('2025-01-01', '2025-06-30', 210)]).quarter('X', '2025-06-30')).toBeNull()
  })
  it('after a restatement the latest filing wins', () => {
    const p = store([f('2025-04-01', '2025-06-30', 110, '2025-08-01'), f('2025-04-01', '2025-06-30', 105, '2026-08-01')]).quarter('X', '2025-06-30')!
    expect(p.v).toBe(105)
  })
  it('balance sheet values are not mixed up with flows', () => {
    const s = store([f(undefined, '2025-06-30', 900), f('2025-04-01', '2025-06-30', 110)])
    expect(s.instant('X', '2025-06-30')!.v).toBe(900)
    expect(s.quarter('X', '2025-06-30')!.v).toBe(110)
  })
  it('quarter label and twelve-month sum', () => {
    expect(quarterLabel('2026-09-30')).toBe('3Q26')
    expect(quarterLabel('2025-12-31')).toBe('4Q25')
    expect(ltm([1, 2, 3, 4])).toBe(10)
    expect(ltm([1, null, 3, 4])).toBeNull()
    expect(ltm([1, 2, 3])).toBeNull()
  })
})
