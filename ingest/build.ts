import { guideFor } from '../src/core/assumptions.ts'
import { fmtBig, fmtDate } from '../src/core/format.ts'
import { computeAffo, computeFfo, growth, ratio } from '../src/core/ffo.ts'
import type { Calc, Confidence, CuratedNotes, Datum, Method, PriceQuote, QuarterField, QuarterRow, ReitDetail, SourceRef } from '../src/core/types.ts'
import { filingUrl, type Filing } from './edgar.ts'
import { buildDebt, depreciationFor, flow, noiCandidates, noiKey, pickNoi, revenueFor, stock, yearlyStock, type Built } from './extract.ts'
import type { PriceSeries } from './prices/index.ts'
import { acceptRow, type ReleaseMetrics } from './release.ts'
import type { UniverseEntry } from './universe.ts'
import { days, ltm, quarterLabel, type FactStore, type Picked } from './xbrl.ts'

export interface CuratedFile {
  docs: Record<string, { label: string; url: string; form?: string; accn?: string; filed?: string; collectedAt: string }>
  quarters: Record<string, Partial<Record<QuarterField, { v: number; doc: string; where: string; note?: string }>>>
  /** Fields the company does not publish, and why */
  absent?: Partial<Record<QuarterField, string>>
  notes?: CuratedNotes
}
export interface ReleaseInput { end: string; url: string; filed: string; accn: string; collectedAt: string; metrics: ReleaseMetrics }

export interface BuildInput {
  entry: UniverseEntry
  name: string
  cik: number
  exchange: string
  filings: Filing[]
  store: FactStore
  factsCollectedAt: string
  price: { provider: string; label: string; series: PriceSeries } | { why: string }
  curated?: CuratedFile
  releases: ReleaseInput[]
  now: string
}

const HISTORY = 20

class Sources {
  list: SourceRef[] = []
  private idx = new Map<string, number>()
  add(s: Omit<SourceRef, 'id'>): number {
    const k = `${s.kind}|${s.accn ?? s.url}|${s.concept ?? ''}`
    const hit = this.idx.get(k)
    if (hit !== undefined) return hit
    const id = this.list.length
    this.list.push({ id, ...s })
    this.idx.set(k, id)
    return id
  }
}

export function buildReit(x: BuildInput): ReitDetail {
  const S = new Sources()
  const { store: st, cik } = x
  const splits = 'series' in x.price ? x.price.series.splits : []
  /** Splits after a filing leave older share counts on another basis. */
  const splitFactor = (filed: string) => splits.filter((s) => s.d > filed && s.d <= x.now.slice(0, 10)).reduce((f, s) => f * s.ratio, 1)

  /** A filing repeats last year's figures, so name it by its own period and not by the fact's. */
  const periodOf = new Map(x.filings.filter((f) => f.period).map((f) => [f.accn, f.period!]))
  const srcOf = (p: Picked): number[] => p.facts.map((f) => S.add({
    kind: 'xbrl', label: `${quarterLabel(periodOf.get(f.accn) ?? f.end)} ${f.form}`, concept: p.concept, form: f.form, accn: f.accn, filed: f.filed, url: filingUrl(cik, f.accn), collectedAt: x.factsCollectedAt,
  }))
  const datum = (p: Picked | null, why: string, mul = 1): Datum =>
    p ? { v: p.v * mul, ...(p.start ? { start: p.start } : {}), end: p.end, m: p.derived ? 'derived' : 'reported', s: srcOf(p) } : { v: null, why }
  const fromBuilt = (b: Built, end: string, m: Method = 'calculated'): Datum =>
    ({ v: b.v, end, m: b.parts.length === 1 ? (b.parts[0]!.p.derived ? 'derived' : 'reported') : m, s: [...new Set(b.parts.flatMap((y) => srcOf(y.p)))], note: b.note })
  const calc = (c: Calc, from: (Datum | undefined)[], end: string, note?: string): Datum =>
    c.value === null ? { v: null, why: c.reason } : { v: c.value, end, m: 'calculated', s: [...new Set(from.flatMap((d) => d?.s ?? []))], ...(note ? { note } : {}) }

  // Quarters covered by the filings
  const periodic = x.filings.filter((f) => /^10-[QK](\/A)?$/.test(f.form) && f.period)
  const ends = [...new Set(periodic.map((f) => f.period!))].sort().reverse().slice(0, HISTORY + 4)
  // When each quarter became public. An amendment does not change the day the market first saw it
  const filedOn = new Map<string, string>()
  for (const f of [...periodic].sort((a, b) => b.filed.localeCompare(a.filed))) filedOn.set(f.period!, f.filed)
  const conf = new Map<string, { c: Confidence; why: string }>()
  const readings = new Map<string, NoiReadings<Built>>()
  const wholeMinority = new Map<string, Datum>()

  const jvUntagged = new Set<string>()
  const issues = new Map<string, string>()

  /**
   * Share of the income that goes to owners outside the common stock, when it is large and barely moves for four
   * quarters in a row. Only units of the operating partnership behave like that; a partner in one building does not.
   */
  const outsideShare = (end: string): number | null => {
    const i = ends.indexOf(end), from = Math.max(0, Math.min(i - 1, ends.length - 4))
    const w = ends.slice(from, from + 4).map((e) => {
      const all = flow(x.store, 'profitLoss', e), own = flow(x.store, 'netIncomeCommon', e)
      return all && own && Math.abs(all.v) > 1e6 ? (all.v - own.v) / all.v : null
    })
    if (w.length < 4 || w.some((v) => v === null || v <= 0.3 || v >= 1)) return null
    const v = w as number[]
    return Math.max(...v) - Math.min(...v) < 0.1 && !stock(x.store, 'preferred', end)?.v ? v.reduce((a, b) => a + b, 0) / 4 : null
  }
  const row = (end: string): QuarterRow => {
    const d: QuarterRow['d'] = {}
    const isMortgage = x.entry.category === 'mortgage'
    d.revenue = datum(revenueFor(st, end), 'Total revenue not found in XBRL')

    if (isMortgage) d.noi = { v: null, why: 'A mortgage REIT has no NOI: its revenue is interest' }
    else {
      const all = noiCandidates(st, end)
      const n = pickNoi(all, d.revenue.v)
      if ('fail' in n) d.noi = { v: null, why: n.fail }
      else { d.noi = fromBuilt(n.b, end); conf.set(end, { c: n.confidence, why: n.why }) }
      readings.set(end, { key: 'fail' in n ? null : noiKey(n), all: all.map((c) => ({ key: noiKey(c), v: c.b.v, of: c.b })) })
    }

    d.netIncomeCommon = datum(flow(st, 'netIncomeCommon', end), 'Net income to common shareholders not found')
    d.depreciationRE = datum(depreciationFor(st, end), 'Depreciation not found')
    d.gainsRE = datum(flow(st, 'gains', end), 'No gain on sale reported in the period')
    d.impairmentRE = datum(flow(st, 'impairment', end), 'No impairment reported in the period')
    d.interestExpense = datum(flow(st, 'interest', end), 'Interest expense not found')
    d.ga = datum(flow(st, 'ga', end), 'Corporate overhead not found')

    // Shares and units
    const dil = flow(st, 'dilutedShares', end)
    const bas = flow(st, 'basicShares', end)
    const adj = (p: Picked | null) => (p ? splitFactor(p.facts[0]!.filed) : 1)
    d.dilutedShares = datum(dil, 'Weighted diluted shares not found', adj(dil))
    const com = stock(st, 'commonShares', end)
    d.commonShares = datum(com, 'Shares outstanding not found', adj(com))
    const opInc = flow(st, 'opIncome', end)
    const opUnitsTag = stock(st, 'opUnits', end) ?? flow(st, 'opUnits', end)
    if (opUnitsTag && bas && opUnitsTag.v > 0 && opUnitsTag.v < bas.v * 0.6) d.opUnits = datum(opUnitsTag, '', adj(opUnitsTag))
    // Income per share has to be large enough for the division to mean something
    if (!d.opUnits && opInc && bas && d.netIncomeCommon.v && bas.v > 0 && Math.abs(d.netIncomeCommon.v / bas.v) >= 0.05) {
      const eps = d.netIncomeCommon.v / bas.v
      const est = opInc.v / eps
      if (est > 0 && est < bas.v * 0.6) {
        d.opUnits = { v: est * adj(bas), end, m: 'calculated', s: [...srcOf(opInc), ...srcOf(bas)], note: 'Estimated: income attributed to the units divided by earnings per share' }
      }
    }
    // Partners take a large part of the income, but nothing says how many units they hold
    const plq = flow(st, 'profitLoss', end), nic = flow(st, 'netIncomeCommon', end)
    const partnerIncome = !d.opUnits && plq && nic && plq.concept === 'ProfitLoss' && Math.abs(plq.v) > 1e6 ? (plq.v - nic.v) / plq.v : 0
    const steadyShare = d.opUnits ? null : outsideShare(end)
    const unitsMissing = (partnerIncome > 0.3 && partnerIncome < 1 && (stock(st, 'minority', end)?.v ?? 0) < 0) || steadyShare !== null
    d.opUnits ??= { v: null, why: 'Operating partnership units not identified in the structured data. If they exist, NAV per share is overstated' }
    const count = [d.dilutedShares, datum(bas, '', adj(bas)), d.commonShares].find((y) => y.v != null)
    const base = count?.v ?? null
    let included = false
    if (unitsMissing) d.totalUnits = { v: null, why: `Outside partners took ${Math.round((steadyShare ?? partnerIncome) * 100)}% of the quarter's result, but the filing does not tag how many units they hold. Dividing by common shares alone would overstate value per share` }
    else if (base != null) {
      const op = d.opUnits.v ?? 0
      included = dil && bas ? dil.v - bas.v > op * 0.6 / adj(bas) && dil.v > bas.v * 1.02 : false
      d.totalUnits = {
        v: included ? base : base + op, end, m: op && !included ? 'calculated' : (count!.m ?? 'reported'),
        s: [...new Set([...(count!.s ?? []), ...(op && !included ? d.opUnits.s ?? [] : [])])],
        note: op ? (included ? 'The diluted count already includes the units' : 'Diluted shares plus operating partnership units') : 'Diluted shares. Operating partnership units not identified',
      }
    } else d.totalUnits = { v: null, why: 'Share count not found in XBRL' }

    // FFO
    // If the count includes the partnership units, the income that belongs to them has to be in the sum too
    const mostlyUnits = !!(dil && bas && dil.v > bas.v * 1.1)
    const counted = (included && (d.opUnits.v != null || mostlyUnits)) || (d.totalUnits.v != null && d.dilutedShares.v != null && d.totalUnits.v > d.dilutedShares.v * 1.0001)
    const allPartners = included && mostlyUnits && plq?.concept === 'ProfitLoss' && nic ? plq.v - nic.v : null
    const opIncome = counted ? opInc?.v ?? allPartners : null
    const ffo: Calc = isMortgage ? { value: null, reason: 'A mortgage REIT reports distributable earnings, not FFO' } : computeFfo({
      netIncomeCommon: d.netIncomeCommon.v, depreciationRE: d.depreciationRE.v, gainsRE: d.gainsRE.v, impairmentRE: d.impairmentRE.v, opUnitsIncome: opIncome,
    })
    if (ffo.value !== null && d.revenue.v != null && ffo.value > d.revenue.v * 0.9) Object.assign(ffo, { value: null, reason: 'The gains on sale in the structured data do not reconcile with net income, so FFO would be wrong' })
    d.ffo = calc(ffo, [d.netIncomeCommon, d.depreciationRE, d.gainsRE, d.impairmentRE], end, 'Calculated under the Nareit definition. Excludes the pro rata joint venture adjustment')
    const denom = opIncome != null ? d.totalUnits.v : base
    d.ffoPerShare = d.ffo.v != null && denom ? { ...d.ffo, v: d.ffo.v / denom, s: [...new Set([...(d.ffo.s ?? []), ...(d.totalUnits.s ?? [])])] } : { v: null, why: d.ffo.why ?? 'Share count unavailable' }
    d.coreFfoPerShare = { v: null, why: 'Core FFO appears only in the earnings release, which has not been read for this quarter' }

    const imp = flow(st, 'capexImprovements', end), lea = flow(st, 'capexLeasing', end)
    d.recurringCapex = imp || lea
      ? { v: Math.abs(imp?.v ?? 0) + Math.abs(lea?.v ?? 0), end, m: 'calculated', s: [...(imp ? srcOf(imp) : []), ...(lea ? srcOf(lea) : [])], note: 'Building improvements and leasing costs paid. May include spending that adds value, not only maintenance' }
      : { v: null, why: 'The company does not break out recurring capex in its structured filings' }
    const sl = flow(st, 'straightLine', end)
    const affo = computeAffo({ ffo: d.ffo.v, recurringCapex: d.recurringCapex.v, straightLineRent: sl?.v ?? 0 })
    d.affo = calc(affo, [d.ffo, d.recurringCapex], end, 'Estimated: FFO minus improvements, commissions and straight-line rent')
    d.affoPerShare = d.affo.v != null && denom ? { ...d.affo, v: d.affo.v / denom } : { v: null, why: d.affo.why ?? 'Share count unavailable' }

    const pl = flow(st, 'profitLoss', end)
    const tax = flow(st, 'tax', end)
    if (!isMortgage && pl && d.interestExpense.v != null && d.depreciationRE.v != null) {
      d.ebitdare = {
        v: pl.v + d.interestExpense.v + d.depreciationRE.v + (tax?.v ?? 0) - (d.gainsRE.v ?? 0) + (d.impairmentRE.v ?? 0), end, m: 'calculated',
        s: [...new Set([...srcOf(pl), ...(d.interestExpense.s ?? []), ...(d.depreciationRE.s ?? [])])], note: 'Net income plus interest, taxes, depreciation and impairment, minus gains on sale. No joint venture adjustment',
      }
    } else d.ebitdare = { v: null, why: isMortgage ? 'Does not apply to mortgage REITs' : 'Lines needed to calculate EBITDAre are missing' }

    // Balance sheet
    const debt = buildDebt(st, end)
    d.debt = debt.ok ? fromBuilt(debt.b, end) : { v: null, why: debt.why }
    d.securedDebt = datum(stock(st, 'securedDebt', end), 'Secured debt not reported separately')
    d.unsecuredDebt = datum(stock(st, 'unsecuredDebt', end), 'Unsecured debt not reported separately')
    d.cash = datum(stock(st, 'cash', end), 'Cash not found')
    d.netDebt = d.debt.v != null && d.cash.v != null
      ? { v: d.debt.v - d.cash.v, end, m: 'calculated', s: [...new Set([...(d.debt.s ?? []), ...(d.cash.s ?? [])])], note: 'Debt at book value minus cash' }
      : { v: null, why: d.debt.why ?? d.cash.why }
    d.preferred = datum(stock(st, 'preferred', end), 'No preferred stock reported')
    d.jvInvestments = datum(stock(st, 'jvInvestments', end), 'No joint venture stake reported')
    const dv = yearlyStock(st, 'development', end, periodic), la = yearlyStock(st, 'landHeld', end, periodic)
    const dev = dv.p, land = la.p, held = dv.held ?? la.held, stopped = dv.stopped ?? la.stopped
    const mixed = !!dev?.v && !!land?.v && !(dv.held && la.held)
    const note = !held ? 'At cost'
      : mixed ? `Construction and land at cost. The ${dv.held ? `${fmtBig(dev!.v)} of construction` : `${fmtBig(land!.v)} of land`} is the figure of ${fmtDate(held)}, because the company publishes it once a year`
      : `${!dev?.v ? 'Land' : land?.v ? 'Construction and land' : 'Construction'} at cost on ${fmtDate(held)}. The company publishes it once a year${dev?.v ? '' : '. Its filings tag no construction, so that is still missing'}`
    d.development = dev || land
      ? { v: (dev?.v ?? 0) + (land?.v ?? 0), end: held && !mixed ? held : end, m: dev && land ? 'calculated' : 'reported', s: [...(dev ? srcOf(dev) : []), ...(land ? srcOf(land) : [])], note, ...(held ? { held } : {}) }
      : { v: null, why: stopped ? `The company stopped breaking this out after ${quarterLabel(stopped)}. The projects may be finished and already in NOI` : 'No development or land reported separately' }
    d.otherAssets = datum(stock(st, 'receivables', end), 'Other assets not identified reliably')
    const pay = stock(st, 'payables', end)
    d.otherLiabilities = datum(pay, 'Other liabilities not identified reliably')
    const min = stock(st, 'minority', end), opm = stock(st, 'opMinority', end)
    if (min) wholeMinority.set(end, datum(min, ''))
    if (min && opm && opm.v < min.v) d.jvInterests = { v: min.v - opm.v, end, m: 'calculated', s: [...srcOf(min), ...srcOf(opm)], note: 'Noncontrolling interest minus the part held by operating partnership unitholders' }
    else if (d.opUnits.v != null && min) d.jvInterests = { v: null, why: 'The balance sheet mixes partners in ventures with operating partnership units, which are already in the share count' }
    else if (min && min.v < 0) d.jvInterests = { v: null, why: 'Outside partners have a negative book value, which says nothing about what they are owed' }
    else d.jvInterests = datum(min, 'No outside partners reported')
    d.equityCommon = datum(stock(st, 'equity', end), 'Shareholders equity not found')
    const eqInc = flow(st, 'equityIncome', end)
    const jvIncome = d.jvInvestments.v == null && eqInc && plq && plq.v > 0 ? eqInc.v / plq.v : 0
    if (jvIncome > 0.1) jvUntagged.add(end)
    if (jvIncome > 0.1) d.jvInvestments = { v: null, why: 'The company reports income from joint ventures but does not tag what its stakes are worth' }
    if (!isMortgage) {
      const issue = structureIssue({ jv: d.jvInvestments.v, partners: d.jvInterests.v, equity: d.equityCommon.v, debt: d.debt.v, jvIncome, unitsMissing: unitsMissing ? d.totalUnits.why! : null })
      if (issue) issues.set(end, issue)
    }
    const div = flow(st, 'dividend', end)
    d.dividendPerShare = datum(div, 'Declared dividend not found in XBRL', div ? 1 / adj(div) : 1)

    // Earnings release: accepted only within range of calculated FFO
    const rel = x.releases.find((r) => Math.abs(days(r.end, end)) <= 6)
    if (rel) {
      const relSrc = (concept: string) => [S.add({ kind: 'release', label: `${quarterLabel(end)} earnings release`, concept, form: '8-K', accn: rel.accn, filed: rel.filed, url: rel.url, collectedAt: rel.collectedAt })]
      const ref = d.ffoPerShare.v
      const f = acceptRow(rel.metrics.ffoPerShare, ref, 0.8, 1.25)
      if (f) d.ffoPerShare = { v: f.nums[0]!, end, m: 'extracted', s: relSrc(f.label), note: `Reported by the company. The calculation from the statements gives ${ref!.toFixed(2)}` }
      const anchor = d.ffoPerShare.v
      const c = acceptRow(rel.metrics.coreFfoPerShare, anchor, 0.75, 1.5)
      if (c) d.coreFfoPerShare = { v: c.nums[0]!, end, m: 'extracted', s: relSrc(c.label), note: 'Company definition' }
      const a = acceptRow(rel.metrics.affoPerShare, anchor, 0.4, 1.4)
      if (a) d.affoPerShare = { v: a.nums[0]!, end, m: 'extracted', s: relSrc(a.label), note: 'Company definition' }
    }

    // FFO calculated from consolidated statements is wrong when partners or joint ventures weigh too much
    const issue = issues.get(end)
    if (issue && d.ffoPerShare?.m === 'calculated') {
      const why = `${issue}. The depreciation that belongs to them is not tagged, so a calculated FFO would be wrong`
      d.ffoPerShare = { v: null, why }
      if (d.affoPerShare?.m === 'calculated') d.affoPerShare = { v: null, why }
    }

    // A value checked by hand has the last word
    const cur = x.curated?.quarters[end]
    if (cur) for (const [k, c] of Object.entries(cur) as [QuarterField, { v: number; doc: string; where: string; note?: string }][]) {
      const doc = x.curated!.docs[c.doc]
      if (!doc) throw new Error(`${x.entry.ticker}: document "${c.doc}" is not in the curated file`)
      const prev = d[k]
      d[k] = { v: c.v, end, m: 'curated', s: [S.add({ kind: 'curated', concept: c.where, ...doc })], ...(c.note || prev?.v != null ? { note: c.note ?? undefined } : {}) }
      if (k === 'noi') conf.set(end, { c: 'high', why: prev?.v != null ? `Read from the company supplement. The automatic calculation was ${((prev.v / c.v - 1) * 100).toFixed(1)}% off` : 'Read from the company supplement' })
    }
    if (cur) for (const [k, why] of Object.entries(x.curated!.absent ?? {}) as [QuarterField, string][]) d[k] = { v: null, why }
    // Capex checked by hand, but no AFFO in the company report: take one from the other
    if (cur?.recurringCapex && !cur.affo && !cur.affoPerShare && d.ffo.v != null && d.totalUnits.v) {
      const c = computeAffo({ ffo: d.ffo.v, recurringCapex: d.recurringCapex!.v, straightLineRent: 0 })
      const units = cur.totalUnits?.v ?? d.totalUnits.v
      const note = 'Estimated: FFO minus the capex the company reports. It does not publish AFFO'
      d.affo = calc(c, [d.ffo, d.recurringCapex], end, note)
      d.affoPerShare = d.affo.v != null ? { ...d.affo, v: d.affo.v / units } : d.affo
    }
    if (cur && (cur.debt || cur.cash) && !cur.netDebt && d.debt.v != null && d.cash.v != null) {
      d.netDebt = { v: d.debt.v - d.cash.v, end, m: 'calculated', s: [...new Set([...(d.debt.s ?? []), ...(d.cash.s ?? [])])], note: 'Debt minus cash' }
    }
    if (cur && (cur.dilutedShares || cur.opUnits) && !cur.totalUnits && d.dilutedShares.v != null) {
      d.totalUnits = { v: d.dilutedShares.v + (d.opUnits.v ?? 0), end, m: 'calculated', s: [...new Set([...(d.dilutedShares.s ?? []), ...(d.opUnits.s ?? [])])], note: 'Diluted shares plus operating partnership units' }
    }
    return { end, label: quarterLabel(end), ...(filedOn.has(end) ? { filed: filedOn.get(end)! } : {}), d }
  }

  const all = ends.map(row)
  // The current quarter is the first with revenue or income in XBRL (companyfacts can lag a few days)
  const from = all.findIndex((q) => q.d.revenue?.v != null || q.d.netIncomeCommon?.v != null)
  const qs = from < 0 ? all : all.slice(from)
  const q0 = qs[0]
  // Cold storage is a poor fit for one cap rate, but its margin is as steady as that of other warehouses
  const steady = guideFor(x.entry.capKey).fit === 'good' || x.entry.capKey === 'cold-storage'
  checkHistory(qs, steady)
  // The latest filing no longer splits out the unitholders, so older quarters drop the split too. Otherwise the partners' stake would seem to jump
  const p0 = q0?.d.jvInterests
  if (p0?.v != null && p0.m !== 'calculated' && p0.m !== 'curated') for (const q of qs.slice(1)) {
    if (q.d.jvInterests?.m === 'calculated' && wholeMinority.has(q.end)) q.d.jvInterests = wholeMinority.get(q.end)!
  }
  for (const [end, { of, why }] of settleNoi(qs, readings, steady)) {
    qs.find((q) => q.end === end)!.d.noi = fromBuilt(of, end)
    conf.set(end, { c: 'medium', why })
  }
  for (const [end, why] of marginJumps(qs, steady ? 0.06 : 0.12)) {
    const noi = qs.find((q) => q.end === end)!.d.noi!
    noi.odd = why
    if (steady && conf.has(end)) conf.set(end, { c: 'low', why })
  }
  const none = (why: string): Datum => ({ v: null, why })
  const get = (k: QuarterField, i = 0): Datum => qs[i]?.d[k] ?? none(q0 ? 'Not available this quarter' : 'No 10-Q or 10-K with structured data')
  const sum4 = (k: QuarterField, i = 0): Datum => {
    const w = [0, 1, 2, 3].map((j) => get(k, i + j))
    const v = ltm(w.map((d) => d.v))
    if (v == null) return none('At least one of the last four quarters is missing')
    const m: Method = w.every((d) => d.m === 'curated') ? 'curated' : w.every((d) => d.m === 'extracted' || d.m === 'curated') ? 'extracted' : 'calculated'
    return { v, start: qs[i + 3]!.end, end: qs[i]!.end, m, s: [...new Set(w.flatMap((d) => d.s ?? []))], note: 'Sum of the last four quarters' }
  }
  const mul = (d: Datum, k: number, note: string): Datum => (d.v == null ? d : { ...d, v: d.v * k, m: 'calculated', note })
  const comb = (c: Calc, from: Datum[], note?: string): Datum => calc(c, from, q0?.end ?? '', note)

  const noiQ = get('noi')
  const divQ = get('dividendPerShare')
  const div4 = [1, 2, 3].map((i) => get('dividendPerShare', i).v).filter((v): v is number => v != null)
  // Special dividend: if the last quarter stands out, annualize the median of the earlier ones
  const med = div4.length ? [...div4].sort((a, b) => a - b)[Math.floor(div4.length / 2)]! : null
  const special = divQ.v != null && med != null && divQ.v > med * 1.35
  // The filing did not tag a dividend: fall back on the price source, if it paid one in the last 200 days
  const series = 'series' in x.price ? x.price.series : null
  const mkt = series?.dividends.filter((v) => v.perYear).at(-1)
  const dividendAnnual: Datum = divQ.v == null && mkt && series && days(mkt.d, x.now) < 200
    ? { v: mkt.v * mkt.perYear!, end: mkt.d, m: 'market', s: [S.add({ kind: 'price', label: `Dividend, ${(x.price as { label: string }).label}`, concept: `Ex-dividend date ${mkt.d}`, url: series.sourceUrl, collectedAt: series.collectedAt })], note: `Last regular dividend of $${mkt.v} times ${mkt.perYear} a year` }
    : divQ.v == null ? divQ : special
    ? { ...divQ, v: med! * 4, m: 'calculated' as const, note: 'The last quarter seems to include a special dividend. The median of the earlier quarters is annualized instead' }
    : mul(divQ, 4, 'Last quarterly dividend times four')

  const quote: PriceQuote = 'series' in x.price
    ? { close: x.price.series.points.at(-1)?.c ?? null, prevClose: x.price.series.points.at(-2)?.c ?? null, date: x.price.series.points.at(-1)?.d ?? null, provider: x.price.label, ...(x.price.series.day ? { day: x.price.series.day } : {}) }
    : { close: null, prevClose: null, date: null, provider: null, why: x.price.why }
  if ('series' in x.price) S.add({ kind: 'price', label: `Closing price, ${x.price.label}`, url: x.price.series.sourceUrl, collectedAt: x.price.series.collectedAt })

  const ebitdaA = mul(get('ebitdare'), 4, 'Quarter times four')
  const sec = get('securedDebt'), uns = get('unsecuredDebt')
  const curUnsPct = get('unsecuredDebt').m === 'curated' && get('debt').v ? ratio(uns.v, get('debt').v) : sec.v != null && uns.v != null ? ratio(uns.v, sec.v + uns.v) : { value: null, reason: 'The split between secured and unsecured debt was not found' }
  const units = get('totalUnits')
  const latest = periodic.find((f) => f.period === q0?.end)
  const c0 = q0 ? conf.get(q0.end) : undefined
  const pts = 'series' in x.price ? x.price.series.points : []

  return {
    ticker: x.entry.ticker, name: x.name, cik: String(cik), exchange: x.exchange, category: x.entry.category, sector: x.entry.sector, subsector: x.entry.subsector, capKey: x.entry.capKey,
    price: quote,
    quarterEnd: q0?.end ?? null, quarterLabel: q0?.label ?? null, filedAt: latest?.filed ?? null, updatedAt: x.now,
    noi: { quarterAnnualized: mul(noiQ, 4, `${q0?.label} NOI times four`), ltm: sum4('noi') },
    netDebt: get('netDebt'), units,
    bridge: { jvInvestments: get('jvInvestments'), development: get('development'), otherAssets: get('otherAssets'), preferred: get('preferred'), jvInterests: get('jvInterests'), otherLiabilities: get('otherLiabilities') },
    bookPerShare: comb(ratio((get('equityCommon').v ?? NaN) - (get('preferred').v ?? 0) || null, get('dilutedShares').v ?? get('commonShares').v ?? get('totalUnits').v), [get('equityCommon'), get('dilutedShares')], 'Common equity per share'),
    ffoPerShareQ: get('ffoPerShare'), ffoPerShareLtm: sum4('ffoPerShare'), coreFfoPerShareQ: get('coreFfoPerShare'), coreFfoPerShareLtm: sum4('coreFfoPerShare'), affoPerShareQ: get('affoPerShare'), affoPerShareLtm: sum4('affoPerShare'),
    dividendAnnual,
    noiGrowthYoY: comb(growth(noiQ.v, get('noi', 4).v), [noiQ, get('noi', 4)], 'Total quarterly NOI against the same quarter last year. Includes acquisitions and sales'),
    sameStoreNoiGrowth: get('sameStoreNoiGrowth').v == null ? none('Only in the company release or supplement, which has not been read for this REIT') : get('sameStoreNoiGrowth'),
    occupancy: get('occupancy').v == null ? none('Only in the company release or supplement, which has not been read for this REIT') : get('occupancy'),
    leasingSpread: get('leasingSpread').v == null ? none('Only in the company release or supplement, which has not been read for this REIT') : get('leasingSpread'),
    debtMaturityYears: get('debtMaturityYears').v == null ? none('Only in the company release or supplement, which has not been read for this REIT') : get('debtMaturityYears'),
    netDebtToEbitdare: get('netDebtToEbitdare').v != null ? get('netDebtToEbitdare') : comb(ratio(get('netDebt').v, ebitdaA.v, ebitdaA.why), [get('netDebt'), ebitdaA], 'Net debt over annualized quarterly EBITDAre'),
    interestCoverage: comb(ratio(get('ebitdare').v, get('interestExpense').v, get('interestExpense').why), [get('ebitdare'), get('interestExpense')], 'Quarterly EBITDAre over interest expense'),
    unsecuredPct: comb(curUnsPct, [sec, uns], 'Unsecured debt over total debt'),
    ffoGrowthYoY: comb(growth(get('ffoPerShare').v, get('ffoPerShare', 4).v), [get('ffoPerShare'), get('ffoPerShare', 4)], 'FFO per share against the same quarter last year'),
    noiConfidence: noiQ.v == null ? null : c0?.c ?? null, noiConfidenceWhy: noiQ.v == null ? null : c0?.why ?? null,
    structureIssue: x.curated || !q0 ? null : issues.get(q0.end) ?? null, ...(q0 && !x.curated && jvUntagged.has(q0.end) ? { jvUntagged: true as const } : {}),
    sources: S.list,
    quarters: qs.slice(0, HISTORY).reverse(),
    priceHistory: thin(pts),
    dividends: 'series' in x.price ? x.price.series.dividends : [],
    filings: x.filings.filter((f) => /^10-[QK]/.test(f.form) || (f.form === '8-K' && f.items.includes('2.02'))).slice(0, 12).map(({ form, filed, period, accn, url }) => ({ form, filed, period, accn, url })),
    ...(x.curated?.notes ? { curated: x.curated.notes } : {}),
  }
}

/** Partners in consolidated ventures, or stakes in unconsolidated ones, above a tenth of the capital. */
export function structureIssue(i: { jv: number | null; partners: number | null; equity: number | null; debt: number | null; jvIncome: number; unitsMissing: string | null }): string | null {
  if (i.unitsMissing) return i.unitsMissing
  const capital = (i.equity ?? 0) + (i.partners ?? 0) + (i.debt ?? 0)
  if (capital <= 0) return null
  const pct = (v: number) => `${Math.round((v / capital) * 100)}%`
  if ((i.jv ?? 0) / capital > 0.1) return `Joint ventures are ${pct(i.jv!)} of the capital and enter at book value`
  if ((i.partners ?? 0) / capital > 0.1) return `Outside partners hold ${pct(i.partners!)} of the capital, at book value`
  if (i.jvIncome > 0.1) return `Joint ventures bring in ${Math.round(i.jvIncome * 100)}% of income, but the value of those stakes is not tagged`
  return null
}

const PER_SHARE = ['ffoPerShare', 'coreFfoPerShare', 'affoPerShare', 'dividendPerShare'] as const
/**
 * Second look at the calculated history, newest quarter first. Two errors show up only next to the other
 * quarters: a share count filed in the wrong unit, and a calculated FFO with a gain or charge nobody tagged.
 */
export function checkHistory(qs: QuarterRow[], steady: boolean) {
  const auto = (d?: Datum) => d?.v != null && d.m !== 'curated' && d.m !== 'extracted'
  const ref = qs.find((q) => q.d.totalUnits?.v)?.d.totalUnits?.v
  if (ref) for (const q of qs) {
    const u = q.d.totalUnits
    if (!u?.v || (u.v < ref * 20 && u.v > ref / 20)) continue
    const why = 'The share count of this quarter is more than 20 times away from the latest one, because of a unit error in the filing or of reverse splits since then'
    q.d.totalUnits = { v: null, why }
    for (const k of PER_SHARE) if (auto(q.d[k])) q.d[k] = { v: null, why }
  }
  // Hotels, timber and other seasonal businesses swing too much for this test
  if (!steady) return
  const v = qs.map((q) => (q.d.ffoPerShare?.v ?? null))
  const calculated = qs.map((q) => q.d.ffoPerShare?.m === 'calculated')
  qs.forEach((q, i) => {
    const mine = v[i]
    if (mine == null || !calculated[i]) return
    const near = v.filter((n, k): n is number => n != null && k !== i && Math.abs(k - i) <= 4).sort((a, b) => a - b)
    if (near.length < 3) return
    const med = near[Math.floor((near.length - 1) / 2)]!
    if (med <= 0 || (mine <= med * 1.4 && mine >= med * 0.6)) return
    const why = `The calculation gives $${mine.toFixed(2)}, against about $${med.toFixed(2)} in nearby quarters. A gain or a charge that the company did not tag is the likely reason`
    q.d.ffoPerShare = { v: null, why }
    if (q.d.affoPerShare?.m === 'calculated') q.d.affoPerShare = { v: null, why }
  })
}

const marginOf = (q: QuarterRow) => (q.d.noi?.v != null && q.d.revenue?.v ? q.d.noi.v / q.d.revenue.v : null)
/** Middle NOI margin of up to six quarters on each side, without the quarter itself. */
function usualMargin(margin: (number | null)[], i: number): number | null {
  const near = margin.filter((n, k): n is number => n != null && k !== i && Math.abs(k - i) <= 6).sort((a, b) => a - b)
  return near.length < 3 ? null : near[Math.floor((near.length - 1) / 2)]!
}

/**
 * Two calculations can agree and still both carry a gain nobody tagged. The NOI margin of a rental business
 * barely moves from one quarter to the next, so a jump of more than six points means something else got in.
 */
export function marginJumps(qs: QuarterRow[], limit = 0.06): Map<string, string> {
  const out = new Map<string, string>()
  const margin = qs.map(marginOf)
  qs.forEach((q, i) => {
    const mine = margin[i], med = usualMargin(margin, i)
    if (mine == null || med == null || q.d.noi?.m === 'curated') return
    if (Math.abs(mine - med) > limit) out.set(q.end, `NOI is ${Math.round(mine * 100)}% of revenue this quarter, against about ${Math.round(med * 100)}% in the others. A gain or charge the company did not tag is the likely reason`)
  })
  return out
}

export interface NoiReadings<T> { key: string | null; all: { key: string; v: number; of: T }[] }
/**
 * Each quarter picks its NOI on its own, so two quarters can end up on different lines of the income statement
 * and show growth that never happened. First, older quarters move to the reading used in the latest one, when it
 * exists there. Then a quarter that still stands out moves to the reading in line with its neighbors, if there is one.
 */
export function settleNoi<T>(qs: QuarterRow[], readings: Map<string, NoiReadings<T>>, steady: boolean): Map<string, { of: T; why: string }> {
  const out = new Map<string, { of: T; why: string }>()
  const margin = qs.map(marginOf)
  const fixed = (q: QuarterRow) => q.d.noi?.m === 'curated' || !q.d.revenue?.v
  const pct = (v: number) => `${Math.round(v * 100)}%`
  const share = (q: QuarterRow, v: number) => v / q.d.revenue!.v!
  const key0 = qs[0] && !fixed(qs[0]) ? readings.get(qs[0].end)?.key : null
  const m0 = margin[0]
  if (key0 && m0 != null) {
    const same = qs.map((q, i) => (i === 0 || fixed(q) ? undefined : readings.get(q.end)?.all.find((c) => c.key === key0 && Math.abs(share(q, c.v) - m0) <= (steady ? 0.08 : 0.12))))
    // One quarter on its own says nothing about how the company reports
    if (same.slice(1, 5).filter(Boolean).length >= 3) same.forEach((c, i) => {
      if (!c || readings.get(qs[i]!.end)!.key === key0) return
      margin[i] = share(qs[i]!, c.v)
      out.set(qs[i]!.end, { of: c.of, why: 'Read from the same lines as the latest quarter' })
    })
  }
  const before = [...margin]
  qs.forEach((q, i) => {
    const mine = before[i], med = usualMargin(before, i)
    if (mine == null || med == null || fixed(q) || Math.abs(mine - med) <= (steady ? 0.06 : 0.12)) return
    const best = (readings.get(q.end)?.all ?? []).map((c) => ({ c, off: Math.abs(share(q, c.v) - med) })).sort((a, b) => a.off - b.off)[0]
    if (!best || best.off > (steady ? 0.03 : 0.05)) return
    out.set(q.end, { of: best.c.of, why: `The calculations disagree this quarter. One gives an NOI of ${pct(mine)} of revenue and another ${pct(share(q, best.c.v))}. The second is used because nearby quarters are about ${pct(med)}` })
  })
  return out
}

/** Every close of the last six months, then one a week. It keeps the short ranges detailed and the file small. */
export function thin(points: { d: string; c: number }[], days = 185) {
  const last = Date.parse(points.at(-1)?.d ?? '')
  const by = new Map<string, { d: string; c: number }>()
  for (const p of points) {
    const t = Date.parse(p.d)
    by.set(last - t <= days * 864e5 ? p.d : `w${Math.floor((t / 864e5 + 3) / 7)}`, { d: p.d, c: Math.round(p.c * 100) / 100 })
  }
  return [...by.values()]
}

/** Every other close of the last three months, always ending on the latest one. */
export const sparkline = (h: { d: string; c: number }[]) => h.slice(-64).reverse().filter((_, i) => i % 2 === 0).reverse().map((p) => p.c)

/** Summary for the list, without history. */
/** Marks stocks whose last close is more than a week older than the newest one on file. Returns the ones it marked. */
export function markStopped<T extends { price: PriceQuote }>(all: T[]): T[] {
  const newest = all.map((r) => r.price.date ?? '').sort().at(-1) ?? ''
  return all.filter((r) => {
    if (!r.price.date || Date.parse(newest) - Date.parse(r.price.date) <= 7 * 864e5) return false
    r.price.stopped = true
    return true
  })
}

export function summarize(d: ReitDetail) {
  const { quarters: _q, priceHistory: _p, dividends: _d, filings: _f, curated: _c, assets: _a, ...s } = d
  const slim = JSON.parse(JSON.stringify(s)) as typeof s
  // Full sources live in each REIT's file; the list only needs period, method and reason
  slim.sources = []
  const strip = (o: unknown): void => {
    if (!o || typeof o !== 'object') return
    if ('s' in o && Array.isArray((o as Datum).s)) delete (o as Datum).s
    Object.values(o).forEach(strip)
  }
  strip(slim)
  slim.spark = sparkline(d.priceHistory)
  return slim
}
