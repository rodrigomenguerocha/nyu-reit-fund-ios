import { computeAffo, computeFfo, growth, ratio } from '../src/core/ffo.ts'
import type { Calc, CuratedNotes, Datum, Method, PriceQuote, QuarterField, QuarterRow, ReitDetail, SourceRef } from '../src/core/types.ts'
import { filingUrl, type Filing } from './edgar.ts'
import { buildDebt, flow, noiCandidates, pickNoi, stock, type Built } from './extract.ts'
import type { PriceSeries } from './prices/index.ts'
import { acceptRow, type ReleaseMetrics } from './release.ts'
import type { UniverseEntry } from './universe.ts'
import { days, ltm, quarterLabel, type FactStore, type Picked } from './xbrl.ts'

export interface CuratedFile {
  docs: Record<string, { label: string; url: string; form?: string; accn?: string; filed?: string; collectedAt: string }>
  quarters: Record<string, Partial<Record<QuarterField, { v: number; doc: string; where: string; note?: string }>>>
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
  /** Desdobramentos posteriores ao filing deixam contagens antigas em outra base. */
  const splitFactor = (filed: string) => splits.filter((s) => s.d > filed).reduce((f, s) => f * s.ratio, 1)

  const srcOf = (p: Picked): number[] => p.facts.map((f) => S.add({
    kind: 'xbrl', label: `${f.form} de ${quarterLabel(f.end)}`, concept: p.concept, form: f.form, accn: f.accn, filed: f.filed, url: filingUrl(cik, f.accn), collectedAt: x.factsCollectedAt,
  }))
  const datum = (p: Picked | null, why: string, mul = 1): Datum =>
    p ? { v: p.v * mul, ...(p.start ? { start: p.start } : {}), end: p.end, m: p.derived ? 'derived' : 'reported', s: srcOf(p) } : { v: null, why }
  const fromBuilt = (b: Built, end: string, m: Method = 'calculated'): Datum =>
    ({ v: b.v, end, m: b.parts.length === 1 ? (b.parts[0]!.p.derived ? 'derived' : 'reported') : m, s: [...new Set(b.parts.flatMap((y) => srcOf(y.p)))], note: b.note })
  const calc = (c: Calc, from: (Datum | undefined)[], end: string, note?: string): Datum =>
    c.value === null ? { v: null, why: c.reason } : { v: c.value, end, m: 'calculated', s: [...new Set(from.flatMap((d) => d?.s ?? []))], ...(note ? { note } : {}) }

  // Trimestres existentes nos filings
  const periodic = x.filings.filter((f) => /^10-[QK](\/A)?$/.test(f.form) && f.period)
  const ends = [...new Set(periodic.map((f) => f.period!))].sort().reverse().slice(0, HISTORY + 4)
  const conf = new Map<string, { c: 'alta' | 'média' | 'baixa'; why: string }>()

  const row = (end: string): QuarterRow => {
    const d: QuarterRow['d'] = {}
    const isMortgage = x.entry.category === 'mortgage'
    d.revenue = datum(flow(st, 'revenue', end), 'Receita total não encontrada no XBRL')

    if (isMortgage) d.noi = { v: null, why: 'Mortgage REIT não tem NOI: a receita vem de juros' }
    else {
      const n = pickNoi(noiCandidates(st, end), d.revenue.v)
      if ('fail' in n) d.noi = { v: null, why: n.fail }
      else { d.noi = fromBuilt(n.b, end); conf.set(end, { c: n.confidence, why: n.why }) }
    }

    d.netIncomeCommon = datum(flow(st, 'netIncomeCommon', end), 'Lucro aos acionistas ordinários não encontrado')
    d.depreciationRE = datum(flow(st, 'depreciation', end), 'Depreciação não encontrada')
    d.gainsRE = datum(flow(st, 'gains', end), 'Sem ganho de venda informado no período')
    d.impairmentRE = datum(flow(st, 'impairment', end), 'Sem impairment informado no período')
    d.interestExpense = datum(flow(st, 'interest', end), 'Despesa de juros não encontrada')
    d.ga = datum(flow(st, 'ga', end), 'Despesas corporativas não encontradas')

    // Ações e units
    const dil = flow(st, 'dilutedShares', end)
    const bas = flow(st, 'basicShares', end)
    const adj = (p: Picked | null) => (p ? splitFactor(p.facts[0]!.filed) : 1)
    d.dilutedShares = datum(dil, 'Média de ações diluídas não encontrada', adj(dil))
    const com = stock(st, 'commonShares', end)
    d.commonShares = datum(com, 'Ações em circulação não encontradas', adj(com))
    const opInc = flow(st, 'opIncome', end)
    if (opInc && bas && d.netIncomeCommon.v && bas.v > 0) {
      const eps = d.netIncomeCommon.v / bas.v
      const est = opInc.v / eps
      if (est > 0 && est < bas.v * 0.6) {
        d.opUnits = { v: est * adj(bas), end, m: 'calculated', s: [...srcOf(opInc), ...srcOf(bas)], note: 'Estimado: lucro atribuído às units dividido pelo lucro por ação' }
      }
    }
    d.opUnits ??= { v: null, why: 'Units da operating partnership não identificadas nos dados estruturados. Se existirem, o NAV por ação está superestimado' }
    const base = d.dilutedShares.v ?? d.commonShares.v
    if (base != null) {
      const op = d.opUnits.v ?? 0
      const included = dil && bas ? dil.v - bas.v > op * 0.6 / adj(bas) : false
      d.totalUnits = {
        v: included ? base : base + op, end, m: op && !included ? 'calculated' : (d.dilutedShares.v != null ? d.dilutedShares.m : d.commonShares.m),
        s: [...new Set([...(d.dilutedShares.s ?? d.commonShares.s ?? []), ...(op && !included ? d.opUnits.s ?? [] : [])])],
        note: op ? (included ? 'As units já estão na média diluída' : 'Média diluída mais units da operating partnership') : 'Média diluída. Units da operating partnership não identificadas',
      }
    } else d.totalUnits = { v: null, why: 'Número de ações não encontrado no XBRL' }

    // FFO
    const opIncome = d.totalUnits.v != null && d.dilutedShares.v != null && d.totalUnits.v > d.dilutedShares.v * 1.0001 ? opInc?.v ?? null : null
    const ffo = isMortgage ? { value: null, reason: 'Mortgage REIT reporta lucro distribuível, não FFO' } : computeFfo({
      netIncomeCommon: d.netIncomeCommon.v, depreciationRE: d.depreciationRE.v, gainsRE: d.gainsRE.v, impairmentRE: d.impairmentRE.v, opUnitsIncome: opIncome,
    })
    d.ffo = calc(ffo, [d.netIncomeCommon, d.depreciationRE, d.gainsRE, d.impairmentRE], end, 'Calculado na definição Nareit. Não inclui o ajuste pro rata de joint ventures')
    const denom = opIncome != null ? d.totalUnits.v : d.dilutedShares.v
    d.ffoPerShare = d.ffo.v != null && denom ? { ...d.ffo, v: d.ffo.v / denom, s: [...new Set([...(d.ffo.s ?? []), ...(d.totalUnits.s ?? [])])] } : { v: null, why: d.ffo.why ?? 'Número de ações indisponível' }
    d.coreFfoPerShare = { v: null, why: 'Core FFO só aparece no release de resultados e não foi lido com segurança' }

    const cap = flow(st, 'capexRecurring', end)
    d.recurringCapex = datum(cap, 'A companhia não separa capex recorrente nas demonstrações estruturadas')
    const sl = flow(st, 'straightLine', end)
    const affo = computeAffo({ ffo: d.ffo.v, recurringCapex: d.recurringCapex.v, straightLineRent: sl?.v ?? 0 })
    d.affo = calc(affo, [d.ffo, d.recurringCapex], end, 'Estimado: FFO menos melhorias, comissões e receita linear')
    d.affoPerShare = d.affo.v != null && denom ? { ...d.affo, v: d.affo.v / denom } : { v: null, why: d.affo.why ?? 'Número de ações indisponível' }

    const pl = flow(st, 'profitLoss', end)
    const tax = flow(st, 'tax', end)
    if (!isMortgage && pl && d.interestExpense.v != null && d.depreciationRE.v != null) {
      d.ebitdare = {
        v: pl.v + d.interestExpense.v + d.depreciationRE.v + (tax?.v ?? 0) - (d.gainsRE.v ?? 0) + (d.impairmentRE.v ?? 0), end, m: 'calculated',
        s: [...new Set([...srcOf(pl), ...(d.interestExpense.s ?? []), ...(d.depreciationRE.s ?? [])])], note: 'Lucro líquido mais juros, impostos, depreciação e impairment, menos ganhos de venda. Sem ajuste de joint ventures',
      }
    } else d.ebitdare = { v: null, why: isMortgage ? 'Não se aplica a mortgage REIT' : 'Faltam linhas para calcular o EBITDAre' }

    // Balanço
    const debt = buildDebt(st, end)
    d.debt = debt.ok ? fromBuilt(debt.b, end) : { v: null, why: debt.why }
    d.securedDebt = datum(stock(st, 'securedDebt', end), 'Dívida com garantia não informada em separado')
    d.unsecuredDebt = datum(stock(st, 'unsecuredDebt', end), 'Dívida sem garantia não informada em separado')
    d.cash = datum(stock(st, 'cash', end), 'Caixa não encontrado')
    d.netDebt = d.debt.v != null && d.cash.v != null
      ? { v: d.debt.v - d.cash.v, end, m: 'calculated', s: [...new Set([...(d.debt.s ?? []), ...(d.cash.s ?? [])])], note: 'Dívida pelo valor de livro menos caixa' }
      : { v: null, why: d.debt.why ?? d.cash.why }
    d.preferred = datum(stock(st, 'preferred', end), 'Sem ações preferenciais informadas')
    d.jvInvestments = datum(stock(st, 'jvInvestments', end), 'Sem participação em joint ventures informada')
    const dev = stock(st, 'development', end)
    const land = stock(st, 'landHeld', end)
    d.development = dev || land
      ? { v: (dev?.v ?? 0) + (land?.v ?? 0), end, m: dev && land ? 'calculated' : 'reported', s: [...(dev ? srcOf(dev) : []), ...(land ? srcOf(land) : [])], note: 'Pelo custo contábil' }
      : { v: null, why: 'Sem obras ou terrenos informados em separado' }
    d.otherAssets = datum(stock(st, 'receivables', end), 'Outros ativos não identificados com segurança')
    const pay = stock(st, 'payables', end)
    d.otherLiabilities = datum(pay, 'Outros passivos não identificados com segurança')
    d.jvInterests = datum(stock(st, 'minority', end), 'Sem minoritários informados')
    d.equityCommon = datum(stock(st, 'equity', end), 'Patrimônio líquido não encontrado')
    const div = flow(st, 'dividend', end)
    d.dividendPerShare = datum(div, 'Dividendo declarado não encontrado no XBRL', div ? 1 / adj(div) : 1)

    // Release de resultados: aceito só dentro da faixa do FFO calculado
    const rel = x.releases.find((r) => Math.abs(days(r.end, end)) <= 6)
    if (rel) {
      const relSrc = (concept: string) => [S.add({ kind: 'release', label: `Release de resultados ${quarterLabel(end)}`, concept, form: '8-K', accn: rel.accn, filed: rel.filed, url: rel.url, collectedAt: rel.collectedAt })]
      const ref = d.ffoPerShare.v
      const f = acceptRow(rel.metrics.ffoPerShare, ref, 0.8, 1.25)
      if (f) d.ffoPerShare = { v: f.nums[0]!, end, m: 'extracted', s: relSrc(f.label), note: `Reportado pela companhia. O cálculo pelas demonstrações dá ${ref!.toFixed(2).replace('.', ',')}` }
      const anchor = d.ffoPerShare.v
      const c = acceptRow(rel.metrics.coreFfoPerShare, anchor, 0.75, 1.5)
      if (c) d.coreFfoPerShare = { v: c.nums[0]!, end, m: 'extracted', s: relSrc(c.label), note: 'Definição da própria companhia' }
      const a = acceptRow(rel.metrics.affoPerShare, anchor, 0.4, 1.4)
      if (a) d.affoPerShare = { v: a.nums[0]!, end, m: 'extracted', s: relSrc(a.label), note: 'Definição da própria companhia' }
    }

    // Conferência manual tem a palavra final
    const cur = x.curated?.quarters[end]
    if (cur) for (const [k, c] of Object.entries(cur) as [QuarterField, { v: number; doc: string; where: string; note?: string }][]) {
      const doc = x.curated!.docs[c.doc]
      if (!doc) throw new Error(`${x.entry.ticker}: documento "${c.doc}" não existe no arquivo curado`)
      const prev = d[k]
      d[k] = { v: c.v, end, m: 'curated', s: [S.add({ kind: 'curated', concept: c.where, ...doc })], ...(c.note || prev?.v != null ? { note: c.note ?? undefined } : {}) }
      if (k === 'noi') conf.set(end, { c: 'alta', why: prev?.v != null ? `Conferido no documento da companhia. O cálculo automático dava ${((prev.v / c.v - 1) * 100).toFixed(1).replace('.', ',')}% de diferença` : 'Conferido no documento da companhia' })
    }
    if (cur && (cur.debt || cur.cash) && !cur.netDebt && d.debt.v != null && d.cash.v != null) {
      d.netDebt = { v: d.debt.v - d.cash.v, end, m: 'calculated', s: [...new Set([...(d.debt.s ?? []), ...(d.cash.s ?? [])])], note: 'Dívida menos caixa' }
    }
    if (cur && (cur.dilutedShares || cur.opUnits) && !cur.totalUnits && d.dilutedShares.v != null) {
      d.totalUnits = { v: d.dilutedShares.v + (d.opUnits.v ?? 0), end, m: 'calculated', s: [...new Set([...(d.dilutedShares.s ?? []), ...(d.opUnits.s ?? [])])], note: 'Média diluída mais units da operating partnership' }
    }
    return { end, label: quarterLabel(end), d }
  }

  const all = ends.map(row)
  // O trimestre corrente é o primeiro com receita ou lucro no XBRL (o companyfacts pode atrasar alguns dias)
  const from = all.findIndex((q) => q.d.revenue?.v != null || q.d.netIncomeCommon?.v != null)
  const qs = from < 0 ? all : all.slice(from)
  const q0 = qs[0]
  const none = (why: string): Datum => ({ v: null, why })
  const get = (k: QuarterField, i = 0): Datum => qs[i]?.d[k] ?? none(q0 ? 'Não disponível neste trimestre' : 'Nenhum 10-Q ou 10-K com dados estruturados')
  const sum4 = (k: QuarterField, i = 0): Datum => {
    const w = [0, 1, 2, 3].map((j) => get(k, i + j))
    const v = ltm(w.map((d) => d.v))
    if (v == null) return none('Falta pelo menos um dos últimos quatro trimestres')
    const m: Method = w.every((d) => d.m === 'extracted' || d.m === 'curated') ? 'extracted' : 'calculated'
    return { v, start: qs[i + 3]!.end, end: qs[i]!.end, m, s: [...new Set(w.flatMap((d) => d.s ?? []))], note: 'Soma dos últimos quatro trimestres' }
  }
  const mul = (d: Datum, k: number, note: string): Datum => (d.v == null ? d : { ...d, v: d.v * k, m: 'calculated', note })
  const comb = (c: Calc, from: Datum[], note?: string): Datum => calc(c, from, q0?.end ?? '', note)

  const noiQ = get('noi')
  const divQ = get('dividendPerShare')
  const div4 = [1, 2, 3].map((i) => get('dividendPerShare', i).v).filter((v): v is number => v != null)
  // Dividendo especial: se o último trimestre destoa dos anteriores, anualiza a mediana dos anteriores
  const med = div4.length ? [...div4].sort((a, b) => a - b)[Math.floor(div4.length / 2)]! : null
  const special = divQ.v != null && med != null && divQ.v > med * 1.35
  const dividendAnnual = divQ.v == null ? divQ : special
    ? { ...divQ, v: med! * 4, m: 'calculated' as const, note: 'Último trimestre parece ter dividendo especial. Anualizada a mediana dos trimestres anteriores' }
    : mul(divQ, 4, 'Dividendo do último trimestre anualizado')

  const quote: PriceQuote = 'series' in x.price
    ? { close: x.price.series.points.at(-1)?.c ?? null, prevClose: x.price.series.points.at(-2)?.c ?? null, date: x.price.series.points.at(-1)?.d ?? null, provider: x.price.label }
    : { close: null, prevClose: null, date: null, provider: null, why: x.price.why }
  if ('series' in x.price) S.add({ kind: 'price', label: `Preço de fechamento, ${x.price.label}`, url: x.price.series.sourceUrl, collectedAt: x.price.series.collectedAt })

  const ebitdaA = mul(get('ebitdare'), 4, 'Trimestre anualizado')
  const sec = get('securedDebt'), uns = get('unsecuredDebt')
  const curUnsPct = get('unsecuredDebt').m === 'curated' && get('debt').v ? ratio(uns.v, get('debt').v) : sec.v != null && uns.v != null ? ratio(uns.v, sec.v + uns.v) : { value: null, reason: 'A divisão entre dívida com e sem garantia não foi encontrada' }
  const units = get('totalUnits')
  const latest = periodic.find((f) => f.period === q0?.end)
  const c0 = q0 ? conf.get(q0.end) : undefined
  const pts = 'series' in x.price ? x.price.series.points : []

  return {
    ticker: x.entry.ticker, name: x.name, cik: String(cik), exchange: x.exchange, category: x.entry.category, sector: x.entry.sector, subsector: x.entry.subsector, capKey: x.entry.capKey,
    price: quote,
    quarterEnd: q0?.end ?? null, quarterLabel: q0?.label ?? null, filedAt: latest?.filed ?? null, updatedAt: x.now,
    noi: { quarterAnnualized: mul(noiQ, 4, `NOI do ${q0?.label} × 4`), ltm: sum4('noi') },
    netDebt: get('netDebt'), units,
    bridge: { jvInvestments: get('jvInvestments'), development: get('development'), otherAssets: get('otherAssets'), preferred: get('preferred'), jvInterests: get('jvInterests'), otherLiabilities: get('otherLiabilities') },
    bookPerShare: comb(ratio((get('equityCommon').v ?? NaN) - (get('preferred').v ?? 0) || null, get('dilutedShares').v ?? get('commonShares').v), [get('equityCommon'), get('dilutedShares')], 'Patrimônio dos acionistas ordinários por ação'),
    ffoPerShareQ: get('ffoPerShare'), ffoPerShareLtm: sum4('ffoPerShare'), coreFfoPerShareQ: get('coreFfoPerShare'), coreFfoPerShareLtm: sum4('coreFfoPerShare'), affoPerShareQ: get('affoPerShare'), affoPerShareLtm: sum4('affoPerShare'),
    dividendAnnual,
    noiGrowthYoY: comb(growth(noiQ.v, get('noi', 4).v), [noiQ, get('noi', 4)], 'NOI total do trimestre contra o mesmo trimestre do ano anterior. Inclui compras e vendas de imóveis'),
    sameStoreNoiGrowth: get('sameStoreNoiGrowth').v == null ? none('Só aparece no release ou no suplemento da companhia') : get('sameStoreNoiGrowth'),
    occupancy: get('occupancy').v == null ? none('Só aparece no release ou no suplemento da companhia') : get('occupancy'),
    leasingSpread: get('leasingSpread').v == null ? none('Só aparece no release ou no suplemento da companhia') : get('leasingSpread'),
    debtMaturityYears: get('debtMaturityYears').v == null ? none('Só aparece no release ou no suplemento da companhia') : get('debtMaturityYears'),
    netDebtToEbitdare: comb(ratio(get('netDebt').v, ebitdaA.v, ebitdaA.why), [get('netDebt'), ebitdaA], 'Dívida líquida sobre EBITDAre do trimestre anualizado'),
    interestCoverage: comb(ratio(get('ebitdare').v, get('interestExpense').v, get('interestExpense').why), [get('ebitdare'), get('interestExpense')], 'EBITDAre sobre despesa de juros do trimestre'),
    unsecuredPct: comb(curUnsPct, [sec, uns], 'Dívida sem garantia sobre dívida total'),
    ffoGrowthYoY: comb(growth(get('ffoPerShare').v, get('ffoPerShare', 4).v), [get('ffoPerShare'), get('ffoPerShare', 4)], 'FFO por ação contra o mesmo trimestre do ano anterior'),
    noiConfidence: noiQ.v == null ? null : c0?.c ?? null, noiConfidenceWhy: noiQ.v == null ? null : c0?.why ?? null,
    sources: S.list,
    quarters: qs.slice(0, HISTORY).reverse(),
    priceHistory: weekly(pts),
    dividends: 'series' in x.price ? x.price.series.dividends : [],
    filings: x.filings.filter((f) => /^10-[QK]/.test(f.form) || (f.form === '8-K' && f.items.includes('2.02'))).slice(0, 12).map(({ form, filed, period, accn, url }) => ({ form, filed, period, accn, url })),
    ...(x.curated?.notes ? { curated: x.curated.notes } : {}),
  }
}

/** Um fechamento por semana basta para o gráfico e mantém o arquivo leve. */
export function weekly(points: { d: string; c: number }[]) {
  const by = new Map<number, { d: string; c: number }>()
  for (const p of points) by.set(Math.floor((Date.parse(p.d) / 864e5 + 3) / 7), { d: p.d, c: Math.round(p.c * 100) / 100 })
  return [...by.values()]
}

/** Resumo para a lista: sem histórico, com as fontes usadas pelos números do resumo. */
export function summarize(d: ReitDetail) {
  const { quarters: _q, priceHistory: _p, dividends: _d, filings: _f, curated: _c, ...s } = d
  const slim = JSON.parse(JSON.stringify(s)) as typeof s
  // As fontes completas ficam no arquivo de cada REIT; na lista bastam período, método e motivo
  slim.sources = []
  const strip = (o: unknown): void => {
    if (!o || typeof o !== 'object') return
    if ('s' in o && Array.isArray((o as Datum).s)) delete (o as Datum).s
    Object.values(o).forEach(strip)
  }
  strip(slim)
  return slim
}
