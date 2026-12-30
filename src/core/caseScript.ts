import { navPerShareDelta } from './nav.ts'
import type { ReitDetail } from './types.ts'
import type { Valuation } from './valuation.ts'

const usd = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const pct = (v: number, d = 1) => `${(Math.abs(v) * 100).toFixed(d)}%`

/** "3T26" → "third-quarter 2026" */
export const quarterEn = (label: string | null) => {
  const m = label?.match(/^(\d)T(\d\d)$/)
  return m ? `${['first', 'second', 'third', 'fourth'][Number(m[1]) - 1]}-quarter 20${m[2]}` : 'latest-quarter'
}

/**
 * Três frases em inglês por empresa, recalculadas com as premissas da tela:
 * o que a conta diz, por que o mercado pode estar errado, o que derruba a tese.
 */
export function oralPitch(r: ReitDetail, v: Valuation, basis: 'quarter' | 'ltm' | 'custom'): string[] {
  const name = r.curated?.pitch.short ?? r.name
  const { navPerShare: nav, premium, impliedCap } = v
  const price = r.price.close
  if (nav.value === null || premium.value === null || impliedCap.value === null || price === null) return []
  const p = premium.value
  const cap = pct(v.inputs.capRate, 2)
  const noi = basis === 'ltm' ? 'trailing twelve-month NOI' : basis === 'custom' ? 'my adjusted NOI' : `annualized ${quarterEn(r.quarterLabel)} NOI`
  const where = Math.abs(p) < 0.01 ? 'right at NAV' : `${pct(p, 0)} ${p < 0 ? 'below' : 'above'} NAV`
  const d = navPerShareDelta(v.inputs, 25).value
  const bps = Math.round(Math.abs(impliedCap.value - v.inputs.capRate) * 1e4)
  const why = p < 0 ? r.curated?.pitch.cheap : r.curated?.pitch.rich
  return [
    `At a ${cap} cap rate on ${noi}, I get a NAV of ${usd(nav.value)} per share for ${name}, so at ${usd(price)} the stock trades ${where}.`,
    `The market is pricing the real estate at a ${pct(impliedCap.value, 2)} implied cap rate${why ? `, and I think that is ${p < 0 ? 'too high' : 'hard to justify'} because ${why}` : ''}.`,
    `My call depends on the cap rate: ${d !== null ? `every 25 basis points moves NAV by about ${usd(Math.abs(d))} per share, ` : ''}${bps} basis points ${p < 0 ? 'of extra cap rate erases the discount' : 'of cap rate compression erases the premium'}${r.curated ? `, and the main risk is ${r.curated.pitch.risk}` : ''}.`,
  ]
}
