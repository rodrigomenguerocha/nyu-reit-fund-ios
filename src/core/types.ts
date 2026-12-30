/**
 * Contrato de dados entre ingestão, cálculo e interface.
 * Todo número exibido é um Datum: valor, período de referência, método e origem.
 */

/** Resultado de cálculo. Quando não dá para calcular, value é null e reason diz por quê. */
export interface Calc {
  value: number | null
  reason?: string
}

export const ok = (value: number): Calc => ({ value })
export const na = (reason: string): Calc => ({ value: null, reason })

/** Como o número foi obtido. */
export type Method =
  | 'reported' // lido direto do filing (XBRL)
  | 'derived' // diferença entre períodos do próprio filing (ex.: 4T = ano menos 9 meses)
  | 'calculated' // combinação de linhas contábeis (ex.: NOI, FFO)
  | 'extracted' // lido automaticamente do release de resultados
  | 'curated' // conferido manualmente no documento original
  | 'market' // fonte de preços

export interface SourceRef {
  id: number
  kind: 'xbrl' | 'release' | 'price' | 'curated'
  /** Nome legível: "10-Q do 3T26", "Release de resultados 3T26" */
  label: string
  /** Conceito XBRL ou linha do documento */
  concept?: string
  form?: string
  accn?: string
  filed?: string
  url?: string
  /** Quando o pipeline coletou o dado */
  collectedAt: string
}

export interface Datum {
  v: number | null
  start?: string
  end?: string
  m?: Method
  /** ids em ReitDetail.sources */
  s?: number[]
  /** Observação sobre composição ou limite do número */
  note?: string
  /** Motivo da ausência quando v é null */
  why?: string
}

export const QUARTER_FIELDS = [
  'revenue', 'propertyExpenses', 'noi', 'netIncomeCommon', 'depreciationRE', 'gainsRE', 'impairmentRE',
  'ffo', 'ffoPerShare', 'coreFfoPerShare', 'affo', 'affoPerShare',
  'recurringCapex', 'interestExpense', 'ga', 'ebitdare', 'dividendPerShare',
  'debt', 'unsecuredDebt', 'securedDebt', 'cash', 'netDebt', 'preferred', 'jvInterests',
  'jvInvestments', 'development', 'otherAssets', 'otherLiabilities', 'equityCommon',
  'dilutedShares', 'commonShares', 'opUnits', 'totalUnits',
  'sameStoreNoiGrowth', 'occupancy', 'leasingSpread', 'debtMaturityYears',
] as const
export type QuarterField = (typeof QUARTER_FIELDS)[number]

export interface QuarterRow {
  /** Fim do trimestre, AAAA-MM-DD */
  end: string
  /** Rótulo civil: "3T26" */
  label: string
  d: Partial<Record<QuarterField, Datum>>
}

export type Category = 'equity' | 'mortgage'

export interface PriceQuote {
  close: number | null
  prevClose: number | null
  date: string | null
  provider: string | null
  why?: string
}

export interface NoiSet {
  quarterAnnualized: Datum
  ltm: Datum
}

/** Linhas do balanço que entram ou não na conta de NAV. */
export interface BridgeItems {
  jvInvestments: Datum
  development: Datum
  otherAssets: Datum
  preferred: Datum
  jvInterests: Datum
  otherLiabilities: Datum
}

export type Confidence = 'alta' | 'média' | 'baixa'

export interface ReitSummary {
  ticker: string
  name: string
  cik: string
  exchange: string
  category: Category
  sector: string
  subsector: string
  /** chave em CAP_RATE_GUIDE */
  capKey: string
  price: PriceQuote
  quarterEnd: string | null
  quarterLabel: string | null
  filedAt: string | null
  updatedAt: string
  noi: NoiSet
  netDebt: Datum
  units: Datum
  bridge: BridgeItems
  bookPerShare: Datum
  ffoPerShareQ: Datum
  ffoPerShareLtm: Datum
  coreFfoPerShareQ: Datum
  coreFfoPerShareLtm: Datum
  affoPerShareQ: Datum
  affoPerShareLtm: Datum
  dividendAnnual: Datum
  noiGrowthYoY: Datum
  sameStoreNoiGrowth: Datum
  occupancy: Datum
  leasingSpread: Datum
  debtMaturityYears: Datum
  netDebtToEbitdare: Datum
  interestCoverage: Datum
  unsecuredPct: Datum
  ffoGrowthYoY: Datum
  noiConfidence: Confidence | null
  noiConfidenceWhy: string | null
  sources: SourceRef[]
}

export interface PricePoint { d: string; c: number }
export interface DividendPoint { d: string; v: number }

export interface ReitDetail extends ReitSummary {
  quarters: QuarterRow[]
  priceHistory: PricePoint[]
  dividends: DividendPoint[]
  filings: { form: string; filed: string; period: string | null; accn: string; url: string }[]
  curated?: CuratedNotes
}

export interface CuratedNotes {
  strengths: CuratedPoint[]
  weaknesses: CuratedPoint[]
  risks: CuratedPoint[]
  /** Orações em inglês para a defesa oral. cheap sustenta desconto, rich sustenta prêmio. */
  pitch: { short: string; cheap: string; rich: string; risk: string }
}
export interface CuratedPoint { text: string; source?: string; url?: string }

export interface DataIndex {
  generatedAt: string
  dataset: 'real' | 'example'
  priceProvider: string | null
  reits: ReitSummary[]
  /** Empresas do universo que ficaram de fora e o motivo */
  excluded: { ticker: string; name: string; why: string }[]
}
