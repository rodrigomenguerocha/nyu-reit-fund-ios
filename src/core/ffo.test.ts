import { describe, expect, it } from 'vitest'
import { amountPerShare, computeAffo, computeFfo, dividendYield, growth, payoutRatio, priceMultiple, ratio } from './ffo.ts'

describe('FFO', () => {
  it('adds depreciation and impairment, subtracts gains on sale', () => {
    // 50 + 120 - 30 + 10 + 2 = 152
    expect(computeFfo({ netIncomeCommon: 50, depreciationRE: 120, gainsRE: 30, impairmentRE: 10, opUnitsIncome: 2 }).value).toBe(152)
  })
  it('a loss on sale (negative gain) is added back', () => {
    expect(computeFfo({ netIncomeCommon: 50, depreciationRE: 120, gainsRE: -30 }).value).toBe(200)
  })
  it('an accounting loss can still produce positive FFO', () => {
    expect(computeFfo({ netIncomeCommon: -40, depreciationRE: 120 }).value).toBe(80)
  })
  it('does not estimate without net income or depreciation', () => {
    expect(computeFfo({ netIncomeCommon: null, depreciationRE: 120 }).value).toBeNull()
    expect(computeFfo({ netIncomeCommon: 50, depreciationRE: null }).reason).toMatch(/depreciation/)
  })
})

describe('AFFO', () => {
  it('deducts recurring capex and straight-line rent', () => {
    expect(computeAffo({ ffo: 152, recurringCapex: 40, straightLineRent: 5 }).value).toBe(107)
  })
  it('accepts capex reported as a negative cash outflow', () => {
    expect(computeAffo({ ffo: 152, recurringCapex: -40 }).value).toBe(112)
  })
  it('without recurring capex it is unavailable instead of repeating FFO', () => {
    expect(computeAffo({ ffo: 152, recurringCapex: null }).value).toBeNull()
  })
})

describe('per share and multiples', () => {
  it('divides and guards against zero shares', () => {
    expect(amountPerShare(152, 100).value).toBeCloseTo(1.52, 10)
    expect(amountPerShare(152, 0).reason).toBe('Share count is zero')
    expect(amountPerShare(null, 100, 'FFO').reason).toBe('FFO unavailable')
  })
  it('P/FFO, P/Core FFO and P/AFFO', () => {
    expect(priceMultiple(30, 2, 'FFO').value).toBe(15)
    expect(priceMultiple(30, 1.5, 'AFFO').value).toBe(20)
    expect(priceMultiple(30, -1, 'Core FFO').reason).toBe('Core FFO per share is zero or negative')
    expect(priceMultiple(30, 0).value).toBeNull()
    expect(priceMultiple(null, 2).value).toBeNull()
  })
  it('dividend yield and payout', () => {
    expect(dividendYield(1.2, 30).value).toBeCloseTo(0.04, 10)
    expect(dividendYield(0, 30).value).toBe(0)
    expect(dividendYield(1.2, 0).value).toBeNull()
    expect(payoutRatio(1.2, 2).value).toBeCloseTo(0.6, 10)
    expect(payoutRatio(1.2, -2).value).toBeNull()
  })
  it('growth and ratios reject an invalid base', () => {
    expect(growth(110, 100).value).toBeCloseTo(0.1, 10)
    expect(growth(10, -5).value).toBeNull()
    expect(growth(null, 5).value).toBeNull()
    expect(ratio(600, 100).value).toBe(6)
    expect(ratio(600, 0).value).toBeNull()
    expect(ratio(-600, 100).value).toBe(-6)
  })
})
