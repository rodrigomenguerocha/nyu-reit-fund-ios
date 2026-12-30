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
const IDEAS = [['CUZ', 'ESS'], ['ESS', 'UDR', 'CPT'], ['PLD', 'REXR', 'EGP'], ['PSA', 'EXR', 'CUBE'], ['O', 'NNN', 'ADC']]

export function Compare({ ix, list }: { ix: DataIndex; list: string }) {
  const [, go] = useLocation()
  const s = useStore()
  const tickers = [...new Set(decodeURIComponent(list).toUpperCase().split(/[+, ]/).filter((t) => ix.reits.some((r) => r.ticker === t)))].slice(0, MAX)
  const loaded = useReits(tickers)
  const to = (t: string[]) => go(`/compare/${t.join('+')}`)
  const items = tickers.flatMap((t, i) => { const d = loaded[t]; if (d?.state !== 'ready') return []; const a = assumptionsFor(d.data, s); return [{ r: d.data, a, v: valueReit(d.data, a), color: SERIES[i]! }] })
  const failed = tickers.filter((t) => loaded[t]?.state === 'error')
  const ideas = IDEAS.filter((g) => g.every((t) => ix.reits.some((r) => r.ticker === t)))
  const chart = (title: string, get: (v: Valuation, r: ReitDetail) => { value: number | null; reason?: string }, f: (v: number) => string) => (
    <figure key={title} className="card"><figcaption>{title}</figcaption><Bars f={f} rows={items.map((x) => { const c = get(x.v, x.r); return { id: x.r.ticker, label: x.r.ticker, v: c.value, color: x.color, ...(c.reason ? { why: c.reason } : {}) } })} /></figure>
  )
  const d2c = (d: { v: number | null; why?: string }) => ({ value: d.v, ...(d.why ? { reason: d.why } : {}) })
  const row = (label: string, cell: (x: (typeof items)[number]) => ReactNode) => <tr key={label}><th scope="row">{label}</th>{items.map((x) => <td key={x.r.ticker}>{cell(x)}</td>)}</tr>
  return (
    <div className="wrap">
      <header className="page-head"><h1>Compare REITs</h1><p>Pick up to {MAX}. Each keeps its own cap rate, because different buildings call for different returns.</p></header>
      <div className="picker no-print">
        {tickers.map((t, i) => <span className="tag" key={t}><i style={{ background: SERIES[i] }} />{t}<button onClick={() => to(tickers.filter((x) => x !== t))} aria-label={`Remove ${t}`}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8" /></svg></button></span>)}
        {tickers.length < MAX && <SearchBox reits={ix.reits.filter((r) => !tickers.includes(r.ticker))} onPick={(r) => to([...tickers, r.ticker])} big placeholder={tickers.length ? 'Add another' : 'Add a REIT'} />}
      </div>
      {tickers.length < 2 && (
        <div className="chart-empty"><p>{tickers.length ? 'Add one more to compare.' : ideas.length ? 'Search above, or start with one of these groups.' : 'Search above to start.'}</p>{!tickers.length && <p className="ideas">{ideas.map((g) => <button key={g.join()} className="btn" onClick={() => to(g)}>{g.join(', ')}</button>)}</p>}</div>
      )}
      {failed.length > 0 && <p className="warn">{failed.join(', ')} did not load.</p>}
      {tickers.length >= 2 && items.length >= 2 && <>
        <section className="cmp-rulers" aria-label="Cap rates">{items.filter((x) => x.v.applicable).map((x) => <div className="card" key={x.r.ticker}><h2><i style={{ background: x.color }} /><Link href={`/reit/${x.r.ticker}`}>{x.r.ticker}</Link><Gap c={x.v.premium} /></h2><CapRuler r={x.r} cap={x.a.capRate} implied={x.v.impliedCap} premium={x.v.premium} /></div>)}</section>
        <section className="cmp-charts" aria-label="Charts">
          {chart('Price vs. NAV', (v) => v.premium, (x) => fmtSignedPct(x, 0))}
          {chart('Implied cap rate', (v) => v.impliedCap, (x) => fmtPct(x, 2))}
          {chart('Price to FFO', (v) => v.pFfo, fmtMult)}
          {chart('Net debt to EBITDAre', (_, r) => d2c(r.netDebtToEbitdare), fmtMult)}
          {items.every((x) => x.r.sameStoreNoiGrowth.v !== null) ? chart('Same-property NOI growth', (_, r) => d2c(r.sameStoreNoiGrowth), fmtSignedPct) : chart('Total NOI growth, year over year', (_, r) => d2c(r.noiGrowthYoY), fmtSignedPct)}
          {chart('Dividend yield', (v) => v.dividendYield, fmtPct)}
        </section>
        <div className="scroll card">
          <table className="cmp">
            <thead><tr><th scope="col"><span className="sr">Measure</span></th>{items.map((x) => <th scope="col" key={x.r.ticker}><i style={{ background: x.color }} />{x.r.ticker}<small>{x.r.quarterLabel}</small></th>)}</tr></thead>
            <tbody>
              {row('Price', (x) => fmtUsd(x.r.price.close))}
              {row('Your cap rate', (x) => (x.v.applicable ? fmtPct(x.a.capRate, 2) : 'does not apply'))}
              {row('NAV per share', (x) => <Num d={calcDatum(x.v.navPerShare, 'Same math as on the company page', x.v.noi, x.r.netDebt)} f={fmtUsd} title={`NAV per share, ${x.r.ticker}`} sources={x.r.sources} />)}
              {row('Price vs. NAV', (x) => <Gap c={x.v.premium} />)}
              {row('Implied cap rate', (x) => <Num d={calcDatum(x.v.impliedCap, 'NOI over the value the market puts on the property', x.v.noi, x.r.netDebt)} f={(y) => fmtPct(y, 2)} title={`Implied cap rate, ${x.r.ticker}`} sources={x.r.sources} />)}
              {row('FFO per share, quarter', (x) => <Num d={x.r.ffoPerShareQ} f={fmtUsd} title="FFO per share" sources={x.r.sources} />)}
              {row('Core FFO per share, quarter', (x) => <Num d={x.r.coreFfoPerShareQ} f={fmtUsd} title="Core FFO per share" sources={x.r.sources} />)}
              {row('AFFO per share, quarter', (x) => <Num d={x.r.affoPerShareQ} f={fmtUsd} title="AFFO per share" sources={x.r.sources} />)}
              {row('Price to FFO', (x) => fmtMult(x.v.pFfo.value))}
              {row('Price to Core FFO', (x) => fmtMult(x.v.pCoreFfo.value))}
              {row('Price to AFFO', (x) => fmtMult(x.v.pAffo.value))}
              {row('Dividend yield', (x) => fmtPct(x.v.dividendYield.value))}
              {row('Net debt', (x) => <Num d={x.r.netDebt} f={fmtBig} title="Net debt" sources={x.r.sources} />)}
              {row('Net debt to EBITDAre', (x) => <Num d={x.r.netDebtToEbitdare} f={fmtMult} title="Net debt to EBITDAre" sources={x.r.sources} />)}
              {row('Interest coverage', (x) => <Num d={x.r.interestCoverage} f={fmtMult} title="Interest coverage" sources={x.r.sources} />)}
              {row('Occupancy', (x) => <Num d={x.r.occupancy} f={fmtPct} title="Occupancy" sources={x.r.sources} />)}
              {row('Same-property NOI growth', (x) => <Num d={x.r.sameStoreNoiGrowth} f={fmtSignedPct} title="Same-property NOI growth" sources={x.r.sources} />)}
              {row('Total NOI growth', (x) => <Num d={x.r.noiGrowthYoY} f={fmtSignedPct} title="Total NOI growth" sources={x.r.sources} />)}
              {row('Market cap', (x) => fmtBig(x.v.marketCap.value))}
              {row('Shares and units', (x) => (x.r.units.v === null ? 'n/a' : `${fmtNum(x.r.units.v / 1e6, 1)}M`))}
            </tbody>
          </table>
        </div>
      </>}
    </div>
  )
}
