import type { DividendPoint, PricePoint } from '../../src/core/types.ts'
import { massive } from './massive.ts'
import { stooq } from './stooq.ts'
import { tiingo } from './tiingo.ts'
import { yahoo } from './yahoo.ts'

/**
 * PRICE LAYER. To switch the source:
 *   1. Write a file in this folder that exports a PriceProvider.
 *   2. Register it in PROVIDERS.
 *   3. Run with PRICE_PROVIDER=name (and the key in .env, if the source needs one).
 * The rest of the system only knows this interface.
 */
export interface PriceSeries {
  /** Closing prices adjusted for splits, oldest first */
  points: PricePoint[]
  dividends: DividendPoint[]
  /** Split ratio by date: 2 for a 2-for-1 */
  splits: { d: string; ratio: number }[]
  /** Last trading day, when the source gives more than the close */
  day?: { open: number; high: number; low: number; volume: number }
  sourceUrl: string
  collectedAt: string
}
export interface PriceProvider {
  id: string
  label: string
  /** Environment variable that holds the key, if any */
  keyEnv?: string
  fetch(ticker: string, maxAgeHours: number): Promise<PriceSeries>
}

export const PROVIDERS: Record<string, PriceProvider> = { massive, tiingo, yahoo, stooq }

/** Order of attempts: the chosen source, or every keyed source with a key, then the free ones without a key. */
export function providerChain(): PriceProvider[] {
  const chosen = process.env.PRICE_PROVIDER
  if (chosen) {
    const p = PROVIDERS[chosen]
    if (!p) throw new Error(`Unknown PRICE_PROVIDER: ${chosen}. Options: ${Object.keys(PROVIDERS).join(', ')}`)
    return [p]
  }
  const keyed = Object.values(PROVIDERS).filter((p) => p.keyEnv && process.env[p.keyEnv])
  return keyed.length ? keyed : [yahoo, stooq]
}
