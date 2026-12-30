import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { DataIndex } from '../src/core/types.ts'
import { fetchDividends, readDividends, writeDividends } from './prices/massive.ts'

/**
 * npm run data:dividends
 * Some REITs do not tag the declared dividend in their filings. This asks Massive for those only,
 * one call per company, and keeps the answer in data/prices/dividends.json for 30 days.
 * Run it after "npm run data", then run "npm run data" again.
 */
try { process.loadEnvFile() } catch { /* .env is optional */ }
const file = join(import.meta.dirname, '..', 'public', 'data', 'index.json')
if (!existsSync(file)) throw new Error('Run "npm run data" first')
const idx = JSON.parse(await readFile(file, 'utf8')) as DataIndex
const store = await readDividends()
const fresh = (t: string) => !!store[t] && Date.now() - Date.parse(store[t].collectedAt) < 30 * 864e5
const todo = idx.reits.filter((r) => (r.dividendAnnual.v == null || r.dividendAnnual.m === 'market') && !fresh(r.ticker)).map((r) => r.ticker)
console.log(`${todo.length} companies without a tagged dividend`)
for (const t of todo) {
  const got = await fetchDividends(t)
  store[t] = got
  await writeDividends(store)
  const last = got.list.at(-1)
  console.log(`  ${t.padEnd(6)} ${last ? `${last.d} ${last.v}` : 'none paid in two years'}`)
}
