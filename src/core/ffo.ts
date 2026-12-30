import { na, ok, type Calc } from './types.ts'

/**
 * FFO na definição Nareit, com o que é possível obter das demonstrações:
 * lucro aos acionistas ordinários + depreciação imobiliária + impairment imobiliário
 * - ganhos com venda de imóveis + parcela das units da OP (quando o denominador inclui units).
 */
export interface FfoInputs {
  netIncomeCommon: number | null
  depreciationRE: number | null
  /** Ganho positivo, perda negativa */
  gainsRE?: number | null
  impairmentRE?: number | null
  /** Parcela do lucro atribuída às units da OP */
  opUnitsIncome?: number | null
  /** Ajuste pro rata de joint ventures, quando conhecido */
  jvAdjustment?: number | null
}

export function computeFfo(i: FfoInputs): Calc {
  if (i.netIncomeCommon == null) return na('Lucro líquido aos acionistas indisponível')
  if (i.depreciationRE == null) return na('Depreciação imobiliária indisponível')
  return ok(
    i.netIncomeCommon + i.depreciationRE - (i.gainsRE ?? 0) + (i.impairmentRE ?? 0) + (i.opUnitsIncome ?? 0) + (i.jvAdjustment ?? 0),
  )
}

/** AFFO estimado = FFO - capex recorrente, tenant improvements e leasing commissions - receita linear não caixa. */
export interface AffoInputs {
  ffo: number | null
  recurringCapex: number | null
  straightLineRent?: number | null
}

export function computeAffo(i: AffoInputs): Calc {
  if (i.ffo == null) return na('FFO indisponível')
  if (i.recurringCapex == null) return na('A companhia não separa capex recorrente nas demonstrações estruturadas')
  return ok(i.ffo - Math.abs(i.recurringCapex) - (i.straightLineRent ?? 0))
}

export function amountPerShare(total: number | null, shares: number | null, what = 'Valor'): Calc {
  if (total == null) return na(`${what} indisponível`)
  if (shares == null) return na('Número de ações indisponível')
  if (shares <= 0) return na('Número de ações igual a zero')
  return ok(total / shares)
}

/** Múltiplo de preço sobre uma métrica anual por ação. Métrica negativa não gera múltiplo. */
export function priceMultiple(price: number | null, annualPerShare: number | null, metric = 'FFO'): Calc {
  if (price == null) return na('Preço indisponível')
  if (annualPerShare == null) return na(`${metric} por ação indisponível`)
  if (annualPerShare <= 0) return na(`${metric} por ação zero ou negativo`)
  return ok(price / annualPerShare)
}

export function payoutRatio(dividendAnnual: number | null, annualPerShare: number | null, metric = 'FFO'): Calc {
  if (dividendAnnual == null) return na('Dividendo indisponível')
  if (annualPerShare == null) return na(`${metric} por ação indisponível`)
  if (annualPerShare <= 0) return na(`${metric} por ação zero ou negativo`)
  return ok(dividendAnnual / annualPerShare)
}

export function dividendYield(dividendAnnual: number | null, price: number | null): Calc {
  if (dividendAnnual == null) return na('Dividendo indisponível')
  if (price == null || price <= 0) return na('Preço indisponível')
  return ok(dividendAnnual / price)
}

/** Crescimento percentual. Base zero ou negativa não gera percentual com sentido. */
export function growth(now: number | null, before: number | null): Calc {
  if (now == null || before == null) return na('Falta um dos dois períodos')
  if (before <= 0) return na('Base de comparação zero ou negativa')
  return ok(now / before - 1)
}

export function ratio(num: number | null, den: number | null, whyDen = 'Denominador indisponível'): Calc {
  if (num == null) return na('Numerador indisponível')
  if (den == null) return na(whyDen)
  if (den <= 0) return na('Denominador zero ou negativo')
  return ok(num / den)
}
