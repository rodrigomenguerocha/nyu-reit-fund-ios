import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { computeNav, impliedCapRate, premiumToNav, sensitivity } from './nav.ts'
import type { ReitDetail } from './types.ts'

/**
 * The table in data/curated/README.md, typed from the 3Q26 reports of two companies (thousands of dollars, prices of December 29, 2026).
 * It does not read the data files, so it fails if the formula changes and stays still when the data moves on.
 */
const CHECKED = {
  CUZ: {
    noiQuarter: 176_172, cap: 0.08, debt: 3_579_763, cash: 5_213, jv: 195_700, development: 277_366, other: 77_940, liabilities: 436_647, partners: 9_204, units: 165_813, price: 29.95,
    expected: { property: 8_808_600, nav: 5_339_205, perShare: 32.2, discount: 0.07, implied: 0.0835 },
  },
  ESS: {
    noiQuarter: 340_850, cap: 0.05, debt: 6_605_814, cash: 80_298, jv: 504_017, development: 210_654, other: 310_559, liabilities: 584_250, partners: 101_100, units: 66_496, price: 279.66,
    expected: { property: 27_268_000, nav: 21_082_364, perShare: 317.05, discount: 0.118, implied: 0.055 },
  },
} as const

const inputs = (c: (typeof CHECKED)[keyof typeof CHECKED]) => ({
  noi: c.noiQuarter * 4, capRate: c.cap, netDebt: c.debt - c.cash, otherAssets: c.jv + c.development + c.other, otherLiabilities: c.liabilities + c.partners, units: c.units,
})

describe.each(Object.entries(CHECKED))('%s in 3Q26', (ticker, c) => {
  it('adds up to the NAV in the table', () => {
    const r = computeNav(inputs(c))
    expect(r.propertyValue.value).toBeCloseTo(c.expected.property, 0)
    expect(r.nav.value).toBeCloseTo(c.expected.nav, 0)
    expect(r.navPerShare.value).toBeCloseTo(c.expected.perShare, 2)
    expect(-premiumToNav(c.price, r.navPerShare).value!).toBeCloseTo(c.expected.discount, 3)
  })
  it('gives back the price at the implied cap rate', () => {
    const cap = impliedCapRate({ ...inputs(c), price: c.price }).value!
    expect(cap).toBeCloseTo(c.expected.implied, 4)
    expect(computeNav({ ...inputs(c), capRate: cap }).navPerShare.value).toBeCloseTo(c.price, 6)
  })
  it('loses NAV as the cap rate rises', () => {
    const rows = sensitivity(inputs(c), c.price, [c.cap - 0.0025, c.cap, c.cap + 0.0025]).map((r) => r.navPerShare.value!)
    expect(rows[0]).toBeGreaterThan(rows[1]!)
    expect(rows[1]).toBeGreaterThan(rows[2]!)
  })

  const file = join(import.meta.dirname, '..', '..', 'public', 'data', 'reits', `${ticker}.json`)
  const saved = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as ReitDetail) : null
  it.skipIf(saved?.quarterLabel !== '3Q26')('matches the figures the interface shows', () => {
    const k = (v: number | null | undefined) => Math.round((v ?? NaN) / 1000)
    expect(k(saved!.noi.quarterAnnualized.v)).toBe(c.noiQuarter * 4)
    expect(k(saved!.netDebt.v)).toBe(c.debt - c.cash)
    expect(k(saved!.units.v)).toBe(c.units)
    expect(k(saved!.bridge.jvInvestments.v)).toBe(c.jv)
    expect(k(saved!.bridge.development.v)).toBe(c.development)
    expect(k(saved!.bridge.otherAssets.v)).toBe(c.other)
    expect(k(saved!.bridge.otherLiabilities.v)).toBe(c.liabilities)
    expect(k(saved!.bridge.jvInterests.v)).toBe(c.partners)
  })
})

it('charging corporate property management lowers the NAV of ESS', () => {
  const i = inputs(CHECKED.ESS)
  const r = computeNav({ ...i, noi: i.noi - 13_400 * 4 })
  expect(r.navPerShare.value).toBeCloseTo(300.93, 1)
  expect(-premiumToNav(CHECKED.ESS.price, r.navPerShare).value!).toBeCloseTo(0.071, 3)
})
