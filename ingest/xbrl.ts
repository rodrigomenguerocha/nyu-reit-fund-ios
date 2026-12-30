/**
 * Reads the SEC companyfacts file and turns loose facts into standalone quarters.
 * Pure functions, tested in xbrl.test.ts.
 */
export interface Fact { start?: string; end: string; val: number; accn: string; form: string; filed: string; fp?: string; fy?: number }
export interface CompanyFacts {
  cik: number
  entityName: string
  facts: Record<string, Record<string, { label?: string; units: Record<string, Fact[]> }>>
}

/** A value with the facts behind it. */
export interface Picked {
  v: number
  start?: string
  end: string
  derived: boolean
  concept: string
  facts: Fact[]
}

const DAY = 864e5
export const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY)
const near = (a: string, b: string, tol = 6) => Math.abs(days(a, b)) <= tol

/** Adds the co-registrant's facts, but only those from filings the parent also signed. */
export function mergeFacts(a: CompanyFacts, b: CompanyFacts, parentFilings: Set<string>): CompanyFacts {
  const facts: CompanyFacts['facts'] = structuredClone(a.facts)
  for (const [ns, tags] of Object.entries(b.facts)) for (const [tag, x] of Object.entries(tags)) for (const [unit, list] of Object.entries(x.units)) {
    const keep = list.filter((f) => parentFilings.has(f.accn))
    if (!keep.length) continue
    const t = ((facts[ns] ??= {})[tag] ??= { units: {} })
    t.units[unit] = [...(t.units[unit] ?? []), ...keep]
  }
  return { ...a, facts }
}

export class FactStore {
  private raw: CompanyFacts
  private memo = new Map<string, Fact[]>()
  constructor(raw: CompanyFacts, co?: CompanyFacts, parentFilings?: Set<string>) { this.raw = co ? mergeFacts(raw, co, parentFilings ?? new Set()) : raw }

  has(tag: string) { return this.list(tag).length > 0 }

  /** Facts for a concept, one per period: the most recent filing wins, since it carries restatements. */
  list(tag: string, unit?: string): Fact[] {
    const key = `${tag}|${unit ?? ''}`
    const hit = this.memo.get(key)
    if (hit) return hit
    const [ns, name] = tag.includes(':') ? (tag.split(':') as [string, string]) : (['us-gaap', tag] as const)
    const units = this.raw.facts[ns]?.[name]?.units ?? {}
    const src = unit ? (units[unit] ?? []) : (units.USD ?? units['USD/shares'] ?? units.shares ?? units.pure ?? Object.values(units)[0] ?? [])
    const best = new Map<string, Fact>()
    for (const f of src) {
      if (typeof f.val !== 'number') continue
      const k = `${f.start ?? ''}_${f.end}`
      const cur = best.get(k)
      if (!cur || f.filed > cur.filed) best.set(k, f)
    }
    const out = [...best.values()].sort((a, b) => a.end.localeCompare(b.end))
    this.memo.set(key, out)
    return out
  }

  /** Balance at a date (balance sheet). */
  instant(tag: string, end: string): Picked | null {
    const f = this.list(tag).filter((x) => !x.start && near(x.end, end)).at(-1)
    return f ? { v: f.val, end, derived: false, concept: tag, facts: [f] } : null
  }

  /** Flow for the quarter ending at `end`. Uses the quarterly value, or year to date minus the previous year to date. */
  quarter(tag: string, end: string): Picked | null {
    // A share count is an average, so year to date minus the previous year to date means nothing
    if (/^WeightedAverage/.test(tag)) return this.averageQuarter(tag, end)
    const all = this.list(tag).filter((x) => x.start)
    const direct = all.filter((x) => near(x.end, end) && between(days(x.start!, x.end), 80, 100)).at(-1)
    if (direct) return { v: direct.val, start: direct.start, end, derived: false, concept: tag, facts: [direct] }
    const ytd = all.filter((x) => near(x.end, end) && days(x.start!, x.end) > 100 && days(x.start!, x.end) < 380)
      .sort((a, b) => days(a.start!, a.end) - days(b.start!, b.end))
    for (const y of ytd) {
      const prior = all.filter((x) => near(x.start!, y.start!) && between(days(x.end, y.end), 80, 100)).at(-1)
      if (prior) return { v: y.val - prior.val, start: prior.end, end, derived: true, concept: tag, facts: [y, prior] }
      // No nine-month figure: full year minus the three standalone quarters
      if (between(days(y.start!, y.end), 355, 375)) {
        const qs = all.filter((x) => between(days(x.start!, x.end), 80, 100) && x.start! >= shift(y.start!, -6) && x.end < shift(y.end, -60))
        if (qs.length === 3) return { v: y.val - qs.reduce((t, q) => t + q.val, 0), start: qs[2]!.end, end, derived: true, concept: tag, facts: [y, ...qs] }
      }
    }
    return null
  }

  /**
   * Average for the quarter ending at `end`. The full year is the day-weighted mean of its parts, so
   * the fourth quarter is (year × its days − nine months × its days) ÷ days left.
   */
  private averageQuarter(tag: string, end: string): Picked | null {
    const all = this.list(tag).filter((x) => x.start)
    const len = (x: Fact) => days(x.start!, x.end) + 1
    const direct = all.filter((x) => near(x.end, end) && between(len(x), 80, 101)).at(-1)
    if (direct) return { v: direct.val, start: direct.start, end, derived: false, concept: tag, facts: [direct] }
    const ytd = all.filter((x) => near(x.end, end) && len(x) > 101 && len(x) < 381).sort((a, b) => len(a) - len(b))
    for (const y of ytd) {
      const prior = all.filter((x) => near(x.start!, y.start!) && between(days(x.end, y.end), 80, 100)).at(-1)
      const qs = all.filter((x) => between(len(x), 80, 101) && x.start! >= shift(y.start!, -6) && x.end < shift(y.end, -60))
      const parts = prior ? [prior] : between(len(y), 355, 376) && qs.length === 3 ? qs : null
      if (!parts) continue
      const left = len(y) - parts.reduce((t, x) => t + len(x), 0)
      const v = (y.val * len(y) - parts.reduce((t, x) => t + x.val * len(x), 0)) / left
      // A split between the two filings, or a unit slip, shows up as a jump no issuance explains
      if (left > 0 && v > y.val * 0.5 && v < y.val * 2) return { v, start: parts.at(-1)!.end, end, derived: true, concept: tag, facts: [y, ...parts] }
    }
    return null
  }

  /** Income statement lines come as a quarter. Cash flow lines come as year to date, sometimes with the sign flipped, so they are the fallback. */
  firstQuarter(tags: string[], end: string): Picked | null {
    const all = tags.map((t) => this.quarter(t, end)).filter((p): p is Picked => p !== null)
    return all.find((p) => !p.derived) ?? all[0] ?? null
  }
  firstInstant(tags: string[], end: string): Picked | null {
    for (const t of tags) { const p = this.instant(t, end); if (p) return p }
    return null
  }
}

const between = (n: number, a: number, b: number) => n >= a && n <= b
const shift = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10)

export const quarterLabel = (end: string) => {
  // Quarters that end a few days off the calendar fall in the quarter they mostly cover
  const dt = new Date(Date.parse(end) - 10 * DAY)
  return `${Math.floor(dt.getUTCMonth() / 3) + 1}Q${String(dt.getUTCFullYear()).slice(2)}`
}

/** Sum of four quarters; null if any is missing. */
export function ltm(values: (number | null | undefined)[]): number | null {
  if (values.length !== 4 || values.some((v) => v == null)) return null
  return values.reduce<number>((a, b) => a + b!, 0)
}
