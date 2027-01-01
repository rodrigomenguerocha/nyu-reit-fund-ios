import type { Confidence } from '../src/core/types.ts'
import type { FactStore, Picked } from './xbrl.ts'

export type NoiPath = 'reported' | 'direct' | 'operating' | 'reconciliation'

/** XBRL concepts for each line, in order of preference. Edit here when a company uses another name. */
export const TAGS = {
  revenue: ['Revenues', 'RealEstateRevenueNet', 'SalesRevenueNet'],
  revenuePart: ['OperatingLeasesIncomeStatementLeaseRevenue', 'OperatingLeaseLeaseIncome', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenueFromContractWithCustomerIncludingAssessedTax'],
  noiReported: ['GrossProfit'],
  profitLoss: ['ProfitLoss', 'NetIncomeLoss'],
  netIncomeCommon: ['NetIncomeLossAvailableToCommonStockholdersBasic', 'NetIncomeLoss'],
  interest: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestExpenseBorrowings', 'InterestExpenseOperating', 'InterestAndDebtExpense', 'InterestExpenseLongTermDebt'],
  depreciation: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'CostDepreciationAmortizationAndDepletion', 'DepreciationAndAmortizationExcludingNuclearDecommissioning', 'CostOfGoodsAndServicesSoldDepreciationAndAmortization', 'OtherDepreciationAndAmortization', 'Depreciation'],
  ga: ['GeneralAndAdministrativeExpense', 'SellingGeneralAndAdministrativeExpense', 'OtherGeneralAndAdministrativeExpense'],
  impairment: ['ImpairmentOfRealEstate', 'RealEstateInvestmentPropertyImpairmentLoss', 'AssetImpairmentCharges', 'ImpairmentOfLongLivedAssetsHeldForUse'],
  gains: ['GainLossOnSaleOfProperties', 'GainsLossesOnSalesOfInvestmentRealEstate', 'GainLossOnSaleOfPropertiesBeforeApplicableIncomeTaxes', 'GainLossOnSaleOfPropertyPlantEquipment', 'GainLossOnDispositionOfAssets', 'GainLossOnDispositionOfAssets1', 'GainLossOnDispositionOfRealEstateDiscontinuedOperations'],
  equityIncome: ['IncomeLossFromEquityMethodInvestments', 'IncomeLossFromEquityMethodInvestmentsNetOfDividendsOrDistributions'],
  extinguishment: ['GainsLossesOnExtinguishmentOfDebt', 'GainsLossesOnExtinguishmentOfDebtBeforeWriteOffOfDeferredDebtIssuanceCost'],
  interestIncome: ['InvestmentIncomeInterest', 'InvestmentIncomeInterestAndDividend', 'InterestAndOtherIncome'],
  tax: ['IncomeTaxExpenseBenefit'],
  operatingIncome: ['OperatingIncomeLoss'],
  propertyExpenseTotal: ['CostOfRealEstateRevenue', 'DirectCostsOfLeasedAndRentedPropertyOrEquipment', 'RealEstateOperatingExpenses', 'CostOfOtherPropertyOperatingExpense', 'CostOfGoodsAndServicesSold', 'CostOfGoodsAndServiceExcludingDepreciationDepletionAndAmortization', 'CostOfRevenue', 'OperatingCostsAndExpenses'],
  propertyTax: ['RealEstateTaxExpense', 'RealEstateTaxesAndInsurance'],
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'Cash', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
  debtTotal: ['DebtLongtermAndShorttermCombinedAmount', 'DebtInstrumentCarryingAmount', 'LongTermDebt', 'DebtAndCapitalLeaseObligations', 'NotesPayable', 'NotesAndLoansPayable'],
  debtNoncurrent: ['LongTermDebtAndCapitalLeaseObligations', 'LongTermDebtNoncurrent'],
  debtCurrent: ['LongTermDebtAndCapitalLeaseObligationsCurrent', 'LongTermDebtCurrent', 'DebtCurrent'],
  securedDebt: ['SecuredDebt', 'SecuredLongTermDebt'],
  unsecuredDebt: ['UnsecuredDebt', 'UnsecuredLongTermDebt'],
  seniorNotes: ['SeniorNotes', 'SeniorLongTermNotes'],
  liabilities: ['Liabilities'],
  lineOfCredit: ['LineOfCredit', 'LongTermLineOfCredit', 'LinesOfCreditFairValueDisclosure'],
  loans: ['LoansPayable', 'LoansPayableToBank', 'OtherNotesPayable', 'OtherLoansPayable'],
  commercialPaper: ['CommercialPaper'],
  preferred: ['PreferredStockValue', 'PreferredStockValueOutstanding', 'PreferredStockLiquidationPreferenceValue', 'PreferredStockIncludingAdditionalPaidInCapitalNetOfDiscount'],
  minority: ['MinorityInterest', 'StockholdersEquityAttributableToNoncontrollingInterest'],
  opMinority: ['MinorityInterestInOperatingPartnerships', 'RedeemableNoncontrollingInterestEquityCarryingAmount', 'RedeemableNoncontrollingInterestEquityCommonCarryingAmount'],
  jvInvestments: ['EquityMethodInvestments', 'RealEstateInvestmentsJointVentures', 'InvestmentsInAffiliatesSubsidiariesAssociatesAndJointVentures', 'EquityMethodInvestmentAggregateCost'],
  development: ['DevelopmentInProcess', 'RealEstateInvestmentPropertyUnderDevelopment', 'InventoryRealEstateConstructionInProcess', 'ConstructionInProgressGross', 'RealEstateInvestmentPropertyProjectsUnderDevelopment'],
  landHeld: ['LandAvailableForDevelopment', 'InventoryRealEstateLandAndLandDevelopmentCosts'],
  receivables: ['AccountsReceivableNet', 'AccountsReceivableNetCurrent', 'ReceivablesNetCurrent', 'AccountsAndOtherReceivablesNetCurrentAndNoncurrent', 'PrepaidExpenseAndOtherAssets', 'PrepaidExpenseAndOtherAssetsCurrent'],
  payables: ['AccountsPayableAndAccruedLiabilitiesCurrentAndNoncurrent', 'AccountsPayableAccruedLiabilitiesAndOtherLiabilitiesCurrentAndNoncurrent', 'AccountsPayableAndOtherAccruedLiabilities', 'AccountsPayableAndAccruedLiabilitiesCurrent', 'AccountsPayableAndOtherLiabilities'],
  otherLiabilities: ['OtherLiabilities', 'DividendsPayableCurrentAndNoncurrent'],
  equity: ['StockholdersEquity'],
  dilutedShares: ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted'],
  basicShares: ['WeightedAverageNumberOfSharesOutstandingBasic', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted'],
  commonShares: ['CommonStockSharesOutstanding', 'dei:EntityCommonStockSharesOutstanding', 'CommonStockSharesIssued'],
  dividend: ['CommonStockDividendsPerShareDeclared', 'CommonStockDividendsPerShareCashPaid'],
  opIncome: ['MinorityInterestInNetIncomeLossOperatingPartnerships', 'NoncontrollingInterestInNetIncomeLossOperatingPartnershipsRedeemable', 'NoncontrollingInterestInNetIncomeLossOperatingPartnershipsNonredeemable'],
  opUnits: ['WeightedAverageLimitedPartnershipUnitsOutstanding', 'LimitedPartnersCapitalAccountUnitsOutstanding'],
  capexImprovements: ['PaymentsForCapitalImprovements', 'PaymentsForTenantImprovements'],
  capexLeasing: ['PaymentsForLeasingCosts'],
  straightLine: ['StraightLineRent', 'StraightLineRentAdjustments'],
} as const satisfies Record<string, readonly string[]>

export type Line = keyof typeof TAGS

export interface Built { v: number; parts: { p: Picked; sign: 1 | -1 }[]; note: string }
export type Attempt = { ok: true; b: Built } | { ok: false; why: string }

export const flow = (s: FactStore, line: Line, end: string) => s.firstQuarter([...TAGS[line]], end)
/**
 * Real estate depreciation. Some companies tag the main line only in the cash flow statement and use a
 * quarterly tag for office equipment. If the quarterly value is a fraction of the derived one, it is the wrong line.
 */
export function depreciationFor(s: FactStore, end: string): Picked | null {
  const direct = flow(s, 'depreciation', end)
  const main = s.quarter('DepreciationDepletionAndAmortization', end) ?? s.quarter('DepreciationAndAmortization', end)
  return direct && main && direct.v > 0 && main.v > direct.v * 2 ? main : direct
}
export const stock = (s: FactStore, line: Line, end: string) => s.firstInstant([...TAGS[line]], end)

/**
 * Some companies break a balance sheet line out once a year, in the 10-K. Its figure stands until the next one.
 * A line that used to come every quarter and stopped is another matter: the projects may be finished and already in
 * NOI, so it is not carried.
 */
export function yearlyStock(s: FactStore, line: Line, end: string, filings: { form: string; period: string | null }[]): { p: Picked | null; held?: string; stopped?: string } {
  const own = stock(s, line, end)
  const ends = (form: string, from: string, to: string) => [...new Set(filings.filter((f) => f.form.startsWith(form) && f.period && f.period > from && f.period < to).map((f) => f.period!))].sort()
  const back = (d: string) => new Date(Date.parse(d) - 300 * 864e5).toISOString().slice(0, 10)
  const fy = ends('10-K', back(end), end).at(-1)
  const year = fy ? stock(s, line, fy) : null
  if (!fy || !year || year.v <= 0) return { p: own }
  // In a 10-Q the same tag can name something much smaller, such as the lots bought that quarter
  const same = (e: string, of: number) => (stock(s, line, e)?.v ?? 0) > of / 3
  const before = ends('10-Q', back(fy), fy), after = ends('10-Q', fy, end)
  if (same(end, year.v) || after.some((e) => same(e, year.v)) || before.filter((e) => same(e, year.v)).length > 1) return own ? { p: own } : { p: null, stopped: [fy, ...after].filter((e) => stock(s, line, e)).at(-1)! }
  if (own) {
    // Two annual figures in a row have to tower over the quarterly ones before one of them is replaced
    const prior = ends('10-K', back(before[0] ?? fy), before[0] ?? fy).at(-1), old = prior ? stock(s, line, prior) : null
    if (!old || before.length < 2 || before.some((e) => same(e, old.v))) return { p: own }
  }
  return { p: year, held: fy }
}

const compose = (note: string, items: ([Picked | null, 1 | -1])[]): Built => {
  const parts = items.flatMap(([p, sign]) => (p ? [{ p, sign }] : []))
  return { v: parts.reduce((t, x) => t + x.sign * x.p.v, 0), parts, note }
}

/** Total revenue, or the largest revenue line when the company does not report a total. */
export function revenueFor(s: FactStore, end: string): Picked | null {
  const total = flow(s, 'revenue', end)
  const parts = TAGS.revenuePart.map((t) => s.quarter(t, end)).filter((p): p is Picked => p !== null).sort((a, b) => b.v - a.v)
  return total && total.v >= (parts[0]?.v ?? 0) * 0.98 ? total : parts[0] ?? total
}

/**
 * NOI is not a GAAP measure, so most companies do not tag it. There are four independent paths to it.
 * A value is only accepted inside a plausible range, and confidence depends on whether two paths agree.
 */
export function noiCandidates(s: FactStore, end: string): { path: NoiPath; b: Built }[] {
  const rev = revenueFor(s, end)
  const out: { path: NoiPath; b: Built }[] = []
  const f = (l: Line) => flow(s, l, end)
  const add = (path: NoiPath, note: string, items: ([Picked | null, 1 | -1])[]) => out.push({ path, b: compose(note, items) })

  const rep = f('noiReported')
  if (rep) add('reported', 'Property revenue minus property expenses, as tagged by the company', [[rep, 1]])

  const tax = f('propertyTax')
  for (const t of TAGS.propertyExpenseTotal) {
    const pex = s.quarter(t, end)
    if (!rev || !pex) continue
    // Some companies include property taxes in the expense line and some do not. Agreement with another path decides.
    if (tax) add('direct', 'Total revenue minus property operating expenses and property taxes', [[rev, 1], [pex, -1], [tax, -1]])
    add('direct', 'Total revenue minus property operating expenses', [[rev, 1], [pex, -1]])
  }
  const op = f('operatingIncome')
  const dep = depreciationFor(s, end)
  const gains = f('gains')
  if (op && dep) {
    const base: ([Picked | null, 1 | -1])[] = [[op, 1], [dep, 1], [f('ga'), 1], [f('impairment'), 1]]
    add('operating', 'Operating income plus depreciation, corporate overhead and impairment', base)
    if (gains?.v) add('operating', 'Operating income plus depreciation, corporate overhead and impairment, minus gains on sale', [...base, [gains, -1]])
  }
  const ni = f('profitLoss')
  const int = f('interest')
  if (ni && dep && int) {
    add('reconciliation', 'Net income plus interest, depreciation, corporate overhead, impairment and taxes, minus gains on sale, joint venture income and interest income', [
      [ni, 1], [int, 1], [dep, 1], [f('ga'), 1], [f('impairment'), 1], [f('tax'), 1], [gains, -1], [f('equityIncome'), -1], [f('extinguishment'), -1], [f('interestIncome'), -1],
    ])
  }
  return out
}

/** Same key in two quarters means the same accounting lines were read the same way. */
export const noiKey = (c: { path: NoiPath; b: Built }) => (c.path === 'direct' ? `direct:${c.b.parts.map((x) => x.sign + x.p.concept).join()}` : `${c.path}:${c.b.note}`)

export interface NoiPick { path: NoiPath; b: Built; confidence: Confidence; why: string }

/** Picks NOI by agreement between different paths. */
export function pickNoi(c: ReturnType<typeof noiCandidates>, revenue: number | null): NoiPick | { fail: string } {
  if (!revenue || revenue <= 0) return { fail: 'Total revenue not found in the structured SEC data' }
  const plausible = c.filter((x) => x.b.v / revenue > 0.12 && x.b.v / revenue < 1.02)
  if (!plausible.length) return { fail: c.length ? 'The accounting lines available give an implausible NOI margin' : 'Expense lines needed to calculate NOI are missing' }
  const order: Record<NoiPath, number> = { reported: 0, direct: 1, reconciliation: 2, operating: 3 }
  let best: { a: (typeof plausible)[number]; b: (typeof plausible)[number]; gap: number } | null = null
  for (let i = 0; i < plausible.length; i++) for (let j = i + 1; j < plausible.length; j++) {
    const a = plausible[i]!, b = plausible[j]!
    if (a.path === b.path) continue
    const gap = Math.abs(a.b.v / b.b.v - 1)
    if (!best || gap < best.gap) best = { a, b, gap }
  }
  if (best && best.gap <= 0.1) {
    const pick = order[best.a.path] <= order[best.b.path] ? best.a : best.b
    return { path: pick.path, b: pick.b, confidence: best.gap <= 0.04 ? 'high' : 'medium', why: `Two independent calculations (${best.a.path} and ${best.b.path}) differ by ${(best.gap * 100).toFixed(1)}%` }
  }
  const pick = [...plausible].sort((a, b) => order[a.path] - order[b.path])[0]!
  const paths = new Set(plausible.map((x) => x.path)).size
  return { path: pick.path, b: pick.b, confidence: 'low', why: paths > 1 ? 'The calculation paths do not agree. Check the filing' : `Only one calculation path is available (${pick.path})` }
}

/**
 * Total debt. Companies split it in many ways, so every reading is tested against total liabilities and
 * interest expense. A debt that the interest bill contradicts is not shown.
 */
export function buildDebt(s: FactStore, end: string): Attempt {
  const get = (l: Line) => stock(s, l, end)
  const liab = get('liabilities')
  const interest = flow(s, 'interest', end)
  const rate = (v: number) => (interest && v > 0 ? (interest.v * 4) / v : null)
  const ok = (b: Built) => b.v > 0 && (!liab || b.v <= liab.v * 1.0) && (rate(b.v) === null || (rate(b.v)! > 0.012 && rate(b.v)! < 0.095))

  const uns = get('unsecuredDebt'), sen = get('seniorNotes')
  const rest: ([Picked | null, 1 | -1])[] = [[get('securedDebt'), 1], [get('lineOfCredit'), 1], [get('loans'), 1], [get('commercialPaper'), 1]]
  const sums = [
    compose('Secured debt plus unsecured debt, senior notes, credit lines and loans', [...rest, [uns, 1], [sen, 1]]),
    compose('Secured debt plus unsecured debt, credit lines and loans', [...rest, [uns ?? sen, 1]]),
    compose('Secured plus unsecured debt', [[get('securedDebt'), 1], [uns ?? sen, 1]]),
  ].filter((b) => b.parts.length > 1)
  const nc = get('debtNoncurrent')
  const totals = [
    ...TAGS.debtTotal.flatMap((t) => { const p = s.instant(t, end); return p ? [compose('Total debt at book value', [[p, 1]])] : [] }),
    ...(nc ? [compose('Long-term debt plus the portion due within a year', [[nc, 1], [get('debtCurrent'), 1]])] : []),
  ]
  const all = [...totals, ...sums]
  const lines = [...TAGS.securedDebt, ...TAGS.unsecuredDebt, ...TAGS.seniorNotes, ...TAGS.lineOfCredit, ...TAGS.debtTotal].map((t) => s.instant(t, end)).filter((p): p is Picked => p !== null)
  // Every debt line tagged at zero and almost no interest: the company has no debt
  if (lines.length && lines.every((p) => p.v === 0) && liab && (interest?.v ?? 0) * 4 < liab.v * 0.005) return { ok: true, b: compose('The company reports no debt', [[lines[0]!, 1]]) }
  if (!all.length) {
    const single = compose('Total debt at book value', [[get('securedDebt') ?? uns ?? sen ?? get('lineOfCredit') ?? get('loans'), 1]])
    if (single.parts.length && ok(single) && (!liab || single.v > liab.v * 0.6)) return { ok: true, b: single }
    return { ok: false, why: 'Total debt not found in the structured SEC data' }
  }
  const good = all.filter(ok)
  if (!good.length) return { ok: false, why: 'The debt lines in the structured data do not reconcile with interest expense, so the total is not shown' }
  // Two readings that match confirm each other. Otherwise the fullest one that passes the tests wins.
  const match = good.find((a) => good.some((b) => b !== a && b.parts.length !== a.parts.length && Math.abs(a.v / b.v - 1) < 0.02))
  const fullest = [...good].sort((a, b) => b.v - a.v)[0]!
  const pick = match && match.v >= fullest.v * 0.9 ? match : fullest
  if (liab && pick.v < liab.v * 0.45 && (rate(pick.v) ?? 0) > 0.065) return { ok: false, why: 'The debt lines in the structured data cover only part of the total' }
  return { ok: true, b: pick }
}
