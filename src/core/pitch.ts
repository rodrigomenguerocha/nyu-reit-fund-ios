import { bullBear } from './narrative.ts'
import { computeNav, navPerShareDelta, premiumToNav } from './nav.ts'
import type { ReitDetail } from './types.ts'
import type { Valuation } from './valuation.ts'

const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const pct = (v: number, d = 1) => `${(Math.abs(v) * 100).toFixed(d)}%`

/** "3Q26" → "third-quarter 2026" */
export const quarterEn = (label: string | null) => {
  const m = label?.match(/^(\d)Q(\d\d)$/)
  return m ? `${['first', 'second', 'third', 'fourth'][Number(m[1]) - 1]}-quarter 20${m[2]}` : 'latest-quarter'
}

/** Premium to NAV after charging the cost that reported NOI leaves out, when there is one on file. */
export function stressedPremium(r: ReitDetail, v: Valuation): number | null {
  const t = r.curated?.stress
  if (!t || v.inputs.noi === null) return null
  return premiumToNav(r.price.close, computeNav({ ...v.inputs, noi: v.inputs.noi + t.noiQuarter * 4 }).navPerShare).value
}

/** Answer to the first objection a careful interviewer would raise. */
export function followUp(r: ReitDetail, v: Valuation): string | null {
  const p = stressedPremium(r, v)
  const t = r.curated?.stress
  if (t && p !== null) return `Is all of that NOI real? No. It comes before $${(Math.abs(t.noiQuarter) / 1e6).toFixed(1)} million a quarter of corporate property management. If I charge that, the stock trades ${pct(p)} ${p < 0 ? 'below' : 'above'} NAV.`
  return r.curated?.pitch.followUp ?? null
}

/** "It holds more cash" → "it holds more cash", but "FFO per share" stays as it is. */
const lead = (t: string) => (/^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1))

/**
 * Three sentences for any REIT, rebuilt from the assumptions on screen:
 * what the math says, why the market may be wrong, what breaks the view.
 * Notes read by hand (data/curated) supply the reasons when they exist. Otherwise the reasons come from the
 * strongest figures on file, on each side.
 */
export function oralPitch(r: ReitDetail, v: Valuation, basis: 'quarter' | 'ltm' | 'custom'): string[] {
  const note = r.curated?.pitch
  const name = note?.short ?? r.name
  const { navPerShare: nav, premium, impliedCap } = v
  const price = r.price.close
  if (nav.value === null || premium.value === null || impliedCap.value === null || price === null) return []
  const p = premium.value
  const cap = pct(v.inputs.capRate, 2)
  const noi = basis === 'ltm' ? 'trailing twelve-month NOI' : basis === 'custom' ? 'my adjusted NOI' : `annualized ${quarterEn(r.quarterLabel)} NOI`
  const where = Math.abs(p) < 0.01 ? 'right at NAV' : `${pct(p, 0)} ${p < 0 ? 'below' : 'above'} NAV`
  const d = navPerShareDelta(v.inputs, 25).value
  const bps = Math.round(Math.abs(impliedCap.value - v.inputs.capRate) * 1e4)
  const why = p < 0 ? note?.cheap : note?.rich
  const { bull, bear } = bullBear(r, v)
  const forIt = bull.find((x) => !x.price)?.text, against = bear.find((x) => !x.price)?.text
  const reason = why ? `, and I think that is ${p < 0 ? 'too high' : 'hard to justify'} because ${why}.` : forIt ? `. In its favor, ${lead(forIt)}` : '.'
  const move = d !== null ? `every 25 basis points moves NAV by about ${usd(Math.abs(d))} per share` : ''
  const erase = `${bps} basis points ${p < 0 ? 'of extra cap rate erases the discount' : 'of cap rate compression erases the premium'}`
  const parts = [move, erase, note ? `the main risk is ${note.risk}` : ''].filter(Boolean)
  const list = parts.length > 2 ? `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}` : parts.join(' and ')
  return [
    `At a ${cap} cap rate on ${noi}, I get a NAV of ${usd(nav.value)} per share for ${name}, so at ${usd(price)} the stock trades ${where}.`,
    `The market is pricing the real estate at a ${pct(impliedCap.value, 2)} implied cap rate${reason}`,
    `My call depends on the cap rate: ${list}.${!note && against ? ` Against it, ${lead(against)}` : ''}`,
  ]
}
