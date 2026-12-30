import { fmtMult, fmtPct, fmtPctAbs } from './format.ts'
import type { ReitSummary } from './types.ts'
import type { Valuation } from './valuation.ts'

export interface Point { text: string; weight: number }

/**
 * Leitura curta dos dois lados, montada só com números que existem para o REIT.
 * Regras explícitas: nenhuma frase aparece sem o dado que a sustenta.
 */
export function bullBear(r: ReitSummary, v: Valuation): { bull: Point[]; bear: Point[] } {
  const bull: Point[] = []
  const bear: Point[] = []
  const cap = fmtPct(v.inputs.capRate, 2)
  const p = v.premium.value
  if (p !== null) {
    if (p <= -0.05) bull.push({ text: `A ação custa ${fmtPctAbs(p)} menos que o NAV a um cap rate de ${cap}.`, weight: 3 + Math.abs(p) * 5 })
    if (p >= 0.05) bear.push({ text: `A ação custa ${fmtPctAbs(p)} mais que o NAV a um cap rate de ${cap}. O preço já conta com crescimento ou com um cap rate menor.`, weight: 3 + p * 5 })
  }
  if (v.priceToBook.value !== null && r.category === 'mortgage') {
    const b = v.priceToBook.value
    if (b < 0.95) bull.push({ text: `Negocia a ${fmtMult(b, 2)} do valor patrimonial.`, weight: 4 })
    if (b < 0.8) bear.push({ text: 'Um desconto desse tamanho sobre o patrimônio costuma indicar que o mercado espera perdas de crédito.', weight: 3 })
    if (b > 1.05) bear.push({ text: `Negocia a ${fmtMult(b, 2)} do valor patrimonial, com prêmio sobre a carteira.`, weight: 3 })
  }
  const ss = r.sameStoreNoiGrowth.v
  const g = ss ?? r.noiGrowthYoY.v
  if (g !== null) {
    const what = ss !== null ? 'NOI nas mesmas propriedades' : 'NOI total'
    if (g >= 0.03) bull.push({ text: `${what} cresceu ${fmtPct(g)} em doze meses${ss === null ? ', contando compras e vendas' : ''}.`, weight: 2.5 })
    if (g < 0) bear.push({ text: `${what} caiu ${fmtPctAbs(g)} em doze meses${ss === null ? ', contando compras e vendas' : ''}.`, weight: 2.8 })
    else if (g < 0.015) bear.push({ text: `${what} cresceu só ${fmtPct(g)} em doze meses, abaixo de uma inflação típica.`, weight: 1.6 })
  }
  const lev = r.netDebtToEbitdare.v
  if (lev !== null && r.category === 'equity') {
    if (lev > 0 && lev <= 5.5) bull.push({ text: `Dívida líquida de ${fmtMult(lev)} o EBITDAre, abaixo do habitual no setor imobiliário.`, weight: 2.2 })
    if (lev <= 0) bull.push({ text: 'Tem mais caixa que dívida.', weight: 2.6 })
    if (lev >= 7.5) bear.push({ text: `Dívida líquida de ${fmtMult(lev)} o EBITDAre. O NAV por ação reage mais a cada mudança de cap rate.`, weight: 2.6 })
  }
  const cov = r.interestCoverage.v
  if (cov !== null && r.category === 'equity') {
    if (cov >= 4.5) bull.push({ text: `O EBITDAre cobre os juros ${fmtMult(cov)}.`, weight: 1.6 })
    if (cov < 2.5 && cov > 0) bear.push({ text: `O EBITDAre cobre os juros só ${fmtMult(cov)}. Refinanciar a taxas atuais pesa.`, weight: 2.4 })
  }
  const pay = r.dividendAnnual.v !== null && r.ffoPerShareLtm.v ? r.dividendAnnual.v / r.ffoPerShareLtm.v : null
  if (pay !== null && r.ffoPerShareLtm.v! > 0) {
    if (pay > 0 && pay <= 0.7) bull.push({ text: `Distribui ${fmtPct(pay, 0)} do FFO e retém o resto para obras e dívida.`, weight: 1.5 })
    if (pay > 0.95) bear.push({ text: `O dividendo consome ${fmtPct(pay, 0)} do FFO, antes do capex recorrente.`, weight: 2.5 })
  }
  const fg = r.ffoGrowthYoY.v
  if (fg !== null) {
    if (fg >= 0.04) bull.push({ text: `FFO por ação subiu ${fmtPct(fg)} contra o mesmo trimestre do ano anterior.`, weight: 2 })
    if (fg <= -0.03) bear.push({ text: `FFO por ação caiu ${fmtPctAbs(fg)} contra o mesmo trimestre do ano anterior.`, weight: 2.3 })
  }
  const occ = r.occupancy.v
  if (occ !== null) {
    if (occ >= 0.95) bull.push({ text: `Ocupação de ${fmtPct(occ)}.`, weight: 1.3 })
    if (occ < 0.88) bear.push({ text: `Ocupação de ${fmtPct(occ)}, com espaço vago para preencher.`, weight: 1.8 })
  }
  const top = (x: Point[]) => x.sort((a, b) => b.weight - a.weight).slice(0, 3)
  return { bull: top(bull), bear: top(bear) }
}

/** Uma frase de veredito, que sempre carrega a premissa de cap rate. */
export function verdict(v: Valuation): string {
  if (!v.applicable) return 'NAV imobiliário não se aplica. Use o valor patrimonial por ação.'
  if (v.premium.value === null) return `Não dá para comparar preço e NAV: ${v.premium.reason?.toLowerCase() ?? 'faltam dados'}.`
  const cap = fmtPct(v.inputs.capRate, 2)
  const imp = v.impliedCap.value !== null ? fmtPct(v.impliedCap.value, 2) : null
  const p = v.premium.value
  if (Math.abs(p) < 0.03) return `A ${cap}, preço e NAV praticamente empatam.`
  return p < 0
    ? `O mercado precifica os imóveis a ${imp}. Quem acredita em ${cap} vê a ação ${fmtPctAbs(p)} abaixo do NAV.`
    : `O mercado precifica os imóveis a ${imp}. Quem exige ${cap} paga ${fmtPctAbs(p)} acima do NAV.`
}
