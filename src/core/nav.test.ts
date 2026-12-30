import { describe, expect, it } from 'vitest'
import { capRateLadder, computeNav, impliedCapRate, navPerShareDelta, premiumToNav, propertyValue, sensitivity, type NavInputs } from './nav.ts'
import { ok } from './types.ts'

// Conta feita à mão: NOI 100 / 5% = 2.000; - 600 dívida + 50 ativos - 150 passivos = 1.300; / 100 = 13,00
const base: NavInputs = { noi: 100, capRate: 0.05, netDebt: 600, otherAssets: 50, otherLiabilities: 150, units: 100 }

describe('NAV', () => {
  it('segue a fórmula conferida à mão', () => {
    const r = computeNav(base)
    expect(r.propertyValue.value).toBeCloseTo(2000, 8)
    expect(r.nav.value).toBeCloseTo(1300, 8)
    expect(r.navPerShare.value).toBeCloseTo(13, 8)
  })
  it('dívida líquida negativa (caixa líquido) aumenta o NAV', () => {
    expect(computeNav({ ...base, netDebt: -200 }).navPerShare.value).toBeCloseTo(21, 8)
  })
  it('dívida líquida zero é diferente de ausente', () => {
    expect(computeNav({ ...base, netDebt: 0 }).navPerShare.value).toBeCloseTo(19, 8)
    const r = computeNav({ ...base, netDebt: null })
    expect(r.navPerShare.value).toBeNull()
    expect(r.navPerShare.reason).toMatch(/Dívida/)
    expect(r.propertyValue.value).toBeCloseTo(2000, 8)
  })
  it('NOI ausente, zero ou negativo não vira número', () => {
    for (const noi of [null, 0, -10, NaN]) {
      const r = computeNav({ ...base, noi })
      expect(r.navPerShare.value).toBeNull()
      expect(r.navPerShare.reason).toBeTruthy()
    }
  })
  it('zero ações não gera infinito', () => {
    const r = computeNav({ ...base, units: 0 })
    expect(r.nav.value).toBeCloseTo(1300, 8)
    expect(r.navPerShare).toEqual({ value: null, reason: 'Número de ações igual a zero' })
    expect(computeNav({ ...base, units: null }).navPerShare.value).toBeNull()
  })
  it('cap rate zero ou negativo é recusado', () => {
    expect(propertyValue(100, 0).value).toBeNull()
    expect(propertyValue(100, -0.05).value).toBeNull()
  })
})

describe('prêmio e desconto', () => {
  it('desconto é negativo e prêmio é positivo', () => {
    expect(premiumToNav(10.4, ok(13)).value).toBeCloseTo(-0.2, 8)
    expect(premiumToNav(15.6, ok(13)).value).toBeCloseTo(0.2, 8)
  })
  it('NAV negativo e preço ausente voltam indisponíveis', () => {
    expect(premiumToNav(10, ok(-5)).value).toBeNull()
    expect(premiumToNav(10, ok(0)).value).toBeNull()
    expect(premiumToNav(null, ok(13)).reason).toBe('Preço indisponível')
  })
})

describe('cap rate implícito', () => {
  const inp = { noi: 100, price: 10, units: 100, netDebt: 600, otherAssets: 50, otherLiabilities: 150 }
  it('segue a conta reversa feita à mão', () => {
    // 10 × 100 + 600 + 150 - 50 = 1.700; 100 / 1.700 = 5,882%
    expect(impliedCapRate(inp).value).toBeCloseTo(100 / 1700, 10)
  })
  it('é o inverso exato do NAV: no cap implícito, NAV por ação = preço', () => {
    const cap = impliedCapRate(inp).value!
    expect(computeNav({ ...base, capRate: cap }).navPerShare.value).toBeCloseTo(10, 8)
  })
  it('funciona com caixa líquido', () => {
    expect(impliedCapRate({ ...inp, netDebt: -300 }).value).toBeCloseTo(100 / 800, 10)
  })
  it('entradas ausentes ou inválidas voltam com motivo', () => {
    expect(impliedCapRate({ ...inp, noi: null }).reason).toBe('NOI indisponível')
    expect(impliedCapRate({ ...inp, price: null }).reason).toBe('Preço indisponível')
    expect(impliedCapRate({ ...inp, units: 0 }).reason).toBe('Número de ações igual a zero')
    expect(impliedCapRate({ ...inp, netDebt: -5000 }).value).toBeNull()
  })
})

describe('sensibilidade', () => {
  it('monta degraus de 25 bps sem erro de ponto flutuante', () => {
    expect(capRateLadder(0.05, 0.0025, 2)).toEqual([0.045, 0.0475, 0.05, 0.0525, 0.055])
  })
  it('descarta cap rate zero ou negativo', () => {
    expect(capRateLadder(0.005, 0.0025, 4).every((c) => c > 0)).toBe(true)
  })
  it('NAV cai quando o cap rate sobe, e só uma linha é a base', () => {
    const rows = sensitivity(base, 10, capRateLadder(0.05))
    const navs = rows.map((r) => r.navPerShare.value!)
    expect([...navs].sort((a, b) => b - a)).toEqual(navs)
    expect(rows.filter((r) => r.isBase)).toHaveLength(1)
    expect(rows.find((r) => r.isBase)!.premium.value).toBeCloseTo(10 / 13 - 1, 8)
  })
  it('sem NOI, todas as linhas ficam indisponíveis e nenhuma quebra', () => {
    expect(sensitivity({ ...base, noi: null }, 10, capRateLadder(0.05)).every((r) => r.navPerShare.value === null)).toBe(true)
  })
  it('mede o efeito de 25 bps em dólares por ação', () => {
    // 100/0,0525 = 1.904,76 → (1.904,76 - 2.000) / 100 = -0,952
    expect(navPerShareDelta(base, 25).value).toBeCloseTo((100 / 0.0525 - 2000) / 100, 8)
  })
})
