import type { FactStore, Picked } from './xbrl.ts'

/** Conceitos XBRL por linha, em ordem de preferência. Ajustar aqui quando uma empresa usar outro nome. */
export const TAGS = {
  revenue: ['Revenues', 'RealEstateRevenueNet', 'OperatingLeasesIncomeStatementLeaseRevenue', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'OperatingLeaseLeaseIncome', 'SalesRevenueNet'],
  profitLoss: ['ProfitLoss', 'NetIncomeLoss'],
  netIncomeCommon: ['NetIncomeLossAvailableToCommonStockholdersBasic', 'NetIncomeLoss'],
  interest: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestExpenseOperating', 'InterestAndDebtExpense', 'InterestExpenseLongTermDebt'],
  depreciation: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'CostDepreciationAmortizationAndDepletion', 'DepreciationAndAmortizationExcludingNuclearDecommissioning'],
  ga: ['GeneralAndAdministrativeExpense', 'SellingGeneralAndAdministrativeExpense'],
  impairment: ['ImpairmentOfRealEstate', 'RealEstateInvestmentPropertyImpairmentLoss', 'AssetImpairmentCharges', 'ImpairmentOfLongLivedAssetsHeldForUse'],
  gains: ['GainLossOnSaleOfProperties', 'GainsLossesOnSalesOfInvestmentRealEstate', 'GainLossOnSaleOfPropertiesBeforeApplicableIncomeTaxes', 'GainLossOnSaleOfPropertyPlantEquipment', 'GainLossOnDispositionOfAssets1', 'GainLossOnDispositionOfAssets', 'GainLossOnDispositionOfRealEstateDiscontinuedOperations'],
  equityIncome: ['IncomeLossFromEquityMethodInvestments', 'IncomeLossFromEquityMethodInvestmentsNetOfDividendsOrDistributions'],
  extinguishment: ['GainsLossesOnExtinguishmentOfDebt', 'GainsLossesOnExtinguishmentOfDebtBeforeWriteOffOfDeferredDebtIssuanceCost'],
  interestIncome: ['InvestmentIncomeInterest', 'InvestmentIncomeInterestAndDividend', 'InterestAndOtherIncome', 'OtherNonoperatingIncomeExpense', 'NonoperatingIncomeExpense'],
  tax: ['IncomeTaxExpenseBenefit'],
  operatingIncome: ['OperatingIncomeLoss'],
  propertyExpenseTotal: ['CostOfRealEstateRevenue', 'DirectCostsOfLeasedAndRentedPropertyOrEquipment', 'RealEstateOperatingExpenses', 'CostOfRevenue', 'OperatingCostsAndExpenses'],
  propertyTax: ['RealEstateTaxExpense', 'RealEstateTaxesAndInsurance'],
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'Cash', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
  debtTotal: ['DebtLongtermAndShorttermCombinedAmount', 'DebtInstrumentCarryingAmount', 'LongTermDebt', 'NotesPayable', 'NotesAndLoansPayable'],
  securedDebt: ['SecuredDebt', 'MortgageLoansOnRealEstate', 'LoansPayableToBank'],
  unsecuredDebt: ['UnsecuredDebt', 'SeniorNotes', 'UnsecuredLongTermDebt'],
  lineOfCredit: ['LineOfCredit', 'LongTermLineOfCredit', 'LinesOfCreditFairValueDisclosure'],
  loans: ['LoansPayable', 'OtherLoansPayable'],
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
  opIncome: ['MinorityInterestInNetIncomeLossOperatingPartnerships'],
  capexRecurring: ['PaymentsForCapitalImprovements', 'PaymentsForLeasingCosts', 'PaymentsForTenantImprovements'],
  straightLine: ['StraightLineRent', 'StraightLineRentAdjustments'],
} as const satisfies Record<string, readonly string[]>

export type Line = keyof typeof TAGS

export interface Built { v: number; parts: { p: Picked; sign: 1 | -1 }[]; note: string }
export type Attempt = { ok: true; b: Built } | { ok: false; why: string }

export const flow = (s: FactStore, line: Line, end: string) => s.firstQuarter([...TAGS[line]], end)
export const stock = (s: FactStore, line: Line, end: string) => s.firstInstant([...TAGS[line]], end)

const compose = (note: string, items: ([Picked | null, 1 | -1])[]): Built => {
  const parts = items.flatMap(([p, sign]) => (p ? [{ p, sign }] : []))
  return { v: parts.reduce((t, x) => t + x.sign * x.p.v, 0), parts, note }
}

/**
 * NOI não é métrica GAAP e não vem no XBRL. São três caminhos independentes; o valor só é aceito
 * se ficar em faixa plausível, e a confiança depende de os caminhos concordarem.
 */
export function noiCandidates(s: FactStore, end: string): { path: 'direto' | 'operacional' | 'reconciliação'; b: Built }[] {
  const rev = flow(s, 'revenue', end)
  const out: { path: 'direto' | 'operacional' | 'reconciliação'; b: Built }[] = []
  const f = (l: Line) => flow(s, l, end)

  const pex = f('propertyExpenseTotal')
  if (rev && pex) {
    const tax = f('propertyTax')
    out.push({ path: 'direto', b: compose('Receita total menos despesas operacionais e impostos dos imóveis', [[rev, 1], [pex, -1], [tax, -1]]) })
  }
  const op = f('operatingIncome')
  const dep = f('depreciation')
  if (op && dep) {
    out.push({ path: 'operacional', b: compose('Resultado operacional mais depreciação, despesas corporativas e impairment', [[op, 1], [dep, 1], [f('ga'), 1], [f('impairment'), 1]]) })
  }
  const ni = f('profitLoss')
  const int = f('interest')
  if (ni && dep && int) {
    out.push({
      path: 'reconciliação',
      b: compose('Lucro líquido mais juros, depreciação, despesas corporativas, impairment e impostos, menos ganhos de venda, equivalência e receita financeira', [
        [ni, 1], [int, 1], [dep, 1], [f('ga'), 1], [f('impairment'), 1], [f('tax'), 1], [f('gains'), -1], [f('equityIncome'), -1], [f('extinguishment'), -1], [f('interestIncome'), -1],
      ]),
    })
  }
  return out
}

export interface NoiPick { b: Built; confidence: 'alta' | 'média' | 'baixa'; why: string }

/** Escolhe o NOI por concordância entre caminhos. */
export function pickNoi(c: ReturnType<typeof noiCandidates>, revenue: number | null): NoiPick | { fail: string } {
  if (!revenue || revenue <= 0) return { fail: 'Receita total não encontrada nas demonstrações estruturadas da SEC' }
  const plausible = c.filter((x) => x.b.v / revenue > 0.12 && x.b.v / revenue < 1.02)
  if (!plausible.length) return { fail: c.length ? 'As linhas contábeis disponíveis levam a uma margem de NOI implausível' : 'Faltam linhas de despesa para calcular o NOI' }
  const agree = (a: number, b: number) => Math.abs(a / b - 1)
  let best: { a: (typeof plausible)[number]; b: (typeof plausible)[number]; gap: number } | null = null
  for (let i = 0; i < plausible.length; i++) for (let j = i + 1; j < plausible.length; j++) {
    const gap = agree(plausible[i]!.b.v, plausible[j]!.b.v)
    if (!best || gap < best.gap) best = { a: plausible[i]!, b: plausible[j]!, gap }
  }
  const order = { direto: 0, 'reconciliação': 1, operacional: 2 }
  if (best && best.gap <= 0.1) {
    const pick = order[best.a.path] <= order[best.b.path] ? best.a : best.b
    const pct = (best.gap * 100).toFixed(1).replace('.', ',')
    return { b: pick.b, confidence: best.gap <= 0.04 ? 'alta' : 'média', why: `Dois cálculos independentes (${best.a.path} e ${best.b.path}) diferem em ${pct}%` }
  }
  const pick = [...plausible].sort((a, b) => order[a.path] - order[b.path])[0]!
  return { b: pick.b, confidence: 'baixa', why: plausible.length > 1 ? 'Os caminhos de cálculo não concordam entre si. Confira no filing' : `Só um caminho de cálculo disponível (${pick.path})` }
}

/** Dívida total: usa o total informado; senão soma garantida, sem garantia, linha de crédito e empréstimos. */
export function buildDebt(s: FactStore, end: string): Attempt {
  const total = stock(s, 'debtTotal', end)
  const parts = compose('Soma de dívida garantida, sem garantia, linha de crédito e empréstimos', [
    [stock(s, 'securedDebt', end), 1], [stock(s, 'unsecuredDebt', end), 1], [stock(s, 'lineOfCredit', end), 1], [stock(s, 'loans', end), 1],
  ])
  if (total && total.v >= parts.v * 0.98) return { ok: true, b: compose('Dívida total pelo valor de livro', [[total, 1]]) }
  if (parts.parts.length) return { ok: true, b: parts }
  if (total) return { ok: true, b: compose('Dívida total pelo valor de livro', [[total, 1]]) }
  return { ok: false, why: 'Dívida total não encontrada nas demonstrações estruturadas da SEC' }
}
