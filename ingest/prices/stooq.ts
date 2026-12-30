import { get } from '../http.ts'
import type { PriceProvider } from './index.ts'

/** CSV diário gratuito. Não traz dividendos nem desdobramentos: os dividendos vêm do XBRL. */
export const stooq: PriceProvider = {
  id: 'stooq',
  label: 'Stooq',
  async fetch(ticker, maxAge) {
    const symbol = `${ticker.toLowerCase().replace('.', '-')}.us`
    const { text, collectedAt } = await get(`https://stooq.com/q/d/l/?s=${symbol}&i=d`, maxAge)
    const [head, ...lines] = text.trim().split(/\r?\n/)
    if (!head?.startsWith('Date,')) throw new Error(`Stooq sem série para ${ticker}`)
    const from = new Date(Date.now() - 5.05 * 365 * 864e5).toISOString().slice(0, 10)
    const points = lines.map((l) => l.split(',')).filter((c) => c[0]! >= from && Number(c[4]) > 0).map((c) => ({ d: c[0]!, c: Number(c[4]) }))
    if (!points.length) throw new Error(`Stooq sem série recente para ${ticker}`)
    return { points, dividends: [], splits: [], sourceUrl: `https://stooq.com/q/?s=${symbol}`, collectedAt }
  },
}
