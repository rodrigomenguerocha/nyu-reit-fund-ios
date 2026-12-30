import { guideFor } from './assumptions.ts'
import type { ReitSummary } from './types.ts'
import type { Assumptions } from './valuation.ts'

export interface Caveat {
  id: string
  title: string
  text: string
  /** Para que lado o furo tende a empurrar o NAV calculado */
  effect: 'infla' | 'reduz' | 'incerto'
}

/** Furos do cálculo em linguagem simples, só os que valem para este REIT e estas premissas. */
export function caveatsFor(r: ReitSummary, a: Assumptions): Caveat[] {
  const out: Caveat[] = []
  const g = guideFor(r.capKey)
  if (r.category === 'mortgage') return [{ id: 'mortgage', title: 'NAV imobiliário não se aplica', text: 'A empresa tem créditos, não prédios. Compare o preço com o valor patrimonial por ação e lembre que ele pode estar defasado se houver perdas de crédito não reconhecidas.', effect: 'incerto' }]

  out.push({ id: 'cap', title: 'O cap rate é uma opinião', text: 'Ele não sai do balanço. Vendas recentes de imóveis comparáveis são a melhor âncora, e poucos pontos-base mudam a conclusão.', effect: 'incerto' })
  if (a.basis === 'quarter') out.push({ id: 'season', title: 'Um trimestre vezes quatro ignora a sazonalidade', text: 'Impostos, energia, manutenção e ocupação variam ao longo do ano. Compare com o NOI de doze meses antes de confiar no resultado.', effect: 'incerto' })
  if (a.basis === 'ltm') out.push({ id: 'ltm', title: 'Doze meses olham para trás', text: 'Imóveis comprados no meio do período aparecem só em parte, e os vendidos ainda contam. Se a carteira mudou, o NOI está desatualizado.', effect: 'incerto' })
  if (a.basis === 'custom') out.push({ id: 'custom', title: 'O NOI foi digitado por você', text: 'O sistema não confere esse número. Anote de onde ele veio.', effect: 'incerto' })
  out.push({ id: 'capex', title: 'NOI vem antes do capex recorrente', text: 'Reformas, comissões e obras para inquilinos não entram. Em escritórios isso pode consumir boa parte do NOI, então um cap rate nominal faz o imóvel parecer mais valioso do que o caixa que ele deixa.', effect: 'infla' })
  out.push({ id: 'debt', title: 'A dívida entra pelo valor de livro', text: 'Se a empresa deve a taxas abaixo das atuais, a dívida vale menos no mercado do que no balanço, e o NAV a mercado seria maior. Com taxas acima das atuais, ocorre o contrário.', effect: 'reduz' })
  if (a.include.development && r.bridge.development.v) out.push({ id: 'dev', title: 'Obras e terrenos entram pelo custo', text: 'Um projeto que vai bem vale mais que o custo; um projeto parado vale menos. O balanço não diz qual é o caso.', effect: 'incerto' })
  else out.push({ id: 'dev', title: 'Obras e terrenos estão fora da conta', text: a.include.development ? 'O balanço estruturado não separa esses valores. Se existirem, o NAV está subestimado.' : 'Você desligou esse item. O que está em obra ainda não gera NOI e ficou sem valor nenhum.', effect: 'reduz' })
  if (r.bridge.jvInvestments.v || r.bridge.jvInterests.v) out.push({ id: 'jv', title: 'Joint ventures pedem ajuste pro rata', text: 'O correto seria somar a parte da empresa no NOI e na dívida de cada sociedade. Aqui as participações entram pelo valor de livro, que costuma ser menor que o de mercado.', effect: 'reduz' })
  out.push({ id: 'ga', title: 'O overhead corporativo não foi capitalizado', text: 'Salários da sede e custo de empresa aberta não estão no NOI. Alguns analistas descontam esse gasto do valor.', effect: 'infla' })
  if (r.units.note?.includes('não identificadas')) out.push({ id: 'units', title: 'Units da operating partnership podem estar faltando', text: 'Os dados estruturados não mostram essas units. Se existirem, há mais donos dividindo o mesmo valor.', effect: 'infla' })
  if (r.noiConfidence === 'baixa') out.push({ id: 'noi', title: 'NOI com confiança baixa', text: `${r.noiConfidenceWhy ?? 'O cálculo depende de um único caminho contábil'}. Use o NOI do suplemento da empresa no campo de ajuste.`, effect: 'incerto' })
  if (g.fitNote) out.push({ id: 'fit', title: 'Cap rate descreve só parte deste negócio', text: g.fitNote, effect: 'incerto' })
  return out
}
