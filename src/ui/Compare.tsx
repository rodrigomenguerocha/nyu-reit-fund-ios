import type { ReactNode } from 'react'
import { Link, useLocation } from 'wouter'
import { fmtBig, fmtMult, fmtNum, fmtPct, fmtSignedPct, fmtUsd } from '../core/format.ts'
import type { DataIndex, ReitDetail } from '../core/types.ts'
import { valueReit, type Valuation } from '../core/valuation.ts'
import { Bars } from './charts.tsx'
import { CapRuler, Gap, SearchBox } from './controls.tsx'
import { useReits } from './data.ts'
import { Num, calcDatum } from './Source.tsx'
import { assumptionsFor, useStore } from './store.ts'

const MAX = 5
export const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)']

export function Compare({ ix, list }: { ix: DataIndex; list: string }) {
  const [, go] = useLocation()
  const s = useStore()
  const tickers = [...new Set(decodeURIComponent(list).toUpperCase().split(/[+, ]/).filter((t) => ix.reits.some((r) => r.ticker === t)))].slice(0, MAX)
  const loaded = useReits(tickers)
  const to = (t: string[]) => go(`/comparar/${t.join('+')}`)
  const items = tickers.flatMap((t, i) => { const d = loaded[t]; if (d?.state !== 'ready') return []; const a = assumptionsFor(d.data, s); return [{ r: d.data, a, v: valueReit(d.data, a), color: SERIES[i]! }] })
  const failed = tickers.filter((t) => loaded[t]?.state === 'error')
  const ideas = [['CUZ', 'ESS'], ['EQR', 'AVB', 'UDR'], ['PLD', 'REXR', 'EGP'], ['PSA', 'EXR', 'CUBE']].filter((g) => g.every((t) => ix.reits.some((r) => r.ticker === t)))
  const chart = (title: string, get: (v: Valuation, r: ReitDetail) => { value: number | null; reason?: string }, f: (v: number) => string) => (
    <figure key={title}><figcaption>{title}</figcaption><Bars f={f} rows={items.map((x) => { const c = get(x.v, x.r); return { id: x.r.ticker, label: x.r.ticker, v: c.value, color: x.color, ...(c.reason ? { why: c.reason } : {}) } })} /></figure>
  )
  const d2c = (d: { v: number | null; why?: string }) => ({ value: d.v, ...(d.why ? { reason: d.why } : {}) })
  const row = (label: string, cell: (x: (typeof items)[number]) => ReactNode) => <tr key={label}><th scope="row">{label}</th>{items.map((x) => <td key={x.r.ticker}>{cell(x)}</td>)}</tr>
  return (
    <>
      <header className="page-head"><h1>Comparar REITs</h1><p>Escolha até {MAX}. Cada um usa o próprio cap rate, porque imóveis diferentes pedem retornos diferentes.</p></header>
      <div className="picker">
        {tickers.map((t, i) => <span className="tag" key={t}><i style={{ background: SERIES[i] }} />{t}<button onClick={() => to(tickers.filter((x) => x !== t))} aria-label={`Remover ${t}`}>×</button></span>)}
        {tickers.length < MAX && <SearchBox reits={ix.reits.filter((r) => !tickers.includes(r.ticker))} onPick={(r) => to([...tickers, r.ticker])} placeholder={tickers.length ? 'Adicionar outro' : 'Adicionar um REIT'} />}
      </div>
      {tickers.length < 2 && (
        <div className="chart-empty"><p><strong>{tickers.length ? 'Falta mais um.' : 'Nenhum REIT escolhido.'}</strong> Busque acima{ideas.length > 0 && !tickers.length ? ' ou comece por um destes grupos:' : ' para comparar.'}</p>{!tickers.length && <p className="ideas">{ideas.map((g) => <button key={g[0]} className="btn" onClick={() => to(g)}>{g.join(', ')}</button>)}</p>}</div>
      )}
      {failed.length > 0 && <p className="warn">Não foi possível carregar {failed.join(', ')}.</p>}
      {tickers.length >= 2 && items.length >= 2 && <>
        <section className="cmp-rulers" aria-label="Cap rates">{items.filter((x) => x.v.applicable).map((x) => <div className="panel" key={x.r.ticker}><h2><i style={{ background: x.color }} /><Link href={`/reit/${x.r.ticker}`}>{x.r.ticker}</Link><Gap c={x.v.premium} /></h2><CapRuler r={x.r} cap={x.a.capRate} implied={x.v.impliedCap} premium={x.v.premium} /></div>)}</section>
        <section className="cmp-charts" aria-label="Gráficos">
          {chart('Preço contra NAV', (v) => v.premium, (x) => fmtSignedPct(x, 0))}
          {chart('Cap rate implícito', (v) => v.impliedCap, (x) => fmtPct(x, 2))}
          {chart('Preço sobre FFO', (v) => v.pFfo, fmtMult)}
          {chart('Dívida líquida sobre EBITDAre', (_, r) => d2c(r.netDebtToEbitdare), fmtMult)}
          {chart('NOI contra um ano antes', (_, r) => d2c(r.sameStoreNoiGrowth.v !== null ? r.sameStoreNoiGrowth : r.noiGrowthYoY), fmtSignedPct)}
          {chart('Dividend yield', (v) => v.dividendYield, fmtPct)}
        </section>
        <div className="scroll">
          <table className="cmp">
            <thead><tr><th scope="col"><span className="sr">Medida</span></th>{items.map((x) => <th scope="col" key={x.r.ticker}><i style={{ background: x.color }} />{x.r.ticker}<small>{x.r.quarterLabel}</small></th>)}</tr></thead>
            <tbody>
              {row('Preço', (x) => fmtUsd(x.r.price.close))}
              {row('Cap rate assumido', (x) => (x.v.applicable ? fmtPct(x.a.capRate, 2) : 'não se aplica'))}
              {row('NAV por ação', (x) => <Num d={calcDatum(x.v.navPerShare, 'Pela conta da página do REIT', x.v.noi, x.r.netDebt)} f={fmtUsd} title={`NAV por ação, ${x.r.ticker}`} sources={x.r.sources} />)}
              {row('Preço contra NAV', (x) => <Gap c={x.v.premium} />)}
              {row('Cap rate implícito', (x) => <Num d={calcDatum(x.v.impliedCap, 'NOI sobre o valor que o mercado atribui aos imóveis', x.v.noi, x.r.netDebt)} f={(y) => fmtPct(y, 2)} title={`Cap implícito, ${x.r.ticker}`} sources={x.r.sources} />)}
              {row('FFO por ação, trimestre', (x) => <Num d={x.r.ffoPerShareQ} f={fmtUsd} title="FFO por ação" sources={x.r.sources} />)}
              {row('Core FFO por ação, trimestre', (x) => <Num d={x.r.coreFfoPerShareQ} f={fmtUsd} title="Core FFO por ação" sources={x.r.sources} />)}
              {row('AFFO por ação, trimestre', (x) => <Num d={x.r.affoPerShareQ} f={fmtUsd} title="AFFO por ação" sources={x.r.sources} />)}
              {row('Preço sobre FFO', (x) => fmtMult(x.v.pFfo.value))}
              {row('Preço sobre Core FFO', (x) => fmtMult(x.v.pCoreFfo.value))}
              {row('Preço sobre AFFO', (x) => fmtMult(x.v.pAffo.value))}
              {row('Dividend yield', (x) => fmtPct(x.v.dividendYield.value))}
              {row('Dívida líquida', (x) => <Num d={x.r.netDebt} f={fmtBig} title="Dívida líquida" sources={x.r.sources} />)}
              {row('Dívida líquida sobre EBITDAre', (x) => <Num d={x.r.netDebtToEbitdare} f={fmtMult} title="Alavancagem" sources={x.r.sources} />)}
              {row('Cobertura de juros', (x) => <Num d={x.r.interestCoverage} f={fmtMult} title="Cobertura de juros" sources={x.r.sources} />)}
              {row('Ocupação', (x) => <Num d={x.r.occupancy} f={fmtPct} title="Ocupação" sources={x.r.sources} />)}
              {row('NOI nas mesmas propriedades', (x) => <Num d={x.r.sameStoreNoiGrowth} f={fmtSignedPct} title="NOI nas mesmas propriedades" sources={x.r.sources} />)}
              {row('NOI total contra um ano antes', (x) => <Num d={x.r.noiGrowthYoY} f={fmtSignedPct} title="NOI total" sources={x.r.sources} />)}
              {row('Valor de mercado', (x) => fmtBig(x.v.marketCap.value))}
              {row('Ações e units', (x) => (x.r.units.v === null ? 'n/d' : `${fmtNum(x.r.units.v / 1e6, 1)} mi`))}
            </tbody>
          </table>
        </div>
      </>}
    </>
  )
}
