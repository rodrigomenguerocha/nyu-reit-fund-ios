import { getJson } from '../http.ts'
import type { PriceProvider } from './index.ts'

/** Exemplo de fonte com chave: crie a conta, ponha TIINGO_API_KEY no .env e rode com PRICE_PROVIDER=tiingo. */
export const tiingo: PriceProvider = {
  id: 'tiingo',
  label: 'Tiingo',
  keyEnv: 'TIINGO_API_KEY',
  async fetch(ticker, maxAge) {
    const key = process.env.TIINGO_API_KEY
    if (!key) throw new Error('Defina TIINGO_API_KEY para usar a Tiingo')
    const from = new Date(Date.now() - 5 * 365 * 864e5).toISOString().slice(0, 10)
    const url = `https://api.tiingo.com/tiingo/daily/${ticker}/prices?startDate=${from}`
    const { data, collectedAt } = await getJson<{ date: string; close: number; divCash: number; splitFactor: number }[]>(url, maxAge, { Authorization: `Token ${key}` })
    // A Tiingo devolve close sem ajuste: divide pelos desdobramentos posteriores
    let factor = 1
    const points = [...data].reverse().map((x) => {
      const p = { d: x.date.slice(0, 10), c: x.close / factor }
      factor *= x.splitFactor || 1
      return p
    }).reverse()
    return {
      points,
      dividends: data.filter((x) => x.divCash > 0).map((x) => ({ d: x.date.slice(0, 10), v: x.divCash })),
      splits: data.filter((x) => x.splitFactor && x.splitFactor !== 1).map((x) => ({ d: x.date.slice(0, 10), ratio: x.splitFactor })),
      sourceUrl: `https://www.tiingo.com/${ticker.toLowerCase()}/overview`,
      collectedAt,
    }
  },
}
