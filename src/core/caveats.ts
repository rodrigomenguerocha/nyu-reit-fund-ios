import { guideFor, LONG_LEASE } from './assumptions.ts'
import { fmtDate } from './format.ts'
import type { ReitSummary } from './types.ts'
import type { Assumptions } from './valuation.ts'

export interface Caveat {
  id: string
  title: string
  text: string
  /** Which way the gap tends to push the calculated NAV */
  effect: 'inflates' | 'understates' | 'unclear'
}

/** Gaps in the calculation in plain language, only those that apply to this REIT and these assumptions. */
export function caveatsFor(r: ReitSummary, a: Assumptions): Caveat[] {
  const out: Caveat[] = []
  const g = guideFor(r.capKey)
  if (r.category === 'mortgage') return [{ id: 'mortgage', title: 'Property NAV does not apply', text: 'The company owns loans, not buildings. Compare the price with book value per share, and remember that book can lag if credit losses have not been recognized.', effect: 'unclear' }]

  out.push({ id: 'cap', title: 'The cap rate is an opinion', text: 'It does not come from the balance sheet. Recent sales of comparable buildings are the best anchor, and a few basis points can change the conclusion.', effect: 'unclear' })
  if (a.basis === 'quarter') out.push({ id: 'season', title: 'One quarter times four ignores seasonality', text: 'Taxes, utilities, repairs and occupancy move through the year. Check the result against trailing twelve-month NOI before trusting it.', effect: 'unclear' })
  if (a.basis === 'ltm') out.push({ id: 'ltm', title: 'Twelve months look backward', text: 'Buildings bought midway count only in part, and buildings already sold still count. If the portfolio changed, this NOI is stale.', effect: 'unclear' })
  if (a.basis === 'custom') out.push({ id: 'custom', title: 'You typed this NOI', text: 'The system does not check it. Write down where it came from.', effect: 'unclear' })
  if (LONG_LEASE.has(r.capKey) && a.basis !== 'custom') out.push({ id: 'gaap', title: 'This NOI is GAAP, not cash', text: 'It spreads rent evenly over each lease, so free rent and future steps are already in it. Brokers quote cap rates on cash NOI. Use a slightly higher cap rate here, or enter cash NOI yourself.', effect: 'inflates' })
  out.push({ id: 'capex', title: 'NOI is before recurring capex', text: 'Renovations, leasing commissions and tenant build-outs are not in NOI. In office they can absorb a large share of it, so a nominal cap rate makes the buildings look worth more than the cash they leave.', effect: 'inflates' })
  out.push({ id: 'debt', title: 'Debt is at book value', text: 'If the company borrowed below today\'s rates, its debt is worth less than book and a mark-to-market NAV would be higher. If it borrowed above today\'s rates, the reverse holds.', effect: 'unclear' })
  if (a.include.development && r.bridge.development.v) out.push({ id: 'dev', title: 'Development and land are at cost', text: 'A project that is going well is worth more than cost, and a stalled one is worth less. The balance sheet does not say which.', effect: 'unclear' })
  if (a.include.development && r.bridge.development.v && r.bridge.development.held) out.push({ id: 'dev-old', title: 'Development and land come from the last annual report', text: `The company publishes this once a year, so the figure is from ${fmtDate(r.bridge.development.held)}. A project finished since then also earns NOI and is counted twice. One started since then is missing.`, effect: 'unclear' })
  if (!a.include.development || !r.bridge.development.v) out.push({ id: 'dev', title: 'Development and land are left out', text: a.include.development ? (r.bridge.development.why?.startsWith('The company stopped') ? `${r.bridge.development.why}. If they are not, NAV is understated.` : 'The structured filing does not break these out. If they exist, NAV is understated.') : 'You switched this item off. Projects under construction earn no NOI yet and are counted at zero.', effect: 'understates' })
  if (r.bridge.jvInvestments.v || r.bridge.jvInterests.v) out.push({ id: 'jv', title: 'Joint ventures need a pro rata adjustment', text: 'The clean approach adds the company\'s share of each venture\'s NOI and debt. Here the stakes enter at book value, which is usually below market.', effect: 'understates' })
  out.push({ id: 'ga', title: 'Corporate overhead is not capitalized', text: 'Head office salaries and public company costs are not in NOI. Some analysts deduct them from value.', effect: 'inflates' })
  if (r.units.note?.includes('not identified')) out.push({ id: 'units', title: 'Operating partnership units may be missing', text: 'The structured filing does not show these units. If they exist, more owners share the same value.', effect: 'inflates' })
  if (r.structureIssue) out.push({ id: 'structure', title: 'Ownership is not clear in the data', text: `${r.structureIssue.replace(/\.$/, '')}. Treat the NAV as rough. This REIT stays out of the rankings.`, effect: 'unclear' })
  if (r.noiConfidence === 'low') out.push({ id: 'noi', title: 'Low-confidence NOI', text: `${r.noiConfidenceWhy ?? 'The calculation relies on a single accounting path'}. Enter the NOI from the company supplement in the "My NOI" field.`, effect: 'unclear' })
  if (g.fitNote) out.push({ id: 'fit', title: 'A cap rate describes only part of this business', text: g.fitNote, effect: 'unclear' })
  return out
}
