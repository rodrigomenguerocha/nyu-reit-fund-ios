import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getJson, HttpError } from '../http.ts'
import type { PriceProvider, PriceSeries } from './index.ts'

/**
 * Massive (formerly Polygon.io). One call returns the close of every US stock on one day, so the whole
 * universe costs two calls a day. The free plan allows 5 calls a minute and two years of history.
 * Past closes are kept in data/prices/closes.json (every day for six months, one a week before that), so history
 * is downloaded once.
 */
const API = 'https://api.massive.com'
const FILE = join(import.meta.dirname, '..', '..', 'data', 'prices', 'closes.json')

interface Grouped { resultsCount?: number; results?: { T: string; o: number; h: number; l: number; c: number; v: number }[] }
interface Splits { results?: { ticker: string; execution_date: string; split_from: number; split_to: number }[]; next_url?: string }
export interface PriceStore {
  note: string
  /** Unadjusted closes by trading day, then by ticker */
  days: Record<string, Record<string, number>>
  /** Open, high, low and volume of the last trading day, by ticker */
  last?: { d: string; bars: Record<string, [o: number, h: number, l: number, v: number]> }
  /** Weekdays with no trading, so they are not asked for again */
  closed?: string[]
  splits: { ticker: string; d: string; ratio: number }[]
  collectedAt: string
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const DAY = 864e5
const headers = () => {
  const key = process.env.MASSIVE_API_KEY
  if (!key) throw new Error('Set MASSIVE_API_KEY to use Massive')
  return { Authorization: `Bearer ${key}` }
}

export async function readStore(): Promise<PriceStore> {
  if (existsSync(FILE)) return JSON.parse(await readFile(FILE, 'utf8')) as PriceStore
  return { note: 'Unadjusted closing prices from Massive (massive.com). Written by the pipeline, do not edit by hand.', days: {}, splits: [], collectedAt: '' }
}
export async function writeStore(s: PriceStore) {
  await mkdir(join(FILE, '..'), { recursive: true })
  await writeFile(FILE, JSON.stringify(s))
}

/** Closes for one day, or null on weekends and holidays. */
export async function closesOn(day: string, tickers: Set<string>, maxAge: number): Promise<{ closes: Record<string, number>; bars: NonNullable<PriceStore['last']>['bars']; collectedAt: string } | null> {
  const { data, collectedAt } = await getJson<Grouped>(`${API}/v2/aggs/grouped/locale/us/market/stocks/${day}?adjusted=false`, maxAge, headers())
  if (!data.results?.length) return null
  const rows = data.results.filter((r) => tickers.has(r.T))
  return { closes: Object.fromEntries(rows.map((r) => [r.T, r.c])), bars: Object.fromEntries(rows.map((r) => [r.T, [r.o, r.h, r.l, Math.round(r.v)]])), collectedAt }
}

export async function fetchSplits(from: string, tickers: Set<string>, maxAge: number) {
  const out: PriceStore['splits'] = []
  let url: string | undefined = `${API}/v3/reference/splits?execution_date.gte=${from}&limit=1000`
  for (let i = 0; url && i < 12; i++) {
    const { data }: { data: Splits } = await getJson<Splits>(url, maxAge, headers())
    for (const r of data.results ?? []) if (tickers.has(r.ticker)) out.push({ ticker: r.ticker, d: r.execution_date, ratio: r.split_to / r.split_from })
    url = data.next_url
  }
  return out
}

const DIV_FILE = join(FILE, '..', 'dividends.json')
interface Dividends { results?: { ex_dividend_date: string; cash_amount: number; frequency: number; dividend_type: string }[] }
export type DividendStore = Record<string, { collectedAt: string; list: { d: string; v: number; perYear: number }[] }>
export const readDividends = async (): Promise<DividendStore> => (existsSync(DIV_FILE) ? (JSON.parse(await readFile(DIV_FILE, 'utf8')) as DividendStore) : {})
export const writeDividends = (s: DividendStore) => writeFile(DIV_FILE, JSON.stringify(s))

/** Regular cash dividends of the last two years, by ex-dividend date. Special dividends are left out. */
export async function fetchDividends(ticker: string): Promise<DividendStore[string]> {
  const { data, collectedAt } = await getJson<Dividends>(`${API}/v3/reference/dividends?ticker=${ticker}&ex_dividend_date.gte=${iso(Date.now() - 740 * DAY)}&limit=100`, 24 * 7, headers())
  const list = (data.results ?? []).filter((r) => r.dividend_type === 'CD' && r.frequency > 0).map((r) => ({ d: r.ex_dividend_date, v: r.cash_amount, perYear: r.frequency }))
  return { collectedAt, list: list.sort((a, b) => a.d.localeCompare(b.d)) }
}

/** Divides older closes by every later split, so the whole series is on today's share count. */
export function seriesFor(ticker: string, store: PriceStore, divs: DividendStore = {}): Omit<PriceSeries, 'sourceUrl'> {
  const splits = store.splits.filter((s) => s.ticker === ticker).map(({ d, ratio }) => ({ d, ratio }))
  const points = Object.keys(store.days).sort().flatMap((d) => {
    const c = store.days[d]![ticker]
    return c == null ? [] : [{ d, c: c / splits.filter((s) => s.d > d).reduce((f, s) => f * s.ratio, 1) }]
  })
  const dividends = (divs[ticker]?.list ?? []).map((x) => ({ ...x, v: x.v / splits.filter((s) => s.d > x.d).reduce((f, s) => f * s.ratio, 1) }))
  const b = store.last && store.last.d === points.at(-1)?.d ? store.last.bars[ticker] : undefined
  return { points, dividends, splits, ...(b ? { day: { open: b[0], high: b[1], low: b[2], volume: b[3] } } : {}), collectedAt: store.collectedAt }
}

let tickersWanted = new Set<string>()
export const setTickers = (t: Iterable<string>) => { tickersWanted = new Set(t) }

let latest: Promise<PriceStore> | null = null
/** Last two trading days on top of the stored history. */
function loadLatest(maxAge: number): Promise<PriceStore> {
  latest ??= (async () => {
    const store = await readStore()
    const found: string[] = []
    for (let t = Date.now(); found.length < 2 && t > Date.now() - 9 * DAY; t -= DAY) {
      const d = iso(t)
      if ([0, 6].includes(new Date(t).getUTCDay())) continue
      try {
        // Today changes until the market closes; a past day never does
        const r = await closesOn(d, tickersWanted, d === iso(Date.now()) ? 0 : Math.max(maxAge, 24 * 365))
        if (!r) continue
        store.days[d] = r.closes
        if (!found.length) store.last = { d, bars: r.bars }
        store.collectedAt = r.collectedAt
        found.push(d)
      } catch (e) {
        // The free plan refuses the current day until the close is published
        if (!(e instanceof HttpError && e.status === 403 && d === iso(Date.now()))) throw e
      }
    }
    if (!found.length) throw new Error('Massive returned no recent trading day')
    store.splits = await fetchSplits(iso(Date.now() - 740 * DAY), tickersWanted, 24)
    // Merge into the file as it is now: data:history may be filling older weeks at the same time
    const cur = await readStore()
    const merged = { ...cur, days: { ...cur.days, ...store.days }, ...(store.last ? { last: store.last } : {}), splits: store.splits, collectedAt: store.collectedAt }
    await writeStore(merged)
    return merged
  })()
  return latest
}

export const massive: PriceProvider = {
  id: 'massive',
  label: 'Massive',
  keyEnv: 'MASSIVE_API_KEY',
  async fetch(ticker, maxAge) {
    const s = seriesFor(ticker, await loadLatest(maxAge), await readDividends())
    if (!s.points.length) throw new Error(`No close for ${ticker}`)
    return { ...s, sourceUrl: `https://massive.com/quote/${ticker}` }
  },
}
