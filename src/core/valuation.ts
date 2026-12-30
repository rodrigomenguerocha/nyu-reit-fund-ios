import { guideFor } from './assumptions.ts'
import { computeNav, impliedCapRate, premiumToNav, type NavInputs } from './nav.ts'
import { dividendYield, priceMultiple } from './ffo.ts'
import { na, type BridgeItems, type Calc, type Datum, type ReitSummary } from './types.ts'

export type NoiBasis = 'quarter' | 'ltm' | 'custom'

export const BRIDGE_KEYS = ['jvInvestments', 'development', 'otherAssets', 'preferred', 'jvInterests', 'otherLiabilities'] as const
export type BridgeKey = (typeof BRIDGE_KEYS)[number]

export const BRIDGE_META: Record<BridgeKey, { label: string; sign: 1 | -1; help: string }> = {
  jvInvestments: { label: 'Participação em joint ventures', sign: 1, help: 'Pelo valor de livro, porque o NOI dessas participações não está no NOI consolidado.' },
  development: { label: 'Obras em andamento e terrenos', sign: 1, help: 'Pelo custo contábil. Ainda não geram NOI, então ficariam de fora da capitalização.' },
  otherAssets: { label: 'Outros ativos tangíveis', sign: 1, help: 'Recebíveis e similares informados no balanço. Exclui intangíveis de locação.' },
  preferred: { label: 'Ações preferenciais', sign: -1, help: 'Têm prioridade sobre o acionista ordinário.' },
  jvInterests: { label: 'Minoritários em joint ventures consolidadas', sign: -1, help: 'Parte do NOI consolidado que pertence a sócios.' },
  otherLiabilities: { label: 'Outros passivos', sign: -1, help: 'Contas a pagar e obrigações operacionais. Exclui intangíveis de locação.' },
}

export interface Assumptions {
  capRate: number
  basis: NoiBasis
  customNoi: number | null
  include: Record<BridgeKey, boolean>
}

export const DEFAULT_INCLUDE: Record<BridgeKey, boolean> = {
  jvInvestments: true, development: true, otherAssets: true, preferred: true, jvInterests: true, otherLiabilities: true,
}

export function selectNoi(r: Pick<ReitSummary, 'noi'>, a: Pick<Assumptions, 'basis' | 'customNoi'>): Datum {
  if (a.basis === 'custom') {
    return a.customNoi != null ? { v: a.customNoi, note: 'NOI anual informado por você' } : { v: null, why: 'Digite um NOI anual' }
  }
  return a.basis === 'quarter' ? r.noi.quarterAnnualized : r.noi.ltm
}

export function bridgeTotals(b: BridgeItems, include: Record<BridgeKey, boolean>) {
  let assets = 0
  let liabilities = 0
  for (const k of BRIDGE_KEYS) {
    if (!include[k]) continue
    const v = b[k].v ?? 0
    if (BRIDGE_META[k].sign === 1) assets += v
    else liabilities += v
  }
  return { assets, liabilities }
}

export interface Valuation {
  applicable: boolean
  noi: Datum
  inputs: NavInputs
  propertyValue: Calc
  nav: Calc
  navPerShare: Calc
  premium: Calc
  impliedCap: Calc
  marketCap: Calc
  enterpriseValue: Calc
  pFfo: Calc
  pCoreFfo: Calc
  pAffo: Calc
  dividendYield: Calc
  /** Preço / valor patrimonial, a régua dos mortgage REITs */
  priceToBook: Calc
}

/** Junta tudo: recebe um REIT e as premissas do usuário, devolve a avaliação completa. */
export function valueReit(r: ReitSummary, a: Assumptions): Valuation {
  const price = r.price.close
  const applicable = r.category === 'equity' && guideFor(r.capKey).fit !== 'não se aplica'
  const noi = applicable ? selectNoi(r, a) : { v: null, why: 'Mortgage REIT: a carteira é de crédito, não de imóveis' }
  const { assets, liabilities } = bridgeTotals(r.bridge, a.include)
  const inputs: NavInputs = {
    noi: noi.v, capRate: a.capRate, netDebt: r.netDebt.v, otherAssets: assets, otherLiabilities: liabilities, units: r.units.v,
  }
  const skip = na('Mortgage REIT: a carteira é de crédito, não de imóveis')
  const n = applicable ? computeNav(inputs) : { propertyValue: skip, nav: skip, navPerShare: skip }
  const withWhy = (c: Calc): Calc => (c.value === null && c.reason === 'NOI indisponível' && noi.why ? na(noi.why) : c)

  const marketCap: Calc = price == null ? na(r.price.why ?? 'Preço indisponível') : r.units.v == null ? na(r.units.why ?? 'Número de ações indisponível') : { value: price * r.units.v }
  const senior = (r.bridge.preferred.v ?? 0) + (r.bridge.jvInterests.v ?? 0)
  const enterpriseValue: Calc = marketCap.value === null ? marketCap : r.netDebt.v == null ? na(r.netDebt.why ?? 'Dívida líquida indisponível') : { value: marketCap.value + r.netDebt.v + senior }

  return {
    applicable,
    noi,
    inputs,
    propertyValue: withWhy(n.propertyValue),
    nav: withWhy(n.nav),
    navPerShare: withWhy(n.navPerShare),
    premium: withWhy(premiumToNav(price, n.navPerShare)),
    impliedCap: applicable ? withWhy(impliedCapRate({ noi: noi.v, price, units: r.units.v, netDebt: r.netDebt.v, otherAssets: assets, otherLiabilities: liabilities })) : skip,
    marketCap,
    enterpriseValue,
    pFfo: priceMultiple(price, r.ffoPerShareLtm.v, 'FFO'),
    pCoreFfo: priceMultiple(price, r.coreFfoPerShareLtm.v, 'Core FFO'),
    pAffo: priceMultiple(price, r.affoPerShareLtm.v, 'AFFO'),
    dividendYield: dividendYield(r.dividendAnnual.v, price),
    priceToBook: priceMultiple(price, r.bookPerShare.v, 'Valor patrimonial'),
  }
}
