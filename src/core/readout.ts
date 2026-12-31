import { fmtPct, fmtPctAbs } from './format.ts'

/** One company in a comparison. stressed is its premium after a cost that reported NOI leaves out, when one is on file. */
export interface Ranked { name: string; premium: number; stressed?: number | null }

export const against = (p: number, d = 0) => (Math.abs(p) < 0.005 ? 'at NAV' : `${fmtPctAbs(p, d)} ${p < 0 ? 'below' : 'above'} NAV`)

/**
 * What a comparison says, for any two to five REITs. It ranks price against NAV and nothing else, so it never
 * says which stock to buy. Gaps under two points count as a tie, because the inputs are not that precise.
 */
export function headline(list: Ranked[]): string {
  const r = [...list].sort((a, b) => a.premium - b.premium)
  const best = r[0], next = r[1]
  if (!best || !next) return ''
  const two = r.length === 2
  if (best.premium > 0.03) return two ? 'Neither one trades below NAV.' : 'None of them trades below NAV.'
  if (next.premium - best.premium < 0.02) return `${best.name} and ${next.name} cost about the same against NAV.`
  if (best.premium >= -0.03) return `${best.name} trades near NAV and ${two ? `${next.name} above it` : 'the others above it'}.`
  const after = best.stressed
  if (after != null && next.premium - after < 0.02) return `${best.name} looks ${two ? 'cheaper' : 'cheapest'}, but one cost erases the lead.`
  return `${best.name} is ${two ? 'cheaper' : 'the cheapest'} against NAV.`
}

/** How far the cap rate can move before the discount or premium is gone. */
export function cushion(implied: number, cap: number): string {
  const bps = Math.round((implied - cap) * 1e4)
  if (bps === 0) return 'Priced exactly at your cap rate.'
  return bps > 0
    ? `Below NAV as long as its buildings deserve a cap rate under ${fmtPct(implied, 2)}. That leaves ${bps} basis points of room.`
    : `Below NAV only if its buildings deserve a cap rate under ${fmtPct(implied, 2)}, which is ${-bps} basis points under your number.`
}
