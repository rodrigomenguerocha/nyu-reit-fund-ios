import { computeNav } from './nav.ts'
import type { Datum, QuarterRow, ReitDetail } from './types.ts'
import { BRIDGE_KEYS, BRIDGE_META, valueReit, type Assumptions } from './valuation.ts'

export interface PastValue {
  /** Day the filing came out. Before that, nobody could do this math */
  from: string
  /** Quarter the figures belong to: "3Q26" */
  label: string
  v: number
}
export interface PastValues { points: PastValue[]; skipped: { label: string; why: string }[] }

/** Quarters behind the two years of prices, plus the one already public on the first day of the chart. */
const QUARTERS = 10
const publicOn = (q: QuarterRow) => q.filed ?? q.end

/** One filing out of line with both neighbors by more than the given factor: up and back down, or down and back up. */
const isSpike = (a?: number | null, b?: number | null, c?: number | null, by = 1.15) => !!a && !!b && !!c && ((b / a > by && b / c > by) || (a / b > by && c / b > by))

/** A share count that moves more than 15% and comes back the next quarter is a filing error, not an issue of shares. */
function unitsSpike(rows: QuarterRow[], i: number): boolean {
  const u = (k: number) => rows[k]?.d.totalUnits?.v
  return isSpike(u(i - 1), u(i), u(i + 1))
}

/**
 * NAV per share as it could be calculated on each day: the cap rate of today, with the NOI, debt and share count of
 * the last filing public at the time. It always ends on the NAV shown on the page, and uses the same lines.
 */
export function navHistory(r: ReitDetail, a: Assumptions): PastValues {
  const rows = r.quarters
  const last = rows.length - 1
  const out: PastValues = { points: [], skipped: [] }
  const now = valueReit(r, a).navPerShare.value
  if (last < 0 || now === null) return out
  // A line the latest filing does not break out is not in today's NAV, so it stays out of the past as well
  const keys = BRIDGE_KEYS.filter((k) => a.include[k] && r.bridge[k].v !== null)
  const held = (k: (typeof BRIDGE_KEYS)[number], i: number) => {
    const at = (j: number) => (rows[j]?.d[k] as Datum | undefined)?.v
    // Some lines are only broken out once a year, or show a different total that quarter: the last figure stands until the next one
    for (let j = i; j >= Math.max(0, i - 4); j--) { const v = at(j); if (v != null && !isSpike(at(j - 1), v, at(j + 1), 1.6)) return v }
    return 0
  }
  for (let i = Math.max(0, last - QUARTERS + 1); i <= last; i++) {
    const row = rows[i]!
    const at = { from: publicOn(row), label: row.label }
    if (i === last) { out.points.push({ ...at, v: now }); break }
    // An NOI typed by the person belongs to the latest quarter only
    if (a.basis === 'custom') continue
    const used = a.basis === 'ltm' ? (i >= 3 ? [0, 1, 2, 3].map((k) => rows[i - k]!.d.noi) : []) : [row.d.noi]
    if (!used.length) continue
    const odd = used.find((n) => n?.odd)?.odd
    if (odd) { out.skipped.push({ label: row.label, why: odd }); continue }
    if (unitsSpike(rows, i)) { out.skipped.push({ label: row.label, why: 'The share count jumps in this filing and comes back in the next one' }); continue }
    const noi = used.some((n) => n?.v == null) ? null : used.reduce((t, n) => t + n!.v!, 0) * (a.basis === 'ltm' ? 1 : 4)
    let assets = 0, liabilities = 0
    for (const k of keys) if (BRIDGE_META[k].sign === 1) assets += held(k, i); else liabilities += held(k, i)
    const v = computeNav({ noi, capRate: a.capRate, netDebt: row.d.netDebt?.v ?? null, otherAssets: assets, otherLiabilities: liabilities, units: row.d.totalUnits?.v ?? null }).navPerShare
    if (v.value === null) out.skipped.push({ label: row.label, why: v.reason ?? 'Not enough data' })
    else out.points.push({ ...at, v: v.value })
  }
  return out
}

/** Book value per share over time, the yardstick for a mortgage REIT. Same formula as the figure on the page. */
export function bookHistory(r: ReitDetail): PastValues {
  const rows = r.quarters.slice(-QUARTERS)
  const out: PastValues = { points: [], skipped: [] }
  if (r.bookPerShare.v === null) return out
  rows.forEach((row, i) => {
    const d = row.d, eq = d.equityCommon?.v, n = d.dilutedShares?.v ?? d.commonShares?.v ?? d.totalUnits?.v
    const at = { from: publicOn(row), label: row.label }
    if (i === rows.length - 1) out.points.push({ ...at, v: r.bookPerShare.v! })
    else if (eq == null || !n) out.skipped.push({ label: row.label, why: 'Equity or share count is missing' })
    else if (unitsSpike(rows, i)) out.skipped.push({ label: row.label, why: 'The share count jumps in this filing and comes back in the next one' })
    else out.points.push({ ...at, v: (eq - (d.preferred?.v ?? 0)) / n })
  })
  return out
}

/** The value public on a given day, or null before the first filing on the list. */
export function valueOn(points: PastValue[], day: string): PastValue | null {
  let hit: PastValue | null = null
  for (const p of points) if (p.from <= day) hit = p
  return hit
}
