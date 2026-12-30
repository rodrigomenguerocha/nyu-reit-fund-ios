import type { DividendPoint, PricePoint } from '../../src/core/types.ts'
import { yahoo } from './yahoo.ts'
import { stooq } from './stooq.ts'
import { tiingo } from './tiingo.ts'

/**
 * CAMADA DE PREÇOS. Para trocar a fonte:
 *   1. Escreva um arquivo nesta pasta que exporte um PriceProvider.
 *   2. Registre em PROVIDERS.
 *   3. Rode com PRICE_PROVIDER=nome (e a chave em .env, se a fonte exigir).
 * O resto do sistema só conhece esta interface.
 */
export interface PriceSeries {
  /** Fechamentos diários ajustados por desdobramento, em ordem crescente */
  points: PricePoint[]
  dividends: DividendPoint[]
  /** Razão do desdobramento por data: 2 para 1 → 2 */
  splits: { d: string; ratio: number }[]
  sourceUrl: string
  collectedAt: string
}
export interface PriceProvider {
  id: string
  label: string
  /** Variável de ambiente com a chave, se houver */
  keyEnv?: string
  fetch(ticker: string, maxAgeHours: number): Promise<PriceSeries>
}

export const PROVIDERS: Record<string, PriceProvider> = { yahoo, stooq, tiingo }

/** Ordem de tentativa: a escolhida primeiro, depois as gratuitas sem chave. */
export function providerChain(): PriceProvider[] {
  const chosen = process.env.PRICE_PROVIDER
  const ids = [...new Set([...(chosen ? [chosen] : []), 'yahoo', 'stooq'])]
  return ids.map((id) => {
    const p = PROVIDERS[id]
    if (!p) throw new Error(`PRICE_PROVIDER desconhecido: ${id}. Opções: ${Object.keys(PROVIDERS).join(', ')}`)
    return p
  })
}
