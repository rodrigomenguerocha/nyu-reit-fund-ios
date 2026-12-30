import { na, ok, type Calc } from './types.ts'

/**
 * FFO under the Nareit definition, using what the financial statements provide:
 * net income to common + real estate depreciation + real estate impairment
 * - gains on property sales + OP unit share (when the denominator includes units).
 */
export interface FfoInputs {
  netIncomeCommon: number | null
  depreciationRE: number | null
  /** Gain positive, loss negative */
  gainsRE?: number | null
  impairmentRE?: number | null
  /** Net income attributable to OP units */
  opUnitsIncome?: number | null
  /** Pro rata joint venture adjustment, when known */
  jvAdjustment?: number | null
}

export function computeFfo(i: FfoInputs): Calc {
  if (i.netIncomeCommon == null) return na('Net income to common unavailable')
  if (i.depreciationRE == null) return na('Real estate depreciation unavailable')
  return ok(
    i.netIncomeCommon + i.depreciationRE - (i.gainsRE ?? 0) + (i.impairmentRE ?? 0) + (i.opUnitsIncome ?? 0) + (i.jvAdjustment ?? 0),
  )
}

/** Estimated AFFO = FFO - recurring capex, tenant improvements and leasing commissions - non-cash straight-line rent. */
export interface AffoInputs {
  ffo: number | null
  recurringCapex: number | null
  straightLineRent?: number | null
}

export function computeAffo(i: AffoInputs): Calc {
  if (i.ffo == null) return na('FFO unavailable')
  if (i.recurringCapex == null) return na('The company does not break out recurring capex in its structured filings')
  return ok(i.ffo - Math.abs(i.recurringCapex) - (i.straightLineRent ?? 0))
}

export function amountPerShare(total: number | null, shares: number | null, what = 'Value'): Calc {
  if (total == null) return na(`${what} unavailable`)
  if (shares == null) return na('Share count unavailable')
  if (shares <= 0) return na('Share count is zero')
  return ok(total / shares)
}

/** Price multiple on an annual per-share metric. A negative metric has no multiple. */
export function priceMultiple(price: number | null, annualPerShare: number | null, metric = 'FFO'): Calc {
  if (price == null) return na('Price unavailable')
  if (annualPerShare == null) return na(`${metric} per share unavailable`)
  if (annualPerShare <= 0) return na(`${metric} per share is zero or negative`)
  return ok(price / annualPerShare)
}

export function payoutRatio(dividendAnnual: number | null, annualPerShare: number | null, metric = 'FFO'): Calc {
  if (dividendAnnual == null) return na('Dividend unavailable')
  if (annualPerShare == null) return na(`${metric} per share unavailable`)
  if (annualPerShare <= 0) return na(`${metric} per share is zero or negative`)
  return ok(dividendAnnual / annualPerShare)
}

export function dividendYield(dividendAnnual: number | null, price: number | null): Calc {
  if (dividendAnnual == null) return na('Dividend unavailable')
  if (price == null || price <= 0) return na('Price unavailable')
  return ok(dividendAnnual / price)
}

/** Percentage growth. A zero or negative base has no meaningful percentage. */
export function growth(now: number | null, before: number | null): Calc {
  if (now == null || before == null) return na('One of the two periods is missing')
  if (before <= 0) return na('The base period is zero or negative')
  return ok(now / before - 1)
}

export function ratio(num: number | null, den: number | null, whyDen = 'Denominator unavailable'): Calc {
  if (num == null) return na('Numerator unavailable')
  if (den == null) return na(whyDen)
  if (den <= 0) return na('Denominator is zero or negative')
  return ok(num / den)
}
