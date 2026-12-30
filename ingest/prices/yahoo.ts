import { getJson } from '../http.ts'
import type { PriceProvider } from './index.ts'

interface Chart {
  chart: { result: [{
    timestamp?: number[]
    meta: { exchangeTimezoneName: string }
    events?: { dividends?: Record<string, { amount: number; date: number }>; splits?: Record<string, { date: number; numerator: number; denominator: number }> }
    indicators: { quote: [{ close?: (number | null)[] }] }
  }] | null }
}
const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10)

/** Public but unofficial endpoint: no key, and it can stop working at any time. */
export const yahoo: PriceProvider = {
  id: 'yahoo',
  label: 'Yahoo Finance (unofficial)',
  async fetch(ticker, maxAge) {
    const symbol = ticker.replace('.', '-')
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1d&events=div%2Csplits`
    const { data, collectedAt } = await getJson<Chart>(url, maxAge)
    const r = data.chart.result?.[0]
    if (!r?.timestamp) throw new Error(`Yahoo has no series for ${ticker}`)
    const close = r.indicators.quote[0].close ?? []
    return {
      points: r.timestamp.flatMap((t, i) => (close[i] == null ? [] : [{ d: day(t), c: close[i]! }])),
      dividends: Object.values(r.events?.dividends ?? {}).map((x) => ({ d: day(x.date), v: x.amount })).sort((a, b) => a.d.localeCompare(b.d)),
      splits: Object.values(r.events?.splits ?? {}).map((x) => ({ d: day(x.date), ratio: x.numerator / x.denominator })),
      sourceUrl: `https://finance.yahoo.com/quote/${symbol}/history`,
      collectedAt,
    }
  },
}
