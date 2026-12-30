/**
 * Leitura do companyfacts da SEC. Transforma fatos soltos em trimestres isolados.
 * Funções puras, testadas em xbrl.test.ts.
 */
export interface Fact { start?: string; end: string; val: number; accn: string; form: string; filed: string; fp?: string; fy?: number }
export interface CompanyFacts {
  cik: number
  entityName: string
  facts: Record<string, Record<string, { label?: string; units: Record<string, Fact[]> }>>
}

/** Valor com os fatos que o sustentam. sign -1 = fato subtraído na derivação. */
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

export class FactStore {
  private raw: CompanyFacts
  private memo = new Map<string, Fact[]>()
  constructor(raw: CompanyFacts) { this.raw = raw }

  has(tag: string) { return this.list(tag).length > 0 }

  /** Fatos de um conceito, sem repetição de período: vale o filing mais recente, que já traz reapresentações. */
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

  /** Saldo na data (balanço). */
  instant(tag: string, end: string): Picked | null {
    const f = this.list(tag).filter((x) => !x.start && near(x.end, end)).at(-1)
    return f ? { v: f.val, end, derived: false, concept: tag, facts: [f] } : null
  }

  /** Fluxo do trimestre encerrado em `end`. Usa o valor trimestral; se não houver, acumulado menos acumulado anterior. */
  quarter(tag: string, end: string): Picked | null {
    const all = this.list(tag).filter((x) => x.start)
    const direct = all.filter((x) => near(x.end, end) && between(days(x.start!, x.end), 80, 100)).at(-1)
    if (direct) return { v: direct.val, start: direct.start, end, derived: false, concept: tag, facts: [direct] }
    const ytd = all.filter((x) => near(x.end, end) && days(x.start!, x.end) > 100 && days(x.start!, x.end) < 380)
      .sort((a, b) => days(a.start!, a.end) - days(b.start!, b.end))
    for (const y of ytd) {
      const prior = all.filter((x) => near(x.start!, y.start!) && between(days(x.end, y.end), 80, 100)).at(-1)
      if (prior) return { v: y.val - prior.val, start: prior.end, end, derived: true, concept: tag, facts: [y, prior] }
      // Sem acumulado de 9 meses: tenta ano menos os três trimestres isolados
      if (between(days(y.start!, y.end), 355, 375)) {
        const qs = all.filter((x) => between(days(x.start!, x.end), 80, 100) && x.start! >= shift(y.start!, -6) && x.end < shift(y.end, -60))
        if (qs.length === 3) return { v: y.val - qs.reduce((t, q) => t + q.val, 0), start: qs[2]!.end, end, derived: true, concept: tag, facts: [y, ...qs] }
      }
    }
    return null
  }

  firstQuarter(tags: string[], end: string): Picked | null {
    for (const t of tags) { const p = this.quarter(t, end); if (p) return p }
    return null
  }
  firstInstant(tags: string[], end: string): Picked | null {
    for (const t of tags) { const p = this.instant(t, end); if (p) return p }
    return null
  }
}

const between = (n: number, a: number, b: number) => n >= a && n <= b
const shift = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10)

export const quarterLabel = (end: string) => {
  // Fins de trimestre fora do calendário civil caem no trimestre em que terminam
  const dt = new Date(Date.parse(end) - 10 * DAY)
  return `${Math.floor(dt.getUTCMonth() / 3) + 1}T${String(dt.getUTCFullYear()).slice(2)}`
}

/** Soma os quatro trimestres que terminam em `ends[i]`; null se faltar algum. */
export function ltm(values: (number | null | undefined)[]): number | null {
  if (values.length !== 4 || values.some((v) => v == null)) return null
  return values.reduce<number>((a, b) => a + b!, 0)
}
