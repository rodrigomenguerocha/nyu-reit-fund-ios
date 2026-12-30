import { na, ok, type Calc } from './types.ts'

/**
 * Entradas de NAV em dólares (não em milhares) e cap rate em fração (0,065 = 6,5%).
 * null significa "não disponível", e é diferente de zero.
 */
export interface NavInputs {
  noi: number | null
  capRate: number
  netDebt: number | null
  otherAssets: number
  otherLiabilities: number
  /** Ações diluídas mais units da operating partnership */
  units: number | null
}

export interface NavResult {
  propertyValue: Calc
  nav: Calc
  navPerShare: Calc
}

const finite = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n)

/** Valor dos imóveis = NOI anualizado / cap rate */
export function propertyValue(noi: number | null, capRate: number): Calc {
  if (!finite(noi)) return na('NOI indisponível')
  if (!finite(capRate) || capRate <= 0) return na('Cap rate precisa ser maior que zero')
  if (noi <= 0) return na('NOI zero ou negativo: capitalizar não faz sentido')
  return ok(noi / capRate)
}

/** NAV = imóveis - dívida líquida + outros ativos - outros passivos; por ação, dividido por ações e units. */
export function computeNav(i: NavInputs): NavResult {
  const pv = propertyValue(i.noi, i.capRate)
  if (pv.value === null) return { propertyValue: pv, nav: pv, navPerShare: pv }
  if (!finite(i.netDebt)) {
    const r = na('Dívida líquida indisponível')
    return { propertyValue: pv, nav: r, navPerShare: r }
  }
  const nav = ok(pv.value - i.netDebt + i.otherAssets - i.otherLiabilities)
  return { propertyValue: pv, nav, navPerShare: perShare(nav, i.units) }
}

export function perShare(total: Calc, units: number | null): Calc {
  if (total.value === null) return total
  if (!finite(units)) return na('Número de ações indisponível')
  if (units <= 0) return na('Número de ações igual a zero')
  return ok(total.value / units)
}

/**
 * Prêmio (positivo) ou desconto (negativo) do preço sobre o NAV: preço / NAV - 1.
 * Com NAV zero ou negativo a razão perde sentido e volta indisponível.
 */
export function premiumToNav(price: number | null, navPerShare: Calc): Calc {
  if (!finite(price)) return na('Preço indisponível')
  if (navPerShare.value === null) return navPerShare
  if (navPerShare.value <= 0) return na('NAV zero ou negativo nesta premissa')
  return ok(price / navPerShare.value - 1)
}

export interface ImpliedCapInputs {
  noi: number | null
  price: number | null
  units: number | null
  netDebt: number | null
  otherAssets: number
  otherLiabilities: number
}

/** Valor que o mercado atribui aos imóveis = equity + dívida líquida + outros passivos - outros ativos */
export function impliedPropertyValue(i: Omit<ImpliedCapInputs, 'noi'>): Calc {
  if (!finite(i.price)) return na('Preço indisponível')
  if (!finite(i.units)) return na('Número de ações indisponível')
  if (i.units <= 0) return na('Número de ações igual a zero')
  if (!finite(i.netDebt)) return na('Dívida líquida indisponível')
  const v = i.price * i.units + i.netDebt + i.otherLiabilities - i.otherAssets
  return v > 0 ? ok(v) : na('Valor implícito dos imóveis é zero ou negativo')
}

/** Conta reversa: o cap rate que faz o NAV por ação igualar o preço. */
export function impliedCapRate(i: ImpliedCapInputs): Calc {
  if (!finite(i.noi)) return na('NOI indisponível')
  if (i.noi <= 0) return na('NOI zero ou negativo')
  const v = impliedPropertyValue(i)
  return v.value === null ? v : ok(i.noi / v.value)
}

export interface SensitivityRow {
  capRate: number
  navPerShare: Calc
  premium: Calc
  isBase: boolean
}

/** Faixa de cap rates ao redor da premissa. step e capRate em fração. */
export function capRateLadder(center: number, step = 0.0025, each = 4): number[] {
  const out: number[] = []
  for (let k = -each; k <= each; k++) {
    const c = Math.round((center + k * step) * 1e6) / 1e6
    if (c > 0) out.push(c)
  }
  return out
}

export function sensitivity(i: NavInputs, price: number | null, caps: number[]): SensitivityRow[] {
  return caps.map((capRate) => {
    const { navPerShare } = computeNav({ ...i, capRate })
    return {
      capRate,
      navPerShare,
      premium: premiumToNav(price, navPerShare),
      isBase: Math.abs(capRate - i.capRate) < 1e-9,
    }
  })
}

/** Quanto o NAV por ação muda, em dólares, se o cap rate subir `bps`. */
export function navPerShareDelta(i: NavInputs, bps: number): Calc {
  const a = computeNav(i).navPerShare
  const b = computeNav({ ...i, capRate: i.capRate + bps / 1e4 }).navPerShare
  if (a.value === null) return a
  if (b.value === null) return b
  return ok(b.value - a.value)
}
