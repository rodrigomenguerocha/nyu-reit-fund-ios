import { useMemo, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { fmtBig, fmtDate, fmtPct, fmtPctAbs, fmtUsd } from '../core/format.ts'
import { belowPeers, marketGroups, peerAverage, SAME, type Average, type GroupBy, type MarketGroup, type Peer } from '../core/markets.ts'
import type { DataIndex, ReitSummary } from '../core/types.ts'
import { Gap, Segmented } from './controls.tsx'
import { assumptionsFor, set, useStore } from './store.ts'

const LO = 0.02, HI = 0.15
const at = (v: number) => `${((Math.min(HI, Math.max(LO, v)) - LO) / (HI - LO)) * 100}%`
const TICKS = [0.03, 0.06, 0.09, 0.12, 0.15]
const bps = (v: number) => Math.round(Math.abs(v) * 1e4)
const HOW: Record<Average, string> = { size: 'weighted by size', simple: 'simple average', median: 'median' }
type Show = 'below' | 'above' | 'all'

export function useGroups(ix: DataIndex) {
  const s = useStore()
  return useMemo(() => marketGroups(ix.reits, (r) => assumptionsFor(r, s), s.peers), [ix, s])
}

export const usePeer = (ix: DataIndex, ticker: string) => peerAverage(useGroups(ix), ticker)

export function CapRates({ ix, id }: { ix: DataIndex; id: string }) {
  const s = useStore()
  const [, go] = useLocation()
  const [show, setShow] = useState<Show>(id ? 'all' : 'below')
  const groups = useGroups(ix)
  const open = groups.find((g) => g.id === id) ?? null
  const below = belowPeers(groups)
  const fair = groups.filter((g) => !g.weak)
  const left = groups.filter((g) => g.weak)
  const counted = fair.reduce((t, g) => t + g.counted, 0)
  const all = groups.reduce((t, g) => t + g.peers.length, 0)
  const out = groups.reduce((t, g) => t + g.peers.filter((p) => p.out !== null).length, 0)
  const date = ix.reits.map((r) => r.price.date).filter(Boolean).sort().at(-1)
  const change = (p: Partial<typeof s.peers>) => set((x) => ({ peers: { ...x.peers, ...p } }))
  const pick = (g: string | null) => { setShow(g ? 'all' : 'below'); go(g ? `/cap-rates/${g}` : '/cap-rates') }
  const from: { m: MarketGroup; p: Peer }[] = open ? open.peers.map((p) => ({ m: open, p })) : fair.flatMap((m) => m.peers.map((p) => ({ m, p })))
  const list = from.filter(({ p }) => (show === 'all' ? open !== null || p.out === null : p.side === show))
  if (!open) list.sort((a, b) => (show === 'above' ? b.p.gap! - a.p.gap! : a.p.gap! - b.p.gap!))
  if (open && show === 'above') list.reverse()

  return (
    <div className="wrap caps-page">
      <header className="page-head">
        <h1>Cap rates by market</h1>
        {counted > 0 && <p className="market-stat"><b>{below.length}</b>{` of ${counted} REITs trade below the average cap rate of their peers.`}</p>}
        <p>{`Below average means expensive, not cheap: investors pay more for each dollar of NOI than they pay for the peers. These are the cap rates that share prices implied on ${fmtDate(date)}, not prices of buildings sold.`}</p>
      </header>

      <div className="card caps-ctl no-print">
        <div><span className="field-label">Group by</span><Segmented<GroupBy> label="Group by" value={s.peers.by} onChange={(by) => { change({ by }); if (open) pick(null) }} options={[{ v: 'market', label: 'Market' }, { v: 'type', label: 'Property type' }]} /></div>
        <div><span className="field-label">Average</span><Segmented<Average> label="Average" value={s.peers.average} onChange={(average) => change({ average })} options={[{ v: 'size', label: 'By size' }, { v: 'simple', label: 'Simple' }, { v: 'median', label: 'Median' }]} /></div>
        <div><span className="field-label">NOI</span><Segmented label="NOI basis" value={s.basis} onChange={(basis) => set({ basis })} options={[{ v: 'quarter', label: 'Quarter × 4' }, { v: 'ltm', label: 'Last 12 months' }]} /></div>
        <label className="check"><input type="checkbox" checked={s.peers.loose} onChange={(e) => change({ loose: e.target.checked })} /><span>Count REITs with uncertain NOI</span></label>
      </div>

      <section className="card strips" aria-label="Average cap rate of each market">
        <div className="strip strip-head"><span>{s.peers.by === 'market' ? 'Market' : 'Property type'}</span><span className="strip-axis" aria-hidden="true">{TICKS.map((t) => <i key={t} style={{ left: at(t) }}>{fmtPct(t, 0)}</i>)}</span><span>Average</span><span>Price vs. NAV</span></div>
        <ul>{groups.map((g) => <Strip key={g.id} g={g} on={g.id === open?.id} pick={() => pick(g.id === open?.id ? null : g.id)} />)}</ul>
        <p className="fine">{`Each dot is a REIT and the line is the average, ${HOW[s.peers.average]}. ${out} of ${all} equity REITs stay out of the averages${s.peers.loose ? '' : ', most of them because their NOI is uncertain'}. Price vs. NAV uses the reference cap rate of each property type.`}</p>
      </section>

      <section className="list" aria-label="REITs against their peers">
        <div className="list-head">
          <h2>{open ? open.name : 'Against their peers'}</h2>
          <Segmented<Show> label="Show" value={show} onChange={setShow} options={[{ v: 'below', label: 'Below average' }, { v: 'above', label: 'Above' }, { v: 'all', label: 'All' }]} />
        </div>
        <div className="chips" role="group" aria-label="Filter by market">
          <button aria-pressed={!open} onClick={() => pick(null)}>Every market</button>
          {groups.map((g) => <button key={g.id} aria-pressed={g.id === open?.id} onClick={() => pick(g.id === open?.id ? null : g.id)}>{g.name} <small>{g.peers.length}</small></button>)}
        </div>
        {!open && left.length > 0 && <p className="caps-note">{`${left.length} ${s.peers.by === 'market' ? 'markets' : 'property types'} are not in this list because their average says little: ${left.length > 6 ? 'the gray ones above' : left.map((g) => g.name).join(', ')}. Open one to see why.`}</p>}
        {open && <p className="caps-note">
          {open.average === null ? `${open.weak}.` : `Average cap rate ${fmtPct(open.average, 2)}, ${HOW[s.peers.average]}, from ${open.counted} of ${open.peers.length} REITs.${open.weak ? ` ${open.weak}.` : ''}`}
          {open.average !== null && s.peers.average === 'size' && open.lead && <>{' '}<b translate="no">{open.lead.ticker}</b>{` alone is ${fmtPctAbs(open.lead.share, 0)} of the value, so the average is mostly its own. Try Simple or Median.`}</>}
          {s.basis === 'quarter' && open.peers.some((p) => p.r.capKey === 'hotel') && ' Hotel NOI follows the season, so the last 12 months are a fairer base here.'}
        </p>}
        {list.length === 0 ? <div className="chart-empty"><p>{open?.average === null ? 'Without an average there is nothing to compare.' : `No REIT here is ${show === 'below' ? 'below' : 'above'} the average.`} <button className="link" onClick={() => setShow('all')}>Show all</button></p></div> : (
          <table className="tbl peers">
            <thead><tr><th scope="col">Company</th><th scope="col">Implied cap</th><th scope="col">vs. average</th><th scope="col">Share price</th><th scope="col">NAV per share</th><th scope="col">Price vs. NAV</th><th scope="col">Market cap</th></tr></thead>
            <tbody>{list.map(({ m, p }) => <Row key={p.r.ticker} m={m} p={p} market={!open} go={go} />)}</tbody>
          </table>
        )}
        <p className="fine">{`A gap under ${bps(SAME)} bps counts as in line, because NOI is not that precise. A low cap rate can be earned by better buildings, faster growth or less risk, so it starts a question and does not settle it. NAV per share uses your cap rate for each REIT, or the reference for its property type. Under it is the NAV at the average of the market.`}</p>
      </section>
    </div>
  )
}

function Strip({ g, on, pick }: { g: MarketGroup; on: boolean; pick: () => void }) {
  return (
    <li className="strip" data-on={on || undefined} data-weak={g.weak ? true : undefined} onClick={pick}>
      <button aria-pressed={on} onClick={(e) => { e.stopPropagation(); pick() }}><b>{g.name}</b><small>{g.counted === g.peers.length ? `${g.counted} REITs` : `${g.counted} of ${g.peers.length} REITs`}</small></button>
      <span className="strip-plot" aria-hidden="true">
        {TICKS.map((t) => <i key={t} className="strip-tick" style={{ left: at(t) }} />)}
        {g.peers.filter((p) => p.out === null).map((p) => <i key={p.r.ticker} className={`strip-dot ${p.side === 'below' ? 'is-below' : ''}`} style={{ left: at(p.cap!) }} data-t={`${p.r.ticker} ${fmtPct(p.cap, 2)}`} />)}
        {g.average !== null && <i className="strip-avg" style={{ left: at(g.average) }} />}
      </span>
      <span className="strip-v" title={g.weak ?? undefined}>{g.average === null ? <span className="num-na">n/a</span> : fmtPct(g.average, 2)}</span>
      <span className="strip-nav">{g.average === null ? <span className="num-na">n/a</span> : g.priceToNav === null ? <span className="num-na">n/a</span> : `${fmtPctAbs(g.priceToNav, 0)} ${g.priceToNav < 0 ? 'below' : 'above'}`}</span>
    </li>
  )
}

function Row({ m, p, market, go }: { m: MarketGroup; p: Peer; market: boolean; go: (to: string) => void }) {
  const { r, v } = p
  const shaky = r.noiConfidence === 'low'
  return (
    <tr onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) go(`/reit/${r.ticker}`) }}>
      <th scope="row"><Link href={`/reit/${r.ticker}`}><b translate="no">{r.ticker}</b><span translate="no">{r.name}</span></Link>{market && <small>{m.name}</small>}</th>
      <td data-l="Implied cap" className="c-main" title={v.impliedCap.reason}>{fmtPct(p.cap, 2)}</td>
      <td data-l="vs. average">{p.out !== null ? <small>{p.out === 'Uncertain NOI' ? 'not counted: uncertain NOI' : `not counted: ${p.out.charAt(0).toLowerCase()}${p.out.slice(1)}`}</small> : p.gap === null ? <span className="num-na">n/a</span> : <Side p={p} />}</td>
      <td data-l="Share price">{fmtUsd(r.price.close)}</td>
      <td data-l="NAV per share" title={v.navPerShare.reason}>{fmtUsd(v.navPerShare.value)}{shaky && v.navPerShare.value !== null ? <small className="warn">uncertain NOI</small> : p.navAtAverage.value !== null && p.out === null ? <small>{`${fmtUsd(p.navAtAverage.value)} at average`}</small> : null}</td>
      <td data-l="Price vs. NAV"><Gap c={v.premium} /></td>
      <td data-l="Market cap">{fmtBig(v.marketCap.value)}</td>
    </tr>
  )
}

function Side({ p }: { p: Peer }) {
  const w = Math.min(1, Math.abs(p.gap!) / 0.04) * 50
  return (
    <span className="vs">
      <span>{p.side === 'line' ? 'in line' : `${bps(p.gap!)} bps ${p.side}`}</span>
      <span className="vs-bar" aria-hidden="true"><i className={p.side === 'line' ? '' : p.side === 'below' ? 'is-prem' : 'is-disc'} style={p.gap! < 0 ? { right: '50%', width: `${w}%` } : { left: '50%', width: `${w}%` }} /></span>
    </span>
  )
}

/** One line on a REIT's page: where its implied cap rate stands among its peers. */
export function PeerLine({ r, ix }: { r: ReitSummary; ix: DataIndex }) {
  const groups = useGroups(ix)
  const g = groups.find((x) => x.peers.some((p) => p.r.ticker === r.ticker))
  const p = g?.peers.find((x) => x.r.ticker === r.ticker)
  if (!g || !p || p.cap === null) return null
  const text = g.average === null ? `${g.weak}.`
    : p.out !== null ? `${g.name} average: ${fmtPct(g.average, 2)}. This REIT is not counted in it. ${p.out}.`
    : p.side === 'line' ? `In line with the ${fmtPct(g.average, 2)} average of ${g.name}.`
    : `${bps(p.gap!)} bps ${p.side} the ${fmtPct(g.average, 2)} average of ${g.name}. The market pays ${p.side === 'below' ? 'more' : 'less'} for each dollar of its NOI than for its peers.`
  return <p className="peer-line"><span><b>{`Implied cap rate ${fmtPct(p.cap, 2)}.`}</b>{` ${text}`}</span> <Link className="no-print" href={`/cap-rates/${g.id}`}><span>See the peers</span></Link></p>
}
