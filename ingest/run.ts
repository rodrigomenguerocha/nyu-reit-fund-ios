import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { DataIndex, ReitDetail } from '../src/core/types.ts'
import { buildReit, summarize, type CuratedFile, type ReleaseInput } from './build.ts'
import { companyFacts, listedCompanies, releaseExhibits, sicSweep, submissions, type Filing } from './edgar.ts'
import { get } from './http.ts'
import { providerChain, type PriceSeries } from './prices/index.ts'
import { releaseMetrics } from './release.ts'
import { UNIVERSE } from './universe.ts'
import { FactStore, days } from './xbrl.ts'

/**
 * npm run data                      tudo, com cache de 20 horas
 * npm run data -- --tickers=CUZ,ESS só alguns
 * npm run data -- --refresh         ignora o cache de dados mutáveis
 * npm run data:prices               renova preços e mantém os filings em cache
 */
try { process.loadEnvFile() } catch { /* .env é opcional */ }
const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}`))
const only = arg('tickers')?.split('=')[1]?.toUpperCase().split(',')
const refresh = !!arg('refresh')
const pricesOnly = !!arg('prices-only')
const factsAge = refresh ? 0 : pricesOnly ? Infinity : 20
const priceAge = refresh || pricesOnly ? 0 : 6
const RELEASE_QUARTERS = 5

const ROOT = join(import.meta.dirname, '..')
const OUT = join(ROOT, 'public', 'data')
const now = new Date().toISOString()

async function price(ticker: string): Promise<{ provider: string; label: string; series: PriceSeries } | { why: string }> {
  const errs: string[] = []
  for (const p of providerChain()) {
    try { return { provider: p.id, label: p.label, series: await p.fetch(ticker, priceAge) } }
    catch (e) { errs.push(`${p.label}: ${(e as Error).message}`) }
  }
  console.warn(`  ${ticker} sem preço. ${errs.join(' | ')}`)
  return { why: 'Nenhuma fonte de preços respondeu para este ticker' }
}

async function releases(cik: number, filings: Filing[]): Promise<ReleaseInput[]> {
  const ends = [...new Set(filings.filter((f) => /^10-[QK]$/.test(f.form) && f.period).map((f) => f.period!))].sort().reverse().slice(0, RELEASE_QUARTERS)
  const out: ReleaseInput[] = []
  for (const end of ends) {
    // O release sai entre 10 e 75 dias depois do fim do trimestre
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

const listed = await listedCompanies(factsAge)
const targets = UNIVERSE.filter((u) => !only || only.includes(u.ticker))
const details: ReitDetail[] = []
const excluded: DataIndex['excluded'] = []
await mkdir(join(OUT, 'reits'), { recursive: true })

await pool(targets, 4, async (entry, i) => {
  const l = listed.get(entry.ticker) ?? listed.get(entry.ticker.replace('.', '-'))
  if (!l) { excluded.push({ ticker: entry.ticker, name: entry.ticker, why: 'Ticker não está mais na lista de empresas listadas da SEC' }); return }
  try {
    const [sub, facts, px] = await Promise.all([submissions(l.cik, factsAge), companyFacts(l.cik, factsAge), price(entry.ticker)])
    const rel = entry.category === 'equity' ? await releases(l.cik, sub.filings) : []
    const cf = join(ROOT, 'data', 'curated', `${entry.ticker}.json`)
    const curated = existsSync(cf) ? (JSON.parse(await readFile(cf, 'utf8')) as CuratedFile) : undefined
    const d = buildReit({ entry, name: sub.info.name, cik: l.cik, exchange: l.exchange, filings: sub.filings, store: new FactStore(facts.data), factsCollectedAt: facts.collectedAt, price: px, releases: rel, now, ...(curated ? { curated } : {}) })
    if (!d.quarterEnd) { excluded.push({ ticker: entry.ticker, name: d.name, why: 'Sem 10-Q ou 10-K com dados estruturados' }); return }
    if (days(d.quarterEnd, now) > 300) { excluded.push({ ticker: entry.ticker, name: d.name, why: `Último trimestre com dados é ${d.quarterLabel}, antigo demais para comparar com o preço de hoje` }); return }
    details.push(d)
    await writeFile(join(OUT, 'reits', `${entry.ticker}.json`), JSON.stringify(d))
    console.log(`[${i + 1}/${targets.length}] ${entry.ticker} ${d.quarterLabel} NOI ${d.noi.quarterAnnualized.v ? `${(d.noi.quarterAnnualized.v / 1e6).toFixed(0)}M ${d.noiConfidence}` : 'indisponível'}`)
  } catch (e) {
    excluded.push({ ticker: entry.ticker, name: l.name, why: 'Falha ao coletar os dados na SEC' })
    console.error(`[${i + 1}/${targets.length}] ${entry.ticker} falhou: ${(e as Error).message}`)
  }
})

if (!only) {
  try {
    const known = new Set(UNIVERSE.map((u) => u.ticker))
    const sic = await sicSweep(refresh ? 0 : 24 * 14)
    const missing = [...listed.values()].filter((l) => sic.has(l.cik) && /NYSE|Nasdaq|AMEX|American/i.test(l.exchange) && !known.has(l.ticker) && !/-P|-W|-U|-R/.test(l.ticker))
    const byCik = new Map(missing.map((m) => [m.cik, m]))
    for (const u of UNIVERSE) { const l = listed.get(u.ticker); if (l) byCik.delete(l.cik) }
    for (const m of byCik.values()) excluded.push({ ticker: m.ticker, name: m.name, why: 'Listada com SIC 6798, mas ainda sem setor em ingest/universe.ts' })
  } catch (e) { console.warn(`Varredura por SIC falhou: ${(e as Error).message}`) }

  details.sort((a, b) => a.ticker.localeCompare(b.ticker))
  const index: DataIndex = { generatedAt: now, dataset: 'real', priceProvider: details.find((d) => d.price.provider)?.price.provider ?? null, reits: details.map(summarize), excluded: excluded.sort((a, b) => a.ticker.localeCompare(b.ticker)) }
  await writeFile(join(OUT, 'index.json'), JSON.stringify(index))
  console.log(`\n${details.length} REITs gravados, ${excluded.length} fora. Rode "npm run data:audit" para ver a cobertura.`)
}
