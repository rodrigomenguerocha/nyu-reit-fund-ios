/**
 * Data contract shared by ingestion, calculation and interface.
 * Every number on screen is a Datum: value, reference period, method and source.
 */

/** Calculation result. When it cannot be computed, value is null and reason says why. */
export interface Calc {
  value: number | null
  reason?: string
}

export const ok = (value: number): Calc => ({ value })
export const na = (reason: string): Calc => ({ value: null, reason })

/** How the number was obtained. */
export type Method =
  | 'reported' // read straight from the filing (XBRL)
  | 'derived' // difference between periods in the filings (e.g. Q4 = full year minus nine months)
  | 'calculated' // combination of accounting lines (e.g. NOI, FFO)
  | 'extracted' // read automatically from the earnings release
  | 'curated' // checked by hand against the original document
  | 'market' // price source

export interface SourceRef {
  id: number
  kind: 'xbrl' | 'release' | 'price' | 'curated'
  /** Readable name: "3Q26 10-Q", "3Q26 earnings release" */
  label: string
  /** XBRL concept or line in the document */
  concept?: string
  form?: string
  accn?: string
  filed?: string
  url?: string
  /** When the pipeline collected it */
  collectedAt: string
}

export interface Datum {
  v: number | null
  start?: string
  end?: string
  m?: Method
  /** ids in ReitDetail.sources */
  s?: number[]
  /** What the number includes, or its limits */
  note?: string
  /** Why it is missing, when v is null */
  why?: string
  /** Day of an older figure inside this one, for a line the company publishes once a year */
  held?: string
  /** Why a quarterly NOI looks out of line with the quarters around it */
  odd?: string
}

export const QUARTER_FIELDS = [
  'revenue', 'propertyExpenses', 'noi', 'netIncomeCommon', 'depreciationRE', 'gainsRE', 'impairmentRE',
  'ffo', 'ffoPerShare', 'coreFfoPerShare', 'affo', 'affoPerShare',
  'recurringCapex', 'interestExpense', 'ga', 'ebitdare', 'dividendPerShare',
  'debt', 'unsecuredDebt', 'securedDebt', 'cash', 'netDebt', 'preferred', 'jvInterests',
  'jvInvestments', 'development', 'otherAssets', 'otherLiabilities', 'equityCommon',
  'dilutedShares', 'commonShares', 'opUnits', 'totalUnits',
  'sameStoreNoiGrowth', 'occupancy', 'leasingSpread', 'debtMaturityYears', 'netDebtToEbitdare',
] as const
export type QuarterField = (typeof QUARTER_FIELDS)[number]

export interface QuarterRow {
  /** Quarter end, YYYY-MM-DD */
  end: string
  /** Calendar label: "3Q26" */
  label: string
  /** Day the 10-Q or 10-K came out */
  filed?: string
  d: Partial<Record<QuarterField, Datum>>
}

export type Category = 'equity' | 'mortgage'

export interface PriceQuote {
  close: number | null
  prevClose: number | null
  date: string | null
  provider: string | null
  why?: string
  /** The rest of that trading day, when the source gives it */
  day?: { open: number; high: number; low: number; volume: number }
  /** No close for more than a week while the others kept trading: bought, delisted or renamed */
  stopped?: true
}

export interface NoiSet {
  quarterAnnualized: Datum
  ltm: Datum
}

/** Balance sheet lines that can be switched in and out of NAV. */
export interface BridgeItems {
  jvInvestments: Datum
  development: Datum
  otherAssets: Datum
  preferred: Datum
  jvInterests: Datum
  otherLiabilities: Datum
}

export type Confidence = 'high' | 'medium' | 'low'

export interface ReitSummary {
  ticker: string
  name: string
  cik: string
  exchange: string
  category: Category
  sector: string
  subsector: string
  /** key in CAP_RATE_GUIDE */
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
  /** Who owns what is not clear enough in the tagged data to trust per-share figures. null = no issue found */
  structureIssue: string | null
  /** Joint ventures bring in income, but nothing says what the stakes are worth, so the implied cap rate comes out too low */
  jvUntagged?: true
  sources: SourceRef[]
  /** About three months of closes, thinned out, for the small chart in the list */
  spark?: number[]
}

export interface PricePoint { d: string; c: number }
/** perYear is how many times a year it is paid, when the source says so */
export interface DividendPoint { d: string; v: number; perYear?: number }

export interface ReitDetail extends ReitSummary {
  quarters: QuarterRow[]
  priceHistory: PricePoint[]
  dividends: DividendPoint[]
  filings: { form: string; filed: string; period: string | null; accn: string; url: string }[]
  curated?: CuratedNotes
  assets?: AssetList
}

/** What the company owns, one row per property or per region, copied from its own documents (data/assets). */
export interface AssetList {
  level: 'property' | 'region'
  asOf: string
  /** Quarter the NOI belongs to, as in 3Q26 */
  period: string
  /** NOI of the whole company in the same quarter and on the same basis */
  noiTotal: number | null
  /** NOI is the published percentage times the total, because the company gives no dollar amount */
  noiCalculated?: boolean
  docs: { label: string; where: string; url: string }[]
  note: string
  rows: AssetRow[]
}
export interface AssetRow {
  name: string
  type: string
  location: string
  size: number | null
  unit: 'sq ft' | 'homes'
  owned: number | null
  occupied: number | null
  noi: number | null
  /** Share of the company's NOI, as published */
  noiShare: number | null
  noiWhy?: string
}

export interface CuratedNotes {
  strengths: CuratedPoint[]
  weaknesses: CuratedPoint[]
  risks: CuratedPoint[]
  /** Clauses for the oral pitch. cheap supports a discount, rich supports a premium. */
  pitch: { followUp?: string; short: string; cheap: string; rich: string; risk: string }
  /** Deals and prices that anchor the cap rate */
  evidence?: MarketEvidence[]
  /** Why the starting cap rate is where it is */
  capNote?: string
  /** A cost the reported NOI leaves out, in dollars a quarter, that is worth testing against the thesis */
  stress?: { noiQuarter: number; text: string; source: string; url: string }
  /** Portfolio size, to turn property value into a price per foot or per apartment */
  size?: { count: number; unit: string; source: string; url: string }
  /** Gaps specific to this company */
  gaps?: { id: string; title: string; text: string; effect: 'inflates' | 'understates' | 'unclear' }[]
}
export interface CuratedPoint { text: string; source?: string; url?: string }
export interface MarketEvidence { label: string; detail: string; cap?: number; basis?: string; source: string; url: string }

export interface DataIndex {
  generatedAt: string
  dataset: 'real' | 'example'
  priceProvider: string | null
  reits: ReitSummary[]
  /** Companies left out, and why */
  excluded: { ticker: string; name: string; why: string }[]
}
