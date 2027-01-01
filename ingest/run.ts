import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AssetList, DataIndex, ReitDetail } from '../src/core/types.ts'
import { buildReit, markStopped, summarize, type CuratedFile, type ReleaseInput } from './build.ts'
import { canReadDocuments, companyFacts, propertyOwners, releaseExhibits, submissions, type Filing } from './edgar.ts'
import { get } from './http.ts'
import { displayName } from './names.ts'
import { providerChain, type PriceSeries } from './prices/index.ts'
import { setTickers } from './prices/massive.ts'
import { releaseMetrics } from './release.ts'
import { UNIVERSE } from './universe.ts'
import { FactStore, days } from './xbrl.ts'

/**
 * npm run data                       everything, with a 20-hour cache
 * npm run data -- --tickers=PLD,O  only some companies
 * npm run data -- --refresh          ignore the cache
 * npm run data:prices                new prices, filings from cache
 * npm run data -- --offline          rebuild from the cache, with nothing downloaded
 */
try { process.loadEnvFile() } catch { /* .env is optional */ }
const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}`))
const only = arg('tickers')?.split('=')[1]?.toUpperCase().split(',')
const refresh = !!arg('refresh')
const pricesOnly = !!arg('prices-only')
const offline = !!arg('offline')
const factsAge = refresh ? 0 : pricesOnly || offline ? Infinity : 20
const priceAge = offline ? Infinity : refresh || pricesOnly ? 0 : 6
const RELEASE_QUARTERS = 5

const ROOT = join(import.meta.dirname, '..')
const OUT = join(ROOT, 'public', 'data')
const now = new Date().toISOString()
setTickers(UNIVERSE.map((u) => u.ticker))

const warned = new Set<string>()
async function price(ticker: string): Promise<{ provider: string; label: string; series: PriceSeries } | { why: string }> {
  for (const p of providerChain()) {
    try { return { provider: p.id, label: p.label, series: await p.fetch(ticker, priceAge) } }
    catch (e) {
      const m = `${p.label}: ${(e as Error).message}`
      if (!warned.has(m)) { warned.add(m); console.warn(`  price of ${ticker}. ${m}`) }
    }
  }
  return { why: 'No price source answered for this ticker' }
}

async function releases(cik: number, filings: Filing[]): Promise<ReleaseInput[]> {
  if (!canReadDocuments()) return []
  const ends = [...new Set(filings.filter((f) => /^10-[QK]$/.test(f.form) && f.period).map((f) => f.period!))].sort().reverse().slice(0, RELEASE_QUARTERS)
  const out: ReleaseInput[] = []
  for (const end of ends) {
    // The release comes out 10 to 75 days after the quarter ends
    const k = filings.find((f) => f.form === '8-K' && f.items.includes('2.02') && days(end, f.filed) >= 10 && days(end, f.filed) <= 75)
    if (!k) continue
    try {
      for (const ex of await releaseExhibits(cik, k.accn)) {
        const doc = await get(ex.url, Infinity)
        const metrics = releaseMetrics(doc.text)
        if (metrics.ffoPerShare?.length || metrics.coreFfoPerShare?.length || metrics.affoPerShare?.length) {
          out.push({ end, url: ex.url, filed: k.filed, accn: k.accn, collectedAt: doc.collectedAt, metrics })
          break
        }
      }
    } catch (e) { console.warn(`  release ${end}: ${(e as Error).message}`) }
  }
  return out
}

const pool = async <T,>(items: T[], n: number, fn: (t: T, i: number) => Promise<void>) => {
  let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k]!, k) } }))
}

const targets = UNIVERSE.filter((u) => !only || only.includes(u.ticker))
const details: ReitDetail[] = []
const excluded: DataIndex['excluded'] = []
await mkdir(join(OUT, 'reits'), { recursive: true })
if (!canReadDocuments()) console.log('SEC_USER_AGENT has no contact, so earnings releases are skipped. FFO is calculated from the statements.\n')

await pool(targets, 6, async (entry, i) => {
  try {
    const sub = await submissions(entry.cik, factsAge)
    const at = sub.info.tickers.indexOf(entry.ticker)
    if (at < 0) { excluded.push({ ticker: entry.ticker, name: displayName(sub.info.name), why: `The SEC no longer lists this ticker (now ${sub.info.tickers.join(', ') || 'not traded'})` }); return }
    const [facts, co, px] = await Promise.all([companyFacts(entry.cik, factsAge), entry.coCik ? companyFacts(entry.coCik, factsAge) : null, price(entry.ticker)])
    const rel = entry.category === 'equity' ? await releases(entry.cik, sub.filings) : []
    const cf = join(ROOT, 'data', 'curated', `${entry.ticker}.json`)
    const curated = existsSync(cf) ? (JSON.parse(await readFile(cf, 'utf8')) as CuratedFile) : undefined
    const store = new FactStore(facts.data, co?.data, new Set(sub.filings.map((f) => f.accn)))
    const d = buildReit({ entry, name: displayName(sub.info.name), cik: entry.cik, exchange: sub.info.exchanges[at] ?? '', filings: sub.filings, store, factsCollectedAt: facts.collectedAt, price: px, releases: rel, now, ...(curated ? { curated } : {}) })
    if (!d.quarterEnd) { excluded.push({ ticker: entry.ticker, name: d.name, why: 'No 10-Q or 10-K with structured data' }); return }
    if (days(d.quarterEnd, now) > 300) { excluded.push({ ticker: entry.ticker, name: d.name, why: `The last quarter with data is ${d.quarterLabel}, too old to compare with today's price` }); return }
    const af = join(ROOT, 'data', 'assets', `${entry.ticker}.json`)
    if (existsSync(af)) d.assets = JSON.parse(await readFile(af, 'utf8')) as AssetList
    details.push(d)
    await writeFile(join(OUT, 'reits', `${entry.ticker}.json`), JSON.stringify(d))
    if (only) console.log(`[${i + 1}/${targets.length}] ${entry.ticker} ${d.quarterLabel} NOI ${d.noi.quarterAnnualized.v ? `${(d.noi.quarterAnnualized.v / 1e6).toFixed(0)}M ${d.noiConfidence}` : 'unavailable'}`)
  } catch (e) {
    excluded.push({ ticker: entry.ticker, name: entry.ticker, why: 'Collection from the SEC failed' })
    console.error(`[${i + 1}/${targets.length}] ${entry.ticker} failed: ${(e as Error).message}`)
  }
})

if (!only) {
  try {
    const known = new Set(UNIVERSE.map((u) => u.cik))
    // Most common quarter end: a few companies close their fiscal quarter a month later
    const count = new Map<string, number>()
    for (const d of details) count.set(d.quarterEnd!, (count.get(d.quarterEnd!) ?? 0) + 1)
    const latest = [...count].sort((x, y) => y[1] - x[1])[0]![0]
    const frame = `CY${latest.slice(0, 4)}Q${Math.ceil(Number(latest.slice(5, 7)) / 3)}I`
    await pool((await propertyOwners(frame, refresh ? 0 : 24 * 14)).filter((c) => !known.has(c)), 6, async (cik) => {
      const { info } = await submissions(cik, 24 * 30).catch(() => ({ info: null }))
      if (info?.sic === '6798' && info.exchanges.some((e) => /NYSE|Nasdaq/i.test(e ?? '')) && info.tickers.some((t) => !t.includes('-'))) {
        excluded.push({ ticker: info.tickers[0]!, name: displayName(info.name), why: 'Files as a REIT but has no sector in ingest/universe.ts yet' })
      }
    })
  } catch (e) { console.warn(`Search for new REITs failed: ${(e as Error).message}`) }

  for (const d of markStopped(details)) await writeFile(join(OUT, 'reits', `${d.ticker}.json`), JSON.stringify(d))
  details.sort((a, b) => a.ticker.localeCompare(b.ticker))
  const index: DataIndex = { generatedAt: now, dataset: 'real', priceProvider: details.find((d) => d.price.provider)?.price.provider ?? null, reits: details.map(summarize), excluded: excluded.sort((a, b) => a.ticker.localeCompare(b.ticker)) }
  await writeFile(join(OUT, 'index.json'), JSON.stringify(index))
  console.log(`${details.length} REITs written, ${excluded.length} left out. Run "npm run data:audit" to see coverage.`)
}
