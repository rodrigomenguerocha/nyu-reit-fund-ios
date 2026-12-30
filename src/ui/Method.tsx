import { CAP_RATE_GUIDE } from '../core/assumptions.ts'
import { fmtDate, fmtPct } from '../core/format.ts'
import type { DataIndex } from '../core/types.ts'

export function Method({ ix }: { ix: DataIndex }) {
  const eq = ix.reits.filter((r) => r.category === 'equity')
  const noi = eq.filter((r) => r.noi.quarterAnnualized.v !== null)
  const by = (c: string) => noi.filter((r) => r.noiConfidence === c).length
  return (
    <article className="method">
      <header className="page-head"><h1>Método</h1><p>Como cada número é feito, de onde vem e onde pode falhar.</p></header>
      <section><h2>NAV por ação</h2>
        <p>O valor dos imóveis é o NOI anual dividido pelo cap rate. Dele sai a dívida líquida, entram outros ativos (participações em joint ventures, obras e terrenos), saem outros passivos (ações preferenciais, minoritários e contas a pagar), e o resultado é dividido pelas ações diluídas mais as units da operating partnership.</p>
        <p className="formula">NAV por ação = (NOI ÷ cap rate − dívida líquida + outros ativos − outros passivos) ÷ (ações diluídas + units)</p></section>
      <section><h2>Cap rate implícito</h2>
        <p>É a mesma conta de trás para frente: qual cap rate faria o NAV igualar o preço da ação.</p>
        <p className="formula">Cap implícito = NOI ÷ (preço × ações e units + dívida líquida + outros passivos − outros ativos)</p>
        <p>Se o implícito está acima do que você acha justo, a ação está com desconto. Se está abaixo, está com prêmio.</p></section>
      <section><h2>NOI</h2>
        <p>NOI não é uma métrica contábil oficial e não vem pronto nos dados da SEC. O sistema o calcula por até três caminhos: receita menos despesas dos imóveis; resultado operacional mais depreciação e despesas corporativas; e lucro líquido somando de volta juros, depreciação e o que não é operação. A confiança é alta quando dois caminhos diferem em até 4%, média até 10% e baixa quando não concordam ou só existe um.</p>
        {noi.length > 0 && <p>Hoje, {noi.length} de {eq.length} equity REITs têm NOI calculado: {by('alta')} com confiança alta, {by('média')} média e {by('baixa')} baixa.</p>}</section>
      <section><h2>FFO, Core FFO e AFFO</h2>
        <p>FFO segue a definição da Nareit: lucro aos acionistas mais depreciação imobiliária e impairment, menos ganhos com venda de imóveis. Quando o release de resultados traz o FFO por ação, o valor reportado substitui o calculado, desde que os dois sejam compatíveis. Core FFO e AFFO usam a definição de cada empresa, então não são perfeitamente comparáveis entre si.</p></section>
      <section><h2>Cap rates de referência</h2>
        <p>São premissas deste sistema, não dados de mercado. Servem de ponto de partida e devem ser trocadas pela sua leitura de transações recentes.</p>
        <table className="sens caps"><thead><tr><th scope="col">Tipo de imóvel</th><th scope="col">Faixa</th><th scope="col">Referência</th></tr></thead>
          <tbody>{Object.entries(CAP_RATE_GUIDE).filter(([, g]) => g.fit !== 'não se aplica').map(([k, g]) => <tr key={k}><th scope="row">{g.label}{g.fitNote && <small>{g.fitNote}</small>}</th><td>{fmtPct(g.low, 2)} a {fmtPct(g.high, 2)}</td><td>{fmtPct(g.ref, 2)}</td></tr>)}</tbody></table></section>
      <section><h2>Dados</h2>
        <p>Demonstrações financeiras vêm do SEC EDGAR, com número de protocolo e link para o documento original. Preços vêm de {ix.priceProvider ?? 'uma fonte gratuita'}, com atraso de até um dia. Última coleta: {fmtDate(ix.generatedAt)}. Quando um número não existe ou não passa na checagem, a tela mostra indisponível e o motivo.</p></section>
    </article>
  )
}
