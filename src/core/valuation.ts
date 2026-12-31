import { fmtDate } from './format.ts'
import { guideFor } from './assumptions.ts'
import { computeNav, impliedCapRate, premiumToNav, type NavInputs } from './nav.ts'
import { dividendYield, priceMultiple } from './ffo.ts'
import { na, type BridgeItems, type Calc, type Datum, type ReitSummary } from './types.ts'

export type NoiBasis = 'quarter' | 'ltm' | 'custom'

export const BRIDGE_KEYS = ['jvInvestments', 'development', 'otherAssets', 'preferred', 'jvInterests', 'otherLiabilities'] as const
export type BridgeKey = (typeof BRIDGE_KEYS)[number]

export const BRIDGE_META: Record<BridgeKey, { label: string; sign: 1 | -1; help: string }> = {
  jvInvestments: { label: 'Joint venture stakes', sign: 1, help: 'At book value, because their NOI is not in consolidated NOI.' },
  development: { label: 'Development and land', sign: 1, help: 'At cost. They earn no NOI yet, so capitalizing NOI would miss them.' },
  otherAssets: { label: 'Other tangible assets', sign: 1, help: 'Notes, receivables and similar items on the balance sheet. Lease intangibles are excluded.' },
  preferred: { label: 'Preferred stock', sign: -1, help: 'Ranks ahead of common shareholders.' },
  jvInterests: { label: 'Partners in consolidated ventures', sign: -1, help: 'The share of consolidated NOI that belongs to partners, at book value.' },
  otherLiabilities: { label: 'Other liabilities', sign: -1, help: 'Payables and accrued items. Lease intangibles are excluded.' },
}

export interface Assumptions {
  capRate: number
  basis: NoiBasis
  customNoi: number | null
  include: Record<BridgeKey, boolean>
}

export const DEFAULT_INCLUDE: Record<BridgeKey, boolean> = {
  jvInvestments: true, development: true, otherAssets: true, preferred: true, jvInterests: true, otherLiabilities: true,
}

export function selectNoi(r: Pick<ReitSummary, 'noi'>, a: Pick<Assumptions, 'basis' | 'customNoi'>): Datum {
  if (a.basis === 'custom') {
    return a.customNoi != null ? { v: a.customNoi, note: 'Annual NOI entered by you' } : { v: null, why: 'Enter an annual NOI' }
  }
  return a.basis === 'quarter' ? r.noi.quarterAnnualized : r.noi.ltm
}

export function bridgeTotals(b: BridgeItems, include: Record<BridgeKey, boolean>) {
  let assets = 0
  let liabilities = 0
  for (const k of BRIDGE_KEYS) {
    if (!include[k]) continue
    const v = b[k].v ?? 0
    if (BRIDGE_META[k].sign === 1) assets += v
    else liabilities += v
  }
  return { assets, liabilities }
}

export interface Valuation {
  applicable: boolean
  noi: Datum
  inputs: NavInputs
  propertyValue: Calc
  nav: Calc
  navPerShare: Calc
  premium: Calc
  impliedCap: Calc
  marketCap: Calc
  enterpriseValue: Calc
  pFfo: Calc
  pCoreFfo: Calc
  pAffo: Calc
  dividendYield: Calc
  /** Price to book, the yardstick for mortgage REITs */
  priceToBook: Calc
}

/** Why a REIT should stay out of the rankings, or null if its discount can be compared with the others. */
export function rankIssue(r: ReitSummary): string | null {
  if (r.category !== 'equity') return 'Mortgage REIT'
  if (r.price.stopped) return `No closing price after ${fmtDate(r.price.date)}`
  if (guideFor(r.capKey).fit !== 'good') return 'A cap rate describes this business badly'
  if (r.noiConfidence === null || r.noiConfidence === 'low') return 'Low-confidence NOI'
  return r.structureIssue
}

/** Takes a REIT and the user's assumptions, returns the full valuation. */
export function valueReit(r: ReitSummary, a: Assumptions): Valuation {
  const price = r.price.close
  const applicable = r.category === 'equity' && guideFor(r.capKey).fit !== 'none'
  const noi = applicable ? selectNoi(r, a) : { v: null, why: 'Mortgage REIT: the portfolio is credit, not property' }
  const { assets, liabilities } = bridgeTotals(r.bridge, a.include)
  const inputs: NavInputs = {
    noi: noi.v, capRate: a.capRate, netDebt: r.netDebt.v, otherAssets: assets, otherLiabilities: liabilities, units: r.units.v,
  }
  const skip = na('Mortgage REIT: the portfolio is credit, not property')
  const n = applicable ? computeNav(inputs) : { propertyValue: skip, nav: skip, navPerShare: skip }
  // Pass on the reason from the data instead of a generic one
  const cause: Record<string, string | undefined> = { 'NOI unavailable': noi.why, 'Net debt unavailable': r.netDebt.why, 'Share count unavailable': r.units.why }
  const withWhy = (c: Calc): Calc => (c.value === null && c.reason && cause[c.reason] ? na(cause[c.reason]!) : c)

  const marketCap: Calc = price == null ? na(r.price.why ?? 'Price unavailable') : r.units.v == null ? na(r.units.why ?? 'Share count unavailable') : { value: price * r.units.v }
  const senior = (r.bridge.preferred.v ?? 0) + (r.bridge.jvInterests.v ?? 0)
  const enterpriseValue: Calc = marketCap.value === null ? marketCap : r.netDebt.v == null ? na(r.netDebt.why ?? 'Net debt unavailable') : { value: marketCap.value + r.netDebt.v + senior }

  return {
    applicable,
    noi,
    inputs,
    propertyValue: withWhy(n.propertyValue),
    nav: withWhy(n.nav),
    navPerShare: withWhy(n.navPerShare),
    premium: withWhy(premiumToNav(price, n.navPerShare)),
    impliedCap: applicable ? withWhy(impliedCapRate({ noi: noi.v, price, units: r.units.v, netDebt: r.netDebt.v, otherAssets: assets, otherLiabilities: liabilities })) : skip,
    marketCap,
    enterpriseValue,
    pFfo: priceMultiple(price, r.ffoPerShareLtm.v, 'FFO'),
    pCoreFfo: priceMultiple(price, r.coreFfoPerShareLtm.v, 'Core FFO'),
    pAffo: priceMultiple(price, r.affoPerShareLtm.v, 'AFFO'),
    dividendYield: dividendYield(r.dividendAnnual.v, price),
    priceToBook: priceMultiple(price, r.bookPerShare.v, 'Book value'),
  }
}
