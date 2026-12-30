import { na, ok, type Calc } from './types.ts'

/**
 * NAV inputs in dollars (not thousands) and cap rate as a fraction (0.065 = 6.5%).
 * null means "not available", which is different from zero.
 */
export interface NavInputs {
  noi: number | null
  capRate: number
  netDebt: number | null
  otherAssets: number
  otherLiabilities: number
  /** Diluted shares plus operating partnership units */
  units: number | null
}

export interface NavResult {
  propertyValue: Calc
  nav: Calc
  navPerShare: Calc
}

const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n)

/** Property value = annual NOI / cap rate */
export function propertyValue(noi: number | null, capRate: number): Calc {
  if (!finite(noi)) return na('NOI unavailable')
  if (!finite(capRate) || capRate <= 0) return na('Cap rate must be above zero')
  if (noi <= 0) return na('NOI is zero or negative, so capitalizing it is meaningless')
  return ok(noi / capRate)
}

/** NAV = property value - net debt + other assets - other liabilities; per share, divided by shares and units. */
export function computeNav(i: NavInputs): NavResult {
  const pv = propertyValue(i.noi, i.capRate)
  if (pv.value === null) return { propertyValue: pv, nav: pv, navPerShare: pv }
  if (!finite(i.netDebt)) {
    const r = na('Net debt unavailable')
    return { propertyValue: pv, nav: r, navPerShare: r }
  }
  const nav = ok(pv.value - i.netDebt + i.otherAssets - i.otherLiabilities)
  return { propertyValue: pv, nav, navPerShare: perShare(nav, i.units) }
}

export function perShare(total: Calc, units: number | null): Calc {
  if (total.value === null) return total
  if (!finite(units)) return na('Share count unavailable')
  if (units <= 0) return na('Share count is zero')
  return ok(total.value / units)
}

/**
 * Premium (positive) or discount (negative) of price to NAV: price / NAV - 1.
 * With zero or negative NAV the ratio is meaningless and comes back unavailable.
 */
export function premiumToNav(price: number | null, navPerShare: Calc): Calc {
  if (!finite(price)) return na('Price unavailable')
  if (navPerShare.value === null) return navPerShare
  if (navPerShare.value <= 0) return na('NAV is zero or negative under this assumption')
  return ok(price / navPerShare.value - 1)
}

export interface ImpliedCapInputs {
  noi: number | null
  price: number | null
  units: number | null
  netDebt: number | null
  otherAssets: number
  otherLiabilities: number
}

/** What the market pays for the real estate = equity + net debt + other liabilities - other assets */
export function impliedPropertyValue(i: Omit<ImpliedCapInputs, 'noi'>): Calc {
  if (!finite(i.price)) return na('Price unavailable')
  if (!finite(i.units)) return na('Share count unavailable')
  if (i.units <= 0) return na('Share count is zero')
  if (!finite(i.netDebt)) return na('Net debt unavailable')
  const v = i.price * i.units + i.netDebt + i.otherLiabilities - i.otherAssets
  return v > 0 ? ok(v) : na('Implied property value is zero or negative')
}

/** Reverse calculation: the cap rate at which NAV per share equals the price. */
export function impliedCapRate(i: ImpliedCapInputs): Calc {
  if (!finite(i.noi)) return na('NOI unavailable')
  if (i.noi <= 0) return na('NOI is zero or negative')
  const v = impliedPropertyValue(i)
  return v.value === null ? v : ok(i.noi / v.value)
}

export interface SensitivityRow {
  capRate: number
  navPerShare: Calc
  premium: Calc
  isBase: boolean
}

/** Cap rates around the assumption. step and capRate as fractions. */
export function capRateLadder(center: number, step = 0.0025, each = 4): number[] {
  const out: number[] = []
  for (let k = -each; k <= each; k++) {
    const c = Math.round((center + k * step) * 1e6) / 1e6
    if (c > 0) out.push(c)
  }
  return out
}

export function sensitivity(i: NavInputs, price: number | null, caps: number[]): SensitivityRow[] {
  return caps.map((capRate) => {
    const { navPerShare } = computeNav({ ...i, capRate })
    return {
      capRate,
      navPerShare,
      premium: premiumToNav(price, navPerShare),
      isBase: Math.abs(capRate - i.capRate) < 1e-9,
    }
  })
}

/** Dollar change in NAV per share if the cap rate rises by `bps`. */
export function navPerShareDelta(i: NavInputs, bps: number): Calc {
  const a = computeNav(i).navPerShare
  const b = computeNav({ ...i, capRate: i.capRate + bps / 1e4 }).navPerShare
  if (a.value === null) return a
  if (b.value === null) return b
  return ok(b.value - a.value)
}
