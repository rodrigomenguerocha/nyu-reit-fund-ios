import { describe, expect, it } from 'vitest'
import { capRateLadder, computeNav, impliedCapRate, navPerShareDelta, premiumToNav, propertyValue, sensitivity, type NavInputs } from './nav.ts'
import { ok } from './types.ts'

// By hand: NOI 100 / 5% = 2,000; - 600 debt + 50 assets - 150 liabilities = 1,300; / 100 = 13.00
const base: NavInputs = { noi: 100, capRate: 0.05, netDebt: 600, otherAssets: 50, otherLiabilities: 150, units: 100 }

describe('NAV', () => {
  it('matches the formula worked out by hand', () => {
    const r = computeNav(base)
    expect(r.propertyValue.value).toBeCloseTo(2000, 8)
    expect(r.nav.value).toBeCloseTo(1300, 8)
    expect(r.navPerShare.value).toBeCloseTo(13, 8)
  })
  it('negative net debt (net cash) raises NAV', () => {
    expect(computeNav({ ...base, netDebt: -200 }).navPerShare.value).toBeCloseTo(21, 8)
  })
  it('zero net debt is not the same as missing', () => {
    expect(computeNav({ ...base, netDebt: 0 }).navPerShare.value).toBeCloseTo(19, 8)
    const r = computeNav({ ...base, netDebt: null })
    expect(r.navPerShare.value).toBeNull()
    expect(r.navPerShare.reason).toMatch(/Net debt/)
    expect(r.propertyValue.value).toBeCloseTo(2000, 8)
  })
  it('missing, zero or negative NOI never becomes a number', () => {
    for (const noi of [null, 0, -10, NaN]) {
      const r = computeNav({ ...base, noi })
      expect(r.navPerShare.value).toBeNull()
      expect(r.navPerShare.reason).toBeTruthy()
    }
  })
  it('zero shares does not produce infinity', () => {
    const r = computeNav({ ...base, units: 0 })
    expect(r.nav.value).toBeCloseTo(1300, 8)
    expect(r.navPerShare).toEqual({ value: null, reason: 'Share count is zero' })
    expect(computeNav({ ...base, units: null }).navPerShare.value).toBeNull()
  })
  it('zero or negative cap rate is rejected', () => {
    expect(propertyValue(100, 0).value).toBeNull()
    expect(propertyValue(100, -0.05).value).toBeNull()
  })
})

describe('premium and discount', () => {
  it('discount is negative and premium is positive', () => {
    expect(premiumToNav(10.4, ok(13)).value).toBeCloseTo(-0.2, 8)
    expect(premiumToNav(15.6, ok(13)).value).toBeCloseTo(0.2, 8)
  })
  it('negative NAV and missing price come back unavailable', () => {
    expect(premiumToNav(10, ok(-5)).value).toBeNull()
    expect(premiumToNav(10, ok(0)).value).toBeNull()
    expect(premiumToNav(null, ok(13)).reason).toBe('Price unavailable')
  })
})

describe('implied cap rate', () => {
  const inp = { noi: 100, price: 10, units: 100, netDebt: 600, otherAssets: 50, otherLiabilities: 150 }
  it('matches the reverse calculation by hand', () => {
    // 10 × 100 + 600 + 150 - 50 = 1,700; 100 / 1,700 = 5.882%
    expect(impliedCapRate(inp).value).toBeCloseTo(100 / 1700, 10)
  })
  it('is the exact inverse of NAV: at the implied cap rate, NAV per share = price', () => {
    const cap = impliedCapRate(inp).value!
    expect(computeNav({ ...base, capRate: cap }).navPerShare.value).toBeCloseTo(10, 8)
  })
  it('works with net cash', () => {
    expect(impliedCapRate({ ...inp, netDebt: -300 }).value).toBeCloseTo(100 / 800, 10)
  })
  it('missing or invalid inputs come back with a reason', () => {
    expect(impliedCapRate({ ...inp, noi: null }).reason).toBe('NOI unavailable')
    expect(impliedCapRate({ ...inp, price: null }).reason).toBe('Price unavailable')
    expect(impliedCapRate({ ...inp, units: 0 }).reason).toBe('Share count is zero')
    expect(impliedCapRate({ ...inp, netDebt: -5000 }).value).toBeNull()
  })
})

describe('sensitivity', () => {
  it('builds 25 bp steps without floating point noise', () => {
    expect(capRateLadder(0.05, 0.0025, 2)).toEqual([0.045, 0.0475, 0.05, 0.0525, 0.055])
  })
  it('drops zero or negative cap rates', () => {
    expect(capRateLadder(0.005, 0.0025, 4).every((c) => c > 0)).toBe(true)
  })
  it('NAV falls as the cap rate rises, and exactly one row is the base', () => {
    const rows = sensitivity(base, 10, capRateLadder(0.05))
    const navs = rows.map((r) => r.navPerShare.value!)
    expect([...navs].sort((a, b) => b - a)).toEqual(navs)
    expect(rows.filter((r) => r.isBase)).toHaveLength(1)
    expect(rows.find((r) => r.isBase)!.premium.value).toBeCloseTo(10 / 13 - 1, 8)
  })
  it('without NOI every row is unavailable and nothing breaks', () => {
    expect(sensitivity({ ...base, noi: null }, 10, capRateLadder(0.05)).every((r) => r.navPerShare.value === null)).toBe(true)
  })
  it('measures the effect of 25 bp in dollars per share', () => {
    // 100/0.0525 = 1,904.76 → (1,904.76 - 2,000) / 100 = -0.952
    expect(navPerShareDelta(base, 25).value).toBeCloseTo((100 / 0.0525 - 2000) / 100, 8)
  })
})
