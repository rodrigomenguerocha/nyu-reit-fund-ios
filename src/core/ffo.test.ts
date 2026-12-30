import { describe, expect, it } from 'vitest'
import { amountPerShare, computeAffo, computeFfo, dividendYield, growth, payoutRatio, priceMultiple, ratio } from './ffo.ts'

describe('FFO', () => {
  it('soma depreciação e impairment, subtrai ganho de venda', () => {
    // 50 + 120 - 30 + 10 + 2 = 152
    expect(computeFfo({ netIncomeCommon: 50, depreciationRE: 120, gainsRE: 30, impairmentRE: 10, opUnitsIncome: 2 }).value).toBe(152)
  })
  it('perda na venda (ganho negativo) volta para o FFO', () => {
    expect(computeFfo({ netIncomeCommon: 50, depreciationRE: 120, gainsRE: -30 }).value).toBe(200)
  })
  it('prejuízo contábil ainda pode gerar FFO positivo', () => {
    expect(computeFfo({ netIncomeCommon: -40, depreciationRE: 120 }).value).toBe(80)
  })
  it('sem lucro ou sem depreciação, não estima', () => {
    expect(computeFfo({ netIncomeCommon: null, depreciationRE: 120 }).value).toBeNull()
    expect(computeFfo({ netIncomeCommon: 50, depreciationRE: null }).reason).toMatch(/Depreciação/)
  })
})

describe('AFFO', () => {
  it('desconta capex recorrente e receita linear', () => {
    expect(computeAffo({ ffo: 152, recurringCapex: 40, straightLineRent: 5 }).value).toBe(107)
  })
  it('aceita capex informado como saída de caixa negativa', () => {
    expect(computeAffo({ ffo: 152, recurringCapex: -40 }).value).toBe(112)
  })
  it('sem capex recorrente, fica indisponível em vez de repetir o FFO', () => {
    expect(computeAffo({ ffo: 152, recurringCapex: null }).value).toBeNull()
  })
})

describe('por ação e múltiplos', () => {
  it('divide e protege contra zero ações', () => {
    expect(amountPerShare(152, 100).value).toBeCloseTo(1.52, 10)
    expect(amountPerShare(152, 0).reason).toBe('Número de ações igual a zero')
    expect(amountPerShare(null, 100, 'FFO').reason).toBe('FFO indisponível')
  })
  it('P/FFO, P/Core FFO e P/AFFO', () => {
    expect(priceMultiple(30, 2, 'FFO').value).toBe(15)
    expect(priceMultiple(30, 1.5, 'AFFO').value).toBe(20)
    expect(priceMultiple(30, -1, 'Core FFO').reason).toBe('Core FFO por ação zero ou negativo')
    expect(priceMultiple(30, 0).value).toBeNull()
    expect(priceMultiple(null, 2).value).toBeNull()
  })
  it('dividend yield e payout', () => {
    expect(dividendYield(1.2, 30).value).toBeCloseTo(0.04, 10)
    expect(dividendYield(0, 30).value).toBe(0)
    expect(dividendYield(1.2, 0).value).toBeNull()
    expect(payoutRatio(1.2, 2).value).toBeCloseTo(0.6, 10)
    expect(payoutRatio(1.2, -2).value).toBeNull()
  })
  it('crescimento e razões recusam base inválida', () => {
    expect(growth(110, 100).value).toBeCloseTo(0.1, 10)
    expect(growth(10, -5).value).toBeNull()
    expect(growth(null, 5).value).toBeNull()
    expect(ratio(600, 100).value).toBe(6)
    expect(ratio(600, 0).value).toBeNull()
    expect(ratio(-600, 100).value).toBe(-6)
  })
})
