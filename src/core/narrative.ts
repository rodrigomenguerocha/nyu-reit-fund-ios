import { fmtMult, fmtPct, fmtPctAbs } from './format.ts'
import type { ReitSummary } from './types.ts'
import type { Valuation } from './valuation.ts'

/** price marks the sentence about price against NAV */
export interface Point { text: string; weight: number; price?: boolean }

/**
 * Short read of both sides, built only from numbers that exist for the REIT.
 * Explicit rules: no sentence appears without the figure behind it.
 */
export function bullBear(r: ReitSummary, v: Valuation): { bull: Point[]; bear: Point[] } {
  const bull: Point[] = []
  const bear: Point[] = []
  const cap = fmtPct(v.inputs.capRate, 2)
  const p = v.premium.value
  if (p !== null) {
    if (p <= -0.05) bull.push({ text: `The stock costs ${fmtPctAbs(p)} less than NAV at a ${cap} cap rate.`, weight: 3 + Math.abs(p) * 5, price: true })
    if (p >= 0.05) bear.push({ text: `The stock costs ${fmtPctAbs(p)} more than NAV at a ${cap} cap rate. The price already assumes growth or a lower cap rate.`, weight: 3 + p * 5, price: true })
  }
  if (v.priceToBook.value !== null && r.category === 'mortgage') {
    const b = v.priceToBook.value
    if (b < 0.95) bull.push({ text: `Trades at ${fmtMult(b, 2)} book value.`, weight: 4 })
    if (b < 0.8) bear.push({ text: 'A discount this wide usually means the market expects credit losses.', weight: 3 })
    if (b > 1.05) bear.push({ text: `Trades at ${fmtMult(b, 2)} book value, a premium to the portfolio.`, weight: 3 })
  }
  const ss = r.sameStoreNoiGrowth.v
  const g = ss ?? r.noiGrowthYoY.v
  if (g !== null) {
    const what = ss !== null ? 'Same-property NOI' : 'Total NOI'
    const tail = ss === null ? ', including acquisitions and sales' : ''
    if (g >= 0.03) bull.push({ text: `${what} grew ${fmtPct(g)} year over year${tail}.`, weight: 2.5 })
    if (g < 0) bear.push({ text: `${what} fell ${fmtPctAbs(g)} year over year${tail}.`, weight: 2.8 })
    else if (g < 0.015) bear.push({ text: `${what} grew only ${fmtPct(g)} year over year${tail}.`, weight: 1.6 })
  }
  const lev = r.netDebtToEbitdare.v
  if (lev !== null && r.category === 'equity') {
    if (lev > 0 && lev <= 5.5) bull.push({ text: `Net debt is ${fmtMult(lev)} EBITDAre, which leaves room to borrow.`, weight: 2.2 })
    if (lev <= 0) bull.push({ text: 'It holds more cash than debt.', weight: 2.6 })
    if (lev >= 7.5) bear.push({ text: `Net debt is ${fmtMult(lev)} EBITDAre, so NAV per share reacts more to every cap rate move.`, weight: 2.6 })
  }
  const cov = r.interestCoverage.v
  if (cov !== null && r.category === 'equity') {
    if (cov >= 4.5) bull.push({ text: `EBITDAre covers interest ${fmtMult(cov)}.`, weight: 1.6 })
    if (cov < 2.5 && cov > 0) bear.push({ text: `EBITDAre covers interest only ${fmtMult(cov)}, so refinancing at current rates hurts.`, weight: 2.4 })
  }
  const pay = r.dividendAnnual.v !== null && r.ffoPerShareLtm.v ? r.dividendAnnual.v / r.ffoPerShareLtm.v : null
  if (pay !== null && r.ffoPerShareLtm.v! > 0) {
    if (pay > 0 && pay <= 0.7) bull.push({ text: `It pays out ${fmtPct(pay, 0)} of FFO and keeps the rest for projects and debt.`, weight: 1.5 })
    if (pay > 0.95) bear.push({ text: `The dividend takes ${fmtPct(pay, 0)} of FFO, before recurring capex.`, weight: 2.5 })
  }
  const fg = r.ffoGrowthYoY.v
  if (fg !== null) {
    if (fg >= 0.04) bull.push({ text: `FFO per share rose ${fmtPct(fg)} from the same quarter last year.`, weight: 2 })
    if (fg <= -0.03) bear.push({ text: `FFO per share fell ${fmtPctAbs(fg)} from the same quarter last year.`, weight: 2.3 })
  }
  const occ = r.occupancy.v
  if (occ !== null) {
    if (occ >= 0.95) bull.push({ text: `Occupancy is ${fmtPct(occ)}.`, weight: 1.3 })
    if (occ < 0.88) bear.push({ text: `Occupancy is ${fmtPct(occ)}, with vacant space to fill.`, weight: 1.8 })
  }
  const top = (x: Point[]) => x.sort((a, b) => b.weight - a.weight).slice(0, 3)
  return { bull: top(bull), bear: top(bear) }
}

/** One-sentence verdict that always carries the cap rate assumption. */
export function verdict(v: Valuation): string {
  if (!v.applicable) return 'Property NAV does not apply. Use book value per share.'
  if (v.premium.value === null) return `Price and NAV cannot be compared. ${v.premium.reason ?? 'Data is missing'}.`
  const cap = fmtPct(v.inputs.capRate, 2)
  const imp = v.impliedCap.value !== null ? fmtPct(v.impliedCap.value, 2) : null
  const p = v.premium.value
  if (Math.abs(p) < 0.03) return `At ${cap}, price and NAV are nearly the same.`
  return p < 0
    ? `The market prices the real estate at ${imp}. If ${cap} is right, the stock trades ${fmtPctAbs(p)} below NAV.`
    : `The market prices the real estate at ${imp}. If ${cap} is right, the stock trades ${fmtPctAbs(p)} above NAV.`
}
