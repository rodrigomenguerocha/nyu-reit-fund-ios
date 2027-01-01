import { na, type Calc, type ReitSummary } from './types.ts'
import { valueReit, type Assumptions, type Valuation } from './valuation.ts'
import { fmtDate, fmtPct } from './format.ts'

/** 'market' puts all offices together. 'type' separates Sun Belt towers from suburban ones. */
export type GroupBy = 'market' | 'type'
/** 'size' is all the NOI of the market over all its property value, so a tiny REIT does not move it. */
export type Average = 'size' | 'simple' | 'median'
export type Side = 'below' | 'line' | 'above'

export interface Peer {
  r: ReitSummary
  v: Valuation
  /** Cap rate the share price implies */
  cap: number | null
  /** Why it stays out of the average, or null when it counts */
  out: string | null
  /** Cap rate minus the average of the market */
  gap: number | null
  side: Side | null
  /** NAV per share at the average cap rate of the market */
  navAtAverage: Calc
}
export interface MarketGroup {
  id: string
  name: string
  /** Counted REITs first, lowest cap rate first */
  peers: Peer[]
  average: number | null
  counted: number
  /** One REIT that is more than half of the property value behind the average */
  lead: { ticker: string; share: number } | null
  /** Price against NAV for the counted REITs together */
  priceToNav: number | null
  /** Why the average should not be used to compare REITs, when that is the case */
  weak: string | null
}

/** NOI carries an error of up to 4% even at high confidence, which is about this much cap rate. */
export const SAME = 0.0025
/** Outside this range the NOI is not rent from buildings, or something is missing in the filing. */
const SANE = [0.025, 0.15] as const
const NAMES: Record<string, string> = { Telecom: 'Towers and fiber', Gaming: 'Casinos' }
const MIXED = new Set(['Diversified', 'Specialty'])

export function outOfAverage(r: ReitSummary, cap: Calc, loose: boolean): string | null {
  if (r.price.stopped) return `No closing price after ${fmtDate(r.price.date)}`
  if (cap.value === null) return cap.reason ?? 'Implied cap rate unavailable'
  if (r.jvUntagged) return 'Joint venture stakes are not valued in the filing, so the cap rate comes out too low'
  if (cap.value < SANE[0] || cap.value > SANE[1]) return `A cap rate of ${fmtPct(cap.value)} is outside what buildings trade at`
  if (!loose && (r.noiConfidence === null || r.noiConfidence === 'low')) return 'Uncertain NOI'
  return null
}

export function averageOf(x: { cap: number; noi: number }[], kind: Average): number | null {
  if (!x.length) return null
  if (kind === 'size') return x.reduce((t, p) => t + p.noi, 0) / x.reduce((t, p) => t + p.noi / p.cap, 0)
  if (kind === 'simple') return x.reduce((t, p) => t + p.cap, 0) / x.length
  const s = x.map((p) => p.cap).sort((a, b) => a - b), m = s.length >> 1
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Equity REITs by market, with the average implied cap rate of each one. Lowest average first, markets with none last. */
export function marketGroups(reits: ReitSummary[], assume: (r: ReitSummary) => Assumptions, o: { by: GroupBy; average: Average; loose?: boolean }): MarketGroup[] {
  const map = new Map<string, ReitSummary[]>()
  for (const r of reits) {
    if (r.category !== 'equity') continue
    const k = o.by === 'market' ? NAMES[r.sector] ?? r.sector : r.subsector
    map.set(k, [...(map.get(k) ?? []), r])
  }
  const groups = [...map].map(([name, rs]): MarketGroup => {
    const base = rs.map((r) => { const a = assume(r), v = valueReit(r, a); return { r, a, v, out: outOfAverage(r, v.impliedCap, !!o.loose) } })
    const inside = base.filter((x) => x.out === null)
    const average = inside.length < 2 ? null : averageOf(inside.map((x) => ({ cap: x.v.impliedCap.value!, noi: x.v.noi.v! })), o.average)
    const peers = base.map(({ r, a, v, out }): Peer => {
      const cap = v.impliedCap.value
      const gap = average === null || cap === null ? null : cap - average
      return {
        r, v, cap, out, gap,
        side: gap === null || out !== null ? null : Math.abs(gap) < SAME ? 'line' : gap < 0 ? 'below' : 'above',
        navAtAverage: average === null ? na('This market has no average') : valueReit(r, { ...a, capRate: average }).navPerShare,
      }
    }).sort((x, y) => Number(x.out !== null) - Number(y.out !== null) || (x.cap ?? 9) - (y.cap ?? 9) || x.r.ticker.localeCompare(y.r.ticker))
    const worth = inside.map((x) => ({ ticker: x.r.ticker, value: x.v.noi.v! / x.v.impliedCap.value! })).sort((x, y) => y.value - x.value)
    const share = worth.length > 2 ? worth[0]!.value / worth.reduce((t, x) => t + x.value, 0) : 0
    const both = inside.filter((x) => x.v.nav.value !== null && x.v.marketCap.value !== null)
    const nav = both.reduce((t, x) => t + x.v.nav.value!, 0)
    return {
      id: slug(name), name, peers, average, counted: inside.length,
      lead: share > 0.5 ? { ticker: worth[0]!.ticker, share } : null,
      priceToNav: nav > 0 ? both.reduce((t, x) => t + x.v.marketCap.value!, 0) / nav - 1 : null,
      weak: inside.length < 2 ? (inside.length ? 'Only one REIT with reliable numbers, so there is no average' : 'No REIT with reliable numbers')
        : o.by === 'market' && MIXED.has(name) ? 'These REITs own different kinds of property, so the average says little about any of them'
        : inside.length < 3 ? 'Only two REITs, so each one is half of the average' : null,
    }
  })
  return groups.sort((a, b) => (a.average ?? 9) - (b.average ?? 9) || a.name.localeCompare(b.name))
}

/** REITs priced at a lower cap rate than their peers, widest gap first. Markets with a weak average stay out. */
export const belowPeers = (g: MarketGroup[]) => g.filter((m) => !m.weak).flatMap((m) => m.peers.filter((p) => p.side === 'below').map((p) => ({ m, p }))).sort((a, b) => a.p.gap! - b.p.gap!)

export interface PeerAverage { id: string; name: string; average: number | null; weak: string | null; navAtAverage: Calc; counts: boolean }
/** The average next to which one REIT should be read. Null for mortgage REITs. */
export function peerAverage(groups: MarketGroup[], ticker: string): PeerAverage | null {
  for (const g of groups) for (const p of g.peers) if (p.r.ticker === ticker) return { id: g.id, name: g.name, average: g.average, weak: g.weak, navAtAverage: p.navAtAverage, counts: p.out === null }
  return null
}
