import { useMemo, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { fmtBig, fmtDate, fmtMult, fmtPct, fmtPctAbs, fmtSignedPct, fmtUsd } from '../core/format.ts'
import type { DataIndex, ReitSummary } from '../core/types.ts'
import { rankIssue, valueReit, type Valuation } from '../core/valuation.ts'
import { Gap, MiniRuler, SearchBox, Segmented } from './controls.tsx'
import { assumptionsFor, set, useStore } from './store.ts'

type Row = { r: ReitSummary; v: Valuation; cap: number }
type Key = 'premium' | 'implied' | 'pffo' | 'yield' | 'mcap' | 'growth' | 'pb' | 'ticker'
const growthOf = (r: ReitSummary) => r.sameStoreNoiGrowth.v ?? r.noiGrowthYoY.v
const SORTS: { k: Key; label: string; get: (x: Row) => number | string | null; dir: 1 | -1; only?: 'equity' | 'mortgage' }[] = [
  { k: 'mcap', label: 'Largest market cap', get: (x) => x.v.marketCap.value, dir: -1 },
  { k: 'premium', label: 'Widest discount to NAV', get: (x) => x.v.premium.value, dir: 1, only: 'equity' },
  { k: 'implied', label: 'Highest implied cap rate', get: (x) => x.v.impliedCap.value, dir: -1, only: 'equity' },
  { k: 'pffo', label: 'Lowest FFO multiple', get: (x) => x.v.pFfo.value, dir: 1, only: 'equity' },
  { k: 'pb', label: 'Lowest price to book', get: (x) => x.v.priceToBook.value, dir: 1, only: 'mortgage' },
  { k: 'yield', label: 'Highest dividend yield', get: (x) => x.v.dividendYield.value, dir: -1 },
  { k: 'growth', label: 'Fastest NOI growth', get: (x) => growthOf(x.r), dir: -1, only: 'equity' },
  { k: 'ticker', label: 'Ticker, A to Z', get: (x) => x.r.ticker, dir: 1 },
]
const PAGE = 40

export function Home({ ix }: { ix: DataIndex }) {
  const s = useStore()
  const [, go] = useLocation()
  const [cat, setCat] = useState<'equity' | 'mortgage'>('equity')
  const [sector, setSector] = useState<string | null>(null)
  const [sort, setSort] = useState<{ k: Key; flip: boolean }>({ k: 'mcap', flip: false })
  const [limit, setLimit] = useState(PAGE)

  const rows = useMemo<Row[]>(() => ix.reits.map((r) => { const a = assumptionsFor(r, s); return { r, v: valueReit(r, a), cap: a.capRate } }), [ix, s])
  const groupOf = (r: ReitSummary) => (cat === 'mortgage' ? r.subsector : r.sector)
  const inCat = rows.filter((x) => x.r.category === cat)
  const sectors = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of ix.reits) if (r.category === cat) { const g = cat === 'mortgage' ? r.subsector : r.sector; m.set(g, (m.get(g) ?? 0) + 1) }
    return [...m].sort((a, b) => b[1] - a[1])
  }, [ix, cat])
  const sorts = SORTS.filter((o) => !o.only || o.only === cat)
  const by = sorts.find((o) => o.k === sort.k) ?? sorts[0]!
  const shown = inCat.filter((x) => !sector || groupOf(x.r) === sector).sort((a, b) => {
    const x = by.get(a), y = by.get(b)
    if (x === null) return y === null ? a.r.ticker.localeCompare(b.r.ticker) : 1
    if (y === null) return -1
    const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
    return c * by.dir * (sort.flip ? -1 : 1)
  })

  // Rankings only take REITs whose discount can be compared with the others
  const rank = rows.filter((x) => x.v.premium.value !== null && rankIssue(x.r) === null).sort((a, b) => a.v.premium.value! - b.v.premium.value!)
  const below = rank.filter((x) => x.v.premium.value! < 0)
  const discounts = below.slice(0, 5)
  const premiums = rank.filter((x) => x.v.premium.value! > 0).reverse().slice(0, 5)
  // One scale for both lists, so the bars can be compared
  const rankMax = Math.max(0.05, ...[...discounts, ...premiums].map((x) => Math.min(1, Math.abs(x.v.premium.value!))))
  const priceDate = ix.reits.map((r) => r.price.date).filter(Boolean).sort().at(-1)
  const duo = ['CUZ', 'ESS'].flatMap((t) => rows.filter((x) => x.r.ticker === t && x.v.premium.value !== null))
  const touched = Object.keys(s.caps).length
  const th = (k: Key, label: string) => (
    <th scope="col" aria-sort={by.k === k ? ((by.dir === 1) !== sort.flip ? 'ascending' : 'descending') : undefined}><button onClick={() => setSort((x) => ({ k, flip: x.k === k ? !x.flip : false }))} className={by.k === k ? 'on' : ''}>{label}{by.k === k && <span aria-hidden="true">{(by.dir === 1) !== sort.flip ? ' ↑' : ' ↓'}</span>}</button></th>
  )

  return (
    <>
      <section className="wrap lead">
        <h1>{rank.length > 0 ? <>{below.length} of {rank.length} REITs cost less than the buildings they own.</> : 'What are the buildings worth?'}</h1>
        <p className="lead-sub">{rank.length > 0 ? <>That counts the {rank.length} whose data passes every check, at {fmtDate(priceDate)} prices and one reference cap rate per property type{s.shiftBps !== 0 && <>, {s.shiftBps > 0 ? 'plus' : 'minus'} {Math.abs(s.shiftBps)} basis points</>}. Change the cap rate and the answer changes.</> : 'Prices or NOI are missing, so there is no ranking yet.'}</p>
        <SearchBox reits={ix.reits} big placeholder={`Search ${ix.reits.length} REITs by name or ticker`} />
      </section>

      {duo.length === 2 && (
        <section className="wrap" aria-label="NYU case">
          <Link href="/case" className="promo">
            <div className="promo-text"><h2>Cousins or Essex?</h2><p>Offices in the Sun Belt or apartments on the West Coast. Same math, side by side, with the case for each.</p><span className="more-link">Open the case</span></div>
            <div className="promo-nums">{duo.map(({ r, v, cap }) => <div key={r.ticker}><span>{r.ticker}</span><strong>{fmtUsd(v.navPerShare.value)}</strong><small>NAV at {fmtPct(cap, 2)}, price {fmtUsd(r.price.close)}</small><Gap c={v.premium} /></div>)}</div>
          </Link>
        </section>
      )}

      <section className="wrap" aria-label="Assumptions for every REIT">
        <div className="card premise">
          <div className="premise-shift">
            <div className="premise-line"><label htmlFor="shift">Move every reference cap rate</label><output htmlFor="shift">{s.shiftBps === 0 ? 'No change' : `${s.shiftBps > 0 ? '+' : '−'}${Math.abs(s.shiftBps)} bps`}</output></div>
            <input id="shift" type="range" min={-150} max={150} step={5} value={s.shiftBps} onChange={(e) => set({ shiftBps: Number(e.target.value) })} />
            <div className="shift-scale" aria-hidden="true"><span>Buildings worth more</span><span>Buildings worth less</span></div>
          </div>
          <div className="premise-basis">
            <span className="field-label">NOI behind the math</span>
            <Segmented label="NOI basis" value={s.basis} onChange={(basis) => set({ basis })} options={[{ v: 'quarter', label: 'Quarter × 4' }, { v: 'ltm', label: 'Last 12 months' }]} />
            {(touched > 0 || s.shiftBps !== 0) && <button className="link" onClick={() => set({ caps: {}, shiftBps: 0 })}>Reset{touched > 0 ? ` (${touched} cap rate${touched > 1 ? 's' : ''} set by you)` : ''}</button>}
          </div>
        </div>
      </section>

      {rank.length > 0 && (
        <section className="wrap extremes" aria-label="Widest gaps">
          <RankList title="Widest discounts" rows={discounts} max={rankMax} empty="No REIT is below NAV on these assumptions." />
          <RankList title="Widest premiums" rows={premiums} max={rankMax} empty="No REIT is above NAV on these assumptions." />
          <p className="fine">A wide discount can be an opportunity or a warning that the market expects NOI to fall. This ranking skips REITs with low-confidence NOI, large joint ventures or outside partners, and businesses a cap rate describes badly, such as hotels, towers and data centers.</p>
        </section>
      )}

      <section className="wrap list" aria-label="All REITs">
        <div className="list-head">
          <h2>{cat === 'equity' ? 'Equity REITs' : 'Mortgage REITs'}</h2>
          <Segmented label="Category" value={cat} onChange={(c) => { setCat(c); setSector(null); setLimit(PAGE) }} options={[{ v: 'equity', label: 'Equity' }, { v: 'mortgage', label: 'Mortgage' }]} />
          <label className="sort"><span>Sort by</span><select value={by.k} onChange={(e) => setSort({ k: e.target.value as Key, flip: false })}>{sorts.map((o) => <option key={o.k} value={o.k}>{o.label}</option>)}</select></label>
        </div>
        <div className="chips" role="group" aria-label="Filter by property type">
          <button aria-pressed={sector === null} onClick={() => setSector(null)}>All <small>{inCat.length}</small></button>
          {sectors.map(([n, c]) => <button key={n} aria-pressed={sector === n} onClick={() => { setSector(sector === n ? null : n); setLimit(PAGE) }}>{n} <small>{c}</small></button>)}
        </div>
        {shown.length === 0 ? <div className="chart-empty"><p>No REIT matches these filters. <button className="link" onClick={() => setSector(null)}>Show all</button></p></div> : (
          <table className="screen">
            <thead><tr>
              {th('ticker', 'Company')}<th scope="col">Price</th>
              {cat === 'equity' ? <><th scope="col">NAV per share</th>{th('premium', 'Price vs. NAV')}{th('implied', 'Implied cap')}{th('pffo', 'P/FFO')}</> : <><th scope="col">Book per share</th>{th('pb', 'Price to book')}</>}
              {th('yield', 'Yield')}{th('mcap', 'Market cap')}{cat === 'equity' && th('growth', 'NOI growth')}
            </tr></thead>
            <tbody>
              {shown.slice(0, limit).map(({ r, v, cap }) => (
                <tr key={r.ticker} onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) go(`/reit/${r.ticker}`) }}>
                  <th scope="row"><Link href={`/reit/${r.ticker}`}><b>{r.ticker}</b><span>{r.name}</span></Link></th>
                  <td data-l="Price" className="c-price">{fmtUsd(r.price.close)}{change(r) !== null && <small className={change(r)! > 0 ? 'pos' : change(r)! < 0 ? 'neg' : ''}>{fmtSignedPct(change(r), 1)}</small>}</td>
                  {cat === 'equity' ? <>
                    <td data-l="NAV per share" title={v.navPerShare.reason}>{fmtUsd(v.navPerShare.value)}{r.noiConfidence === 'low' ? <small className="warn">uncertain NOI</small> : v.navPerShare.value !== null && rankIssue(r) ? <small title={rankIssue(r)!}>rough estimate</small> : null}</td>
                    <td data-l="Price vs. NAV" className="c-gap"><Gap c={v.premium} /></td>
                    <td data-l="Implied cap" title={v.impliedCap.reason}><span className="cap-cell">{fmtPct(v.impliedCap.value, 2)}<MiniRuler cap={cap} implied={v.impliedCap.value} /></span><small>ref. {fmtPct(cap, 2)}</small></td>
                    <td data-l="P/FFO" title={v.pFfo.reason}>{fmtMult(v.pFfo.value)}</td>
                  </> : <>
                    <td data-l="Book per share">{fmtUsd(r.bookPerShare.v)}</td>
                    <td data-l="Price to book">{fmtMult(v.priceToBook.value, 2)}</td>
                  </>}
                  <td data-l="Yield" title={v.dividendYield.reason}>{fmtPct(v.dividendYield.value)}</td>
                  <td data-l="Market cap">{fmtBig(v.marketCap.value)}</td>
                  {cat === 'equity' && <td data-l="NOI growth" title={r.noiGrowthYoY.why}>{fmtSignedPct(growthOf(r))}{r.sameStoreNoiGrowth.v !== null && <small>same property</small>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {shown.length > limit && <button className="btn more" onClick={() => setLimit((l) => l + 60)}>Show {Math.min(60, shown.length - limit)} more</button>}
        {ix.excluded.length > 0 && (
          <details className="excluded"><summary>{ix.excluded.length === 1 ? '1 company left out' : `${ix.excluded.length} companies left out`}</summary>
            <ul>{ix.excluded.map((e) => <li key={e.ticker}><b>{e.ticker}</b> {e.name !== e.ticker && e.name}<span className="muted"> {e.why}.</span></li>)}</ul>
          </details>
        )}
      </section>
    </>
  )
}

export const change = (r: ReitSummary) => (r.price.close !== null && r.price.prevClose ? r.price.close / r.price.prevClose - 1 : null)

function RankList({ title, rows, empty, max }: { title: string; rows: Row[]; empty: string; max: number }) {
  return (
    <div className="card rank">
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <ol>{rows.map(({ r, v, cap }) => {
          const p = v.premium.value!
          return (
            <li key={r.ticker}><Link href={`/reit/${r.ticker}`}>
              <span className="rank-id"><b>{r.ticker}</b><span>{r.name}</span></span>
              <span className="rank-v">{fmtPctAbs(p, 0)} {p < 0 ? 'below' : 'above'}</span>
              <span className="rank-bar"><i className={p < 0 ? 'is-disc' : 'is-prem'} style={{ width: `${(Math.min(1, Math.abs(p)) / max) * 100}%` }} /></span>
              <span className="rank-cap">{r.subsector}, at {fmtPct(cap, 2)}</span>
            </Link></li>
          )
        })}</ol>
      )}
    </div>
  )
}
