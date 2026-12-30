import type { ReactNode } from 'react'
import { Link } from 'wouter'
import { guideFor } from '../core/assumptions.ts'
import { caveatsFor } from '../core/caveats.ts'
import { payoutRatio, priceMultiple } from '../core/ffo.ts'
import { fmtBig, fmtDate, fmtMult, fmtNum, fmtPct, fmtSignedPct, fmtUsd } from '../core/format.ts'
import { bullBear, verdict } from '../core/narrative.ts'
import type { DataIndex, Datum, QuarterField, ReitDetail } from '../core/types.ts'
import { valueReit, type Assumptions, type Valuation } from '../core/valuation.ts'
import { Failure, Loading } from './App.tsx'
import { Columns, Empty, PriceVsNav } from './charts.tsx'
import { CapRuler, Gap } from './controls.tsx'
import { useReit } from './data.ts'
import { change } from './Home.tsx'
import { Num, calcDatum } from './Source.tsx'
import { assumptionsFor, useStore } from './store.ts'
import { Bridge, BridgeMissing, navHistory, NoiBasisPicker, Sensitivity } from './valuationParts.tsx'

export function Reit({ ticker, ix }: { ticker: string; ix: DataIndex }) {
  const d = useReit(ticker)
  if (d.state === 'loading') return <Loading what={`Carregando ${ticker}`} />
  if (d.state === 'error') {
    const out = ix.excluded.find((e) => e.ticker === ticker)
    return d.missing
      ? <Failure title={`${ticker} não está na base`}>{out ? `${out.why}. ` : 'Confira o ticker ou procure pelo nome na busca. '}<Link href="/">Ver todos os REITs</Link></Failure>
      : <Failure title={`Não foi possível carregar ${ticker}`} retry={d.retry}>Confira a conexão com o servidor e tente de novo.</Failure>
  }
  return <Page r={d.data} />
}

export function Section({ title, sub, children, id }: { title: string; sub?: ReactNode; children: ReactNode; id?: string }) {
  return <section className="sec" id={id}><div className="sec-head"><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{children}</section>
}

export function PriceLine({ r }: { r: ReitDetail }) {
  const c = change(r)
  return (
    <p className="quote">
      {r.price.close === null ? <span className="num-na">Preço indisponível. {r.price.why}.</span> : <><b>{fmtUsd(r.price.close)}</b> {c !== null && <span className={c >= 0 ? 'pos' : 'neg'}>{fmtSignedPct(c, 2)} no dia</span>} <span className="muted">fechamento de {fmtDate(r.price.date)}</span></>}
    </p>
  )
}

function Page({ r }: { r: ReitDetail }) {
  const s = useStore()
  const a = assumptionsFor(r, s)
  const v = valueReit(r, a)
  const bb = bullBear(r, v)
  return (
    <article className="reit">
      <header className="reit-head">
        <div>
          <h1>{r.ticker}<span>{r.name}</span></h1>
          <p className="muted">{r.sector}, {r.subsector.charAt(0).toLowerCase() + r.subsector.slice(1)}. {r.exchange}. Último trimestre reportado: {r.quarterLabel} ({fmtDate(r.quarterEnd)}), arquivado em {fmtDate(r.filedAt)}.</p>
        </div>
        <div className="reit-price"><PriceLine r={r} />
          <div className="no-print actions"><Link className="btn" href={`/comparar/${r.ticker}`}>Comparar</Link><button className="btn btn-main" onClick={() => print()}>Exportar PDF</button></div>
        </div>
      </header>

      {v.applicable ? <Hero r={r} v={v} a={a} /> : <MortgageHero r={r} v={v} />}

      <section className="sides" aria-label="Leitura dos dois lados">
        <Side title="O que sustenta a compra" pts={bb.bull.map((p) => p.text)} empty="Os números disponíveis não apontam um argumento forte de compra." />
        <Side title="O que sustenta a venda" pts={bb.bear.map((p) => p.text)} empty="Os números disponíveis não apontam um argumento forte de venda." />
      </section>

      {v.applicable && <>
        <Section title="Como a conta fecha" sub="Clique em qualquer número para ver o filing de onde ele saiu. Desligue um item para ver o efeito."><Bridge r={r} v={v} a={a} /><BridgeMissing r={r} /></Section>
        <Section title="Quanto o NAV depende do cap rate"><Sensitivity r={r} v={v} /></Section>
        <Section title="Preço contra NAV ao longo do tempo" sub={`O cap rate de ${fmtPct(a.capRate, 2)} foi aplicado a todos os trimestres. O gráfico mostra o que mudou em NOI, dívida e ações, não o que os investidores exigiam na época.`}>
          <PriceVsNav price={r.priceHistory} nav={navHistory(r, a)} capRate={a.capRate} />
        </Section>
      </>}

      <Trends r={r} />
      <Metrics r={r} v={v} />
      <Section title="Furos deste cálculo" sub="O que a conta simplifica e para que lado isso empurra o resultado.">
        <ul className="caveats">{caveatsFor(r, a).map((c) => <li key={c.id}><h3>{c.title}</h3><p>{c.text}</p>{c.effect !== 'incerto' && <span className="effect">{c.effect === 'infla' ? 'Tende a inflar o NAV' : 'Tende a reduzir o NAV'}</span>}</li>)}</ul>
      </Section>
      <SourcesSection r={r} />
    </article>
  )
}

function Hero({ r, v, a }: { r: ReitDetail; v: Valuation; a: Assumptions }) {
  const S = r.sources
  return (
    <section className="hero panel" aria-label="Resumo">
      <div className="hero-main">
        <p className="hero-label">NAV estimado por ação</p>
        <p className="hero-num">{v.navPerShare.value === null ? <Num d={{ v: null, why: v.navPerShare.reason }} f={fmtUsd} title="NAV por ação" /> : fmtUsd(v.navPerShare.value)}</p>
        <Gap c={v.premium} size="lg" />
        <p className="verdict">{verdict(v)}</p>
      </div>
      <div className="hero-ctl">
        <CapRuler r={r} cap={a.capRate} implied={v.impliedCap} premium={v.premium} />
        <NoiBasisPicker r={r} />
      </div>
      <dl className="facts">
        <Fact k="FFO por ação"><Num d={r.ffoPerShareQ} f={fmtUsd} title={`FFO por ação, ${r.quarterLabel}`} sources={S} /><small>{r.quarterLabel}, trimestre</small></Fact>
        <Fact k="Preço sobre FFO"><Num d={calcDatum(v.pFfo, 'Preço dividido pelo FFO por ação de doze meses', r.ffoPerShareLtm)} f={fmtMult} title="Preço sobre FFO" sources={S} /><small>doze meses</small></Fact>
        <Fact k="Dividend yield"><Num d={calcDatum(v.dividendYield, r.dividendAnnual.note ?? 'Dividendo anualizado sobre o preço', r.dividendAnnual)} f={fmtPct} title="Dividend yield" sources={S} /><small>{r.dividendAnnual.v !== null ? `${fmtUsd(r.dividendAnnual.v)} por ano` : ''}</small></Fact>
        <Fact k="Valor de mercado"><Num d={calcDatum(v.marketCap, 'Preço vezes ações diluídas e units', r.units)} f={fmtBig} title="Valor de mercado" sources={S} /><small>{r.units.v !== null ? `${fmtNum(r.units.v / 1e6, 1)} mi de ações e units` : ''}</small></Fact>
        <Fact k="Enterprise value"><Num d={calcDatum(v.enterpriseValue, 'Valor de mercado mais dívida líquida, preferenciais e minoritários', r.units, r.netDebt)} f={fmtBig} title="Enterprise value" sources={S} /></Fact>
        <Fact k="Dívida líquida"><Num d={r.netDebt} f={fmtBig} title="Dívida líquida" sources={S} /><small>{r.netDebtToEbitdare.v !== null ? `${fmtMult(r.netDebtToEbitdare.v)} o EBITDAre` : ''}</small></Fact>
      </dl>
    </section>
  )
}

function MortgageHero({ r, v }: { r: ReitDetail; v: Valuation }) {
  return (
    <section className="hero panel hero-mortgage" aria-label="Resumo">
      <div className="hero-main">
        <p className="hero-label">Patrimônio por ação</p>
        <p className="hero-num"><Num d={r.bookPerShare} f={fmtUsd} title="Patrimônio por ação" sources={r.sources} /></p>
        <p className="verdict">{v.priceToBook.value !== null ? `A ação negocia a ${fmtMult(v.priceToBook.value, 2)} do patrimônio. ` : ''}{guideFor('mortgage').fitNote}</p>
      </div>
      <dl className="facts">
        <Fact k="Dividend yield"><Num d={calcDatum(v.dividendYield, r.dividendAnnual.note ?? '', r.dividendAnnual)} f={fmtPct} title="Dividend yield" sources={r.sources} /></Fact>
        <Fact k="Valor de mercado"><Num d={calcDatum(v.marketCap, 'Preço vezes ações diluídas', r.units)} f={fmtBig} title="Valor de mercado" sources={r.sources} /></Fact>
        <Fact k="Dívida líquida"><Num d={r.netDebt} f={fmtBig} title="Dívida líquida" sources={r.sources} /></Fact>
      </dl>
    </section>
  )
}

const Fact = ({ k, children }: { k: string; children: ReactNode }) => <div><dt>{k}</dt><dd>{children}</dd></div>

export function Side({ title, pts, empty }: { title: string; pts: string[]; empty: string }) {
  return <div className="side"><h2>{title}</h2>{pts.length ? <ul>{pts.map((p) => <li key={p}>{p}</li>)}</ul> : <p className="muted">{empty}</p>}</div>
}

function Trends({ r }: { r: ReitDetail }) {
  const q = r.quarters.slice(-12)
  const col = (k: QuarterField) => q.map((x) => ({ label: x.label, v: x.d[k]?.v ?? null }))
  const lastWhy = (k: QuarterField) => q.at(-1)?.d[k]?.why ?? 'Menos de dois trimestres com este dado.'
  const M = r.category === 'mortgage'
  const bigAxis = (v: number) => fmtBig(v, false)
  const rows: [string, QuarterField, (v: number | null) => string][] = [['NOI', 'noi', fmtBig], ['FFO por ação', 'ffoPerShare', fmtUsd], ['Core FFO por ação', 'coreFfoPerShare', fmtUsd], ['AFFO por ação', 'affoPerShare', fmtUsd], ['Dívida líquida', 'netDebt', fmtBig], ['Ações e units', 'totalUnits', (v) => (v === null ? 'n/d' : `${fmtNum(v / 1e6, 1)} mi`)], ['Dividendo por ação', 'dividendPerShare', fmtUsd]]
  return (
    <Section title="Evolução trimestral">
      <div className="trio">
        {!M && <figure><figcaption>NOI do trimestre</figcaption><Columns data={col('noi')} yFmt={bigAxis} tipFmt={fmtBig} label="NOI por trimestre" why={lastWhy('noi')} /></figure>}
        {!M && <figure><figcaption>FFO por ação</figcaption><Columns data={col('ffoPerShare')} yFmt={(v) => fmtNum(v, 2)} tipFmt={fmtUsd} label="FFO por ação por trimestre" why={lastWhy('ffoPerShare')} /></figure>}
        <figure><figcaption>Dívida líquida</figcaption><Columns data={col('netDebt')} yFmt={bigAxis} tipFmt={fmtBig} label="Dívida líquida por trimestre" why={lastWhy('netDebt')} /></figure>
        {M && <figure><figcaption>Dividendo por ação</figcaption><Columns data={col('dividendPerShare')} yFmt={(v) => fmtNum(v, 2)} tipFmt={fmtUsd} label="Dividendo por ação por trimestre" why={lastWhy('dividendPerShare')} /></figure>}
      </div>
      <details className="table-view"><summary>Ver em tabela, com a origem de cada número</summary>
        <div className="scroll"><table className="qtable"><thead><tr><th scope="col">Medida</th>{q.map((x) => <th scope="col" key={x.end}>{x.label}</th>)}</tr></thead>
          <tbody>{rows.filter(([, k]) => !M || !['noi', 'ffoPerShare', 'coreFfoPerShare', 'affoPerShare'].includes(k)).map(([n, k, f]) => <tr key={k}><th scope="row">{n}</th>{q.map((x) => <td key={x.end}>{x.d[k]?.v != null ? <Num d={x.d[k]!} f={f} title={`${n}, ${x.label}`} sources={r.sources} /> : <span className="num-na" title={x.d[k]?.why}>n/d</span>}</td>)}</tr>)}</tbody></table></div>
      </details>
    </Section>
  )
}

function Metrics({ r, v }: { r: ReitDetail; v: Valuation }) {
  const S = r.sources
  const M = r.category === 'mortgage'
  const m = (k: string, d: Datum, f: (v: number | null) => string, hint?: string) => ({ k, d, f, hint })
  const groups = [
    { t: 'Resultado por ação', rows: [
      m('FFO por ação, doze meses', r.ffoPerShareLtm, fmtUsd), m('Core FFO por ação, trimestre', r.coreFfoPerShareQ, fmtUsd), m('Core FFO por ação, doze meses', r.coreFfoPerShareLtm, fmtUsd), m('AFFO por ação, trimestre', r.affoPerShareQ, fmtUsd), m('AFFO por ação, doze meses', r.affoPerShareLtm, fmtUsd),
      m('Crescimento do FFO por ação', r.ffoGrowthYoY, fmtSignedPct),
    ] },
    { t: 'Múltiplos e dividendo', rows: [
      m('Preço sobre Core FFO', calcDatum(v.pCoreFfo, 'Preço sobre Core FFO de doze meses', r.coreFfoPerShareLtm), fmtMult), m('Preço sobre AFFO', calcDatum(v.pAffo, 'Preço sobre AFFO de doze meses', r.affoPerShareLtm), fmtMult),
      m('Payout sobre FFO', calcDatum(payoutRatio(r.dividendAnnual.v, r.ffoPerShareLtm.v), 'Dividendo anualizado sobre FFO de doze meses', r.dividendAnnual, r.ffoPerShareLtm), (x) => fmtPct(x, 0)),
      m('Payout sobre AFFO', calcDatum(payoutRatio(r.dividendAnnual.v, r.affoPerShareLtm.v, 'AFFO'), 'Dividendo anualizado sobre AFFO de doze meses', r.dividendAnnual, r.affoPerShareLtm), (x) => fmtPct(x, 0)),
      m('Preço sobre FFO do trimestre × 4', calcDatum(priceMultiple(r.price.close, r.ffoPerShareQ.v === null ? null : r.ffoPerShareQ.v * 4), 'Preço sobre FFO do trimestre anualizado', r.ffoPerShareQ), fmtMult),
    ] },
    { t: 'Operação', rows: [
      m('NOI nas mesmas propriedades', r.sameStoreNoiGrowth, fmtSignedPct), m('NOI total em doze meses', r.noiGrowthYoY, fmtSignedPct), m('Ocupação', r.occupancy, fmtPct), m('Variação do aluguel em novos contratos', r.leasingSpread, fmtSignedPct),
    ] },
    { t: 'Dívida', rows: [
      m('Dívida líquida sobre EBITDAre', r.netDebtToEbitdare, fmtMult), m('Cobertura de juros', r.interestCoverage, fmtMult), m('Dívida sem garantia', r.unsecuredPct, (x) => fmtPct(x, 0)), m('Prazo médio da dívida', r.debtMaturityYears, (x) => (x === null ? 'n/d' : `${fmtNum(x, 1)} anos`)),
    ] },
  ]
  const divs = r.quarters.slice(-12).map((x) => ({ label: x.label, v: x.d.dividendPerShare?.v ?? null }))
  return (
    <Section title="Outras métricas" sub="Onde aparece indisponível, clique para ver o motivo.">
      <div className="metric-groups">
        {groups.filter((g) => !M || g.t === 'Dívida').map((g) => (
          <div key={g.t}><h3>{g.t}</h3><dl>{g.rows.map((x) => <div key={x.k}><dt>{x.k}</dt><dd><Num d={x.d} f={x.f} title={x.k} sources={S} /></dd></div>)}</dl></div>
        ))}
      </div>
      {!M && <figure className="divs"><figcaption>Dividendo declarado por ação, por trimestre</figcaption>{divs.some((d) => d.v !== null) ? <Columns data={divs} yFmt={(x) => fmtNum(x, 2)} tipFmt={fmtUsd} label="Dividendo por trimestre" height={160} why="Menos de dois trimestres com dividendo declarado no XBRL." /> : <Empty why="O XBRL desta empresa não traz dividendo por ação." />}</figure>}
    </Section>
  )
}

export function SourcesSection({ r }: { r: ReitDetail }) {
  const used = new Map<string, ReitDetail['sources'][number]>()
  for (const s of r.sources) { const k = s.accn ?? s.url ?? s.label; if (!used.has(k)) used.set(k, s) }
  const list = [...used.values()].sort((a, b) => (b.filed ?? '9').localeCompare(a.filed ?? '9')).slice(0, 14)
  return (
    <Section title="Fontes" sub={`CIK ${r.cik}. Dados coletados em ${fmtDate(r.updatedAt)}.`} id="fontes">
      <ul className="sources">{list.map((s) => <li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a><span>{s.accn ?? ''}</span><span className="muted">{s.filed ? `arquivado em ${fmtDate(s.filed)}` : `coletado em ${fmtDate(s.collectedAt)}`}</span></li>)}</ul>
    </Section>
  )
}
