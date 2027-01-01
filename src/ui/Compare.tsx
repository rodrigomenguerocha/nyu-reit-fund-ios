import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'wouter'
import { caveatsFor, type Caveat } from '../core/caveats.ts'
import { fmtBig, fmtDate, fmtMult, fmtNum, fmtPct, fmtPctAbs, fmtSignedPct, fmtUsd } from '../core/format.ts'
import { peerAverage, type PeerAverage } from '../core/markets.ts'
import { bullBear } from '../core/narrative.ts'
import { computeNav, navPerShareDelta, premiumToNav } from '../core/nav.ts'
import { followUp, oralPitch, stressedPremium } from '../core/pitch.ts'
import { against, cushion, headline } from '../core/readout.ts'
import type { DataIndex, ReitDetail, ReitSummary } from '../core/types.ts'
import { rankIssue, valueReit, type Assumptions, type Valuation } from '../core/valuation.ts'
import { Bars, Empty, LineChart } from './charts.tsx'
import { useGroups } from './CapRates.tsx'
import { CapRuler, ExportButton, Gap, lower, SearchBox, Segmented } from './controls.tsx'
import { useReits } from './data.ts'
import { Evidence } from './Evidence.tsx'
import { Caveats, LocalNav, MAX_PICKED, Notes, PriceLine, Section, Side, SourcesSection } from './Reit.tsx'
import { Num, calcDatum } from './Source.tsx'
import { assumptionsFor, set, setCap, useStore } from './store.ts'
import { Bridge, SensitivityTable } from './valuationParts.tsx'

const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)']
interface Item { r: ReitDetail; a: Assumptions; v: Valuation; color: string; peer: PeerAverage | null }
const nameOf = (r: ReitDetail) => r.curated?.pitch.short ?? r.name

/** Any two to five REITs, picked by the user. The choice lives in the address, so a comparison can be shared as a link. */
export function Compare({ ix, list }: { ix: DataIndex; list: string }) {
  const [, go] = useLocation()
  const s = useStore()
  const known = (t: string) => ix.reits.some((r) => r.ticker === t)
  const tickers = [...new Set(decodeURIComponent(list).toUpperCase().split(/[+, ]/).filter(known))].slice(0, MAX_PICKED)
  const key = tickers.join('+')
  const to = (t: string[]) => { set({ picked: t }); go(t.length ? `/compare/${t.join('+')}` : '/compare') }
  // Opening the page without a list brings back the last choice; opening a link makes it the current one
  useEffect(() => {
    if (!key && s.picked.some(known)) go(`/compare/${s.picked.filter(known).join('+')}`, { replace: true })
    else if (key && key !== s.picked.join('+')) set({ picked: key.split('+') })
  }, [key]) // eslint-disable-line
  const loaded = useReits(tickers)
  const groups = useGroups(ix)
  const items = tickers.flatMap<Item>((t, i) => { const d = loaded[t]; if (d?.state !== 'ready') return []; const a = assumptionsFor(d.data, s); return [{ r: d.data, a, v: valueReit(d.data, a), color: SERIES[i]!, peer: peerAverage(groups, t) }] })
  const failed = tickers.filter((t) => loaded[t]?.state === 'error')
  const ready = tickers.length >= 2 && items.length >= 2
  return (
    <>
      {ready && <LocalNav name={<b>{tickers.join(', ')}</b>} items={NAV}><ExportButton /></LocalNav>}
      <div className="wrap compare">
        <header className="page-head" id="overview">
          <h1>Compare</h1>
          <p className="no-print">{`Pick any two to five REITs. Each keeps its own cap rate, because different buildings call for different returns.`}</p>
          {ready && <p className="print-only fine">{`Assumptions: ${items.map((x) => `${x.r.ticker} at ${fmtPct(x.a.capRate, 2)}, price ${fmtUsd(x.r.price.close)} on ${fmtDate(x.r.price.date)}, balance sheet of ${fmtDate(x.r.quarterEnd)}`).join('; ')}.`}</p>}
        </header>
        <div className="picker no-print">
          {tickers.map((t, i) => <span className="tag" key={t}><i style={{ background: SERIES[i] }} /><span translate="no">{t}</span><button onClick={() => to(tickers.filter((x) => x !== t))} aria-label={`Remove ${t}`}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8" /></svg></button></span>)}
          {tickers.length < MAX_PICKED && <SearchBox reits={ix.reits.filter((r) => !tickers.includes(r.ticker))} onPick={(r) => to([...tickers, r.ticker])} big placeholder={tickers.length ? 'Add another REIT' : 'Add a REIT'} />}
          {tickers.length > 0 && <button className="link" onClick={() => to([])}>Clear</button>}
        </div>
        {tickers.length < 2 && <Start ix={ix} one={tickers.length === 1} mine={s.mine.filter((t) => known(t) && !tickers.includes(t))} add={(t) => to([...tickers, t])} all={to} />}
        {failed.length > 0 && <p className="warn">{`${failed.join(', ')} did not load.`}</p>}
        {ready && <View items={items} />}
      </div>
    </>
  )
}

/** Nothing is suggested by name. The groups come from the data: the three largest of each property type. */
function Start({ ix, one, mine, add, all }: { ix: DataIndex; one: boolean; mine: string[]; add: (t: string) => void; all: (t: string[]) => void }) {
  const s = useStore()
  const groups = useMemo(() => {
    const by = new Map<string, { t: string; cap: number }[]>()
    for (const r of ix.reits as ReitSummary[]) if (r.category === 'equity') { const cap = valueReit(r, assumptionsFor(r, s)).marketCap.value; if (cap) by.set(r.sector, [...(by.get(r.sector) ?? []), { t: r.ticker, cap }]) }
    return [...by].filter(([, l]) => l.length >= 3).map(([name, l]) => ({ name, t: l.sort((a, b) => b.cap - a.cap).slice(0, 3).map((x) => x.t) })).sort((a, b) => a.name.localeCompare(b.name))
  }, [ix]) // eslint-disable-line
  return (
    <div className="card start">
      {mine.length > 0 && <><h2>From My REITs</h2><div className="ideas">{mine.map((t) => <button key={t} className="btn" onClick={() => add(t)} translate="no">{t}</button>)}</div></>}
      {one ? <p className="muted">Add one more to compare.</p> : <><h2>Or start with the three largest of a property type</h2><div className="ideas">{groups.map((g) => <button key={g.name} className="btn" onClick={() => all(g.t)}>{g.name}<small translate="no">{g.t.join(', ')}</small></button>)}</div></>}
    </div>
  )
}

const NAV: [string, string][] = [['overview', 'Overview'], ['table', 'Side by side'], ['sensitivity', 'Sensitivity'], ['math', 'Math'], ['points', 'Both sides'], ['pitch', 'Pitch'], ['gaps', 'Gaps']]

function View({ items }: { items: Item[] }) {
  const { basis } = useStore()
  const nav = items.filter((x) => x.v.applicable)
  const shift = (bps: number) => nav.forEach((x) => setCap(x.r.ticker, Math.round((x.a.capRate + bps / 1e4) * 1e5) / 1e5))
  const reset = () => set((s) => { const caps = { ...s.caps }, customOn = { ...s.customOn }; items.forEach((x) => { delete caps[x.r.ticker]; delete customOn[x.r.ticker] }); return { caps, customOn } })
  const each = (f: (x: Item) => ReactNode, list = items) => <div className="multi">{list.map((x) => <div key={x.r.ticker} className="multi-col"><h3 className="co"><i style={{ background: x.color }} /><span translate="no">{nameOf(x.r)}</span><small translate="no">{x.r.ticker}</small></h3>{f(x)}</div>)}</div>
  const evidence = items.filter((x) => x.r.curated?.evidence)
  const notes = items.filter((x) => x.r.curated)
  return (
    <>
      {nav.length > 0 && <div className="cmp-ctl no-print">
        <Segmented label="NOI basis" value={basis} onChange={(b) => set({ basis: b, customOn: {} })} options={[{ v: 'quarter', label: 'Quarter × 4' }, { v: 'ltm', label: 'Last 12 months' }]} />
        <div className="shift-both"><span>Move every cap rate</span><button className="btn" onClick={() => shift(-25)}>−25 bps</button><button className="btn" onClick={() => shift(25)}>+25 bps</button><button className="link" onClick={reset}>Reset</button></div>
      </div>}
      <section className="multi" aria-label="At a glance">
        {items.map((x) => (
          <div className="card duo-card" key={x.r.ticker}>
            <h2><i style={{ background: x.color }} /><Link href={`/reit/${x.r.ticker}`}>{x.r.ticker}</Link><span translate="no">{x.r.name}</span></h2>
            <PriceLine r={x.r} />
            {x.v.applicable ? <>
              <div className="duo-nav"><div><span className="hero-label">NAV per share</span><strong>{fmtUsd(x.v.navPerShare.value)}</strong></div><Gap c={x.v.premium} size="lg" /></div>
              <CapRuler r={x.r} cap={x.a.capRate} implied={x.v.impliedCap} premium={x.v.premium} average={x.peer?.average ?? null} />
            </> : <div className="duo-nav"><div><span className="hero-label">Book value per share</span><strong>{fmtUsd(x.r.bookPerShare.v)}</strong></div><span className="gap gap-flat gap-lg">{`${fmtMult(x.v.priceToBook.value, 2)} book`}</span></div>}
          </div>
        ))}
      </section>
      <Readout items={nav} />

      <Section id="table" title="Side by side" sub="Click a number to see where it comes from, or why it is missing."><Table items={items} /></Section>
      <section className="cmp-charts" aria-label="Charts">
        <Chart items={items} title="Price vs. NAV" get={(x) => x.v.premium} f={(n) => fmtSignedPct(n, 0)} />
        <Chart items={items} title="Implied cap rate" get={(x) => x.v.impliedCap} f={(n) => fmtPct(n, 2)} />
        <Chart items={items} title="Price to FFO" get={(x) => x.v.pFfo} f={fmtMult} />
        <Chart items={items} title="Net debt to EBITDAre" get={(x) => d2c(x.r.netDebtToEbitdare)} f={fmtMult} />
        {items.every((x) => x.r.sameStoreNoiGrowth.v !== null) ? <Chart items={items} title="Same-property NOI growth" get={(x) => d2c(x.r.sameStoreNoiGrowth)} f={fmtSignedPct} /> : <Chart items={items} title="Total NOI growth, year over year" get={(x) => d2c(x.r.noiGrowthYoY)} f={fmtSignedPct} />}
        <Chart items={items} title="Dividend yield" get={(x) => x.v.dividendYield} f={fmtPct} />
      </section>

      {nav.length > 0 && <>
        <Section id="sensitivity" title="How much room for error" sub="Every company on one scale: how far the price is above or below NAV as the cap rate moves away from your number. Where a line crosses zero, the market agrees with you.">
          <div className="card"><Crossing items={nav} /></div>
          {each((x) => <div className="card"><SensitivityTable v={x.v} r={x.r} compact peer={x.peer} /></div>, nav)}
        </Section>
        <Section id="math" title="NAV, line by line" sub="Click a number to open the filing.">{each((x) => <div className="card"><Bridge r={x.r} v={x.v} a={x.a} /></div>, nav)}</Section>
        {evidence.length > 0 && <Section id="evidence" title="What supports the cap rate" sub="Deals the companies have done or disclosed.">{each((x) => <Evidence r={x.r} v={x.v} />, evidence)}</Section>}
      </>}

      <Section id="points" title="Both sides" sub="Built from the numbers on file, with the same rules for every company.">
        {each((x) => { const b = bullBear(x.r, x.v); return <div className="stack"><Side title="A buyer would say" pts={b.bull.map((p) => p.text)} empty="The numbers available do not make a strong case to buy." /><Side title="A seller would say" pts={b.bear.map((p) => p.text)} empty="The numbers available do not make a strong case to sell." /></div> })}
        {notes.length > 0 && <div className="notes-in"><h3 className="sub">{"From the companies' own reports, read by hand"}</h3>{each((x) => <Notes r={x.r} />, notes)}</div>}
      </Section>

      {nav.length > 0 && <Section id="pitch" title="Say it out loud" sub="Three sentences per company, rewritten from the assumptions on this page. Settle the cap rate before you memorize them.">
        <div className="multi">{nav.map((x) => <Script key={x.r.ticker} x={x} />)}</div>
      </Section>}
      <Gaps items={items} each={each} />
      <Section id="sources" title="Sources">{each((x) => <SourcesSection r={x.r} bare />)}</Section>
    </>
  )
}

/** What the math says, always conditional on the cap rates. */
function Readout({ items }: { items: Item[] }) {
  const ok = items.filter((x) => x.v.premium.value !== null && x.v.impliedCap.value !== null)
  if (ok.length < 2) return items.length ? <div className="card readout"><p className="muted">Fewer than two of these have a price and a NAV, so they cannot be ranked. The table below still compares everything else.</p></div> : null
  const ranked = [...ok].sort((a, b) => a.v.premium.value! - b.v.premium.value!)
  const best = ranked[0]!
  const d = navPerShareDelta(best.v.inputs, 25).value
  const rough = ok.flatMap((x) => { const why = rankIssue(x.r); return why ? [`${nameOf(x.r)} (${lower(why)})`] : [] })
  const out = items.filter((x) => !ok.includes(x)).map((x) => nameOf(x.r))
  return (
    <section className="card readout" aria-label="What the math says">
      <h2>{headline(ok.map((x) => ({ name: nameOf(x.r), premium: x.v.premium.value!, stressed: stressedPremium(x.r, x.v) })))}</h2>
      <p className="readout-sub">On your cap rates. It says where the price is cheap against the buildings, not which stock to buy.</p>
      <ol>{ranked.map((x) => (
        <li key={x.r.ticker}><span className="readout-id"><i style={{ background: x.color }} /><b translate="no">{x.r.ticker}</b></span>
          <span>{`${fmtPct(x.a.capRate, 2)} cap rate: ${against(x.v.premium.value!, 1)}. ${cushion(x.v.impliedCap.value!, x.a.capRate)}`}</span></li>
      ))}</ol>
      {ok.map((x) => {
        const t = x.r.curated?.stress, p = stressedPremium(x.r, x.v)
        return t && p !== null ? <p key={x.r.ticker} className="readout-test"><b>{`A cost to test at ${nameOf(x.r)}.`}</b>{` ${t.text} (`}<a href={t.url} target="_blank" rel="noreferrer">{t.source}</a>{`). Charge it and the stock goes from ${against(x.v.premium.value!, 1)} to ${against(p, 1)}.`}</p> : null
      })}
      {d !== null && best.r.price.close && <p>{`At ${nameOf(best.r)}, 25 basis points move NAV by ${fmtUsd(Math.abs(d))} a share, or ${fmtPct(Math.abs(d) / best.r.price.close)} of the price.`}</p>}
      {rough.length > 0 && <p className="warn">{`Treat as rough: ${rough.join(', ')}.`}</p>}
      {out.length > 0 && <p className="warn">{`Not ranked, because the NAV or the price is missing: ${out.join(', ')}.`}</p>}
    </section>
  )
}

const d2c = (d: { v: number | null; why?: string }) => ({ value: d.v, ...(d.why ? { reason: d.why } : {}) })
function Chart({ items, title, get, f }: { items: Item[]; title: string; get: (x: Item) => { value: number | null; reason?: string }; f: (v: number) => string }) {
  const rows = items.map((x) => { const c = get(x); return { id: x.r.ticker, label: x.r.ticker, v: c.value, color: x.color, ...(c.reason ? { why: c.reason } : {}) } })
  if (rows.every((r) => r.v === null)) return null
  return <figure className="card"><figcaption>{title}</figcaption><Bars f={f} rows={rows} /></figure>
}

function Table({ items }: { items: Item[] }) {
  const row = (label: string, cell: (x: Item) => ReactNode) => <tr key={label}><th scope="row">{label}</th>{items.map((x) => <td key={x.r.ticker}>{cell(x)}</td>)}</tr>
  const num = (label: string, get: (x: Item) => Parameters<typeof Num>[0]['d'], f: (v: number | null) => string) => row(label, (x) => <Num d={get(x)} f={f} title={`${label}, ${x.r.ticker}`} sources={x.r.sources} short />)
  const calc = (label: string, get: (x: Item) => { value: number | null; reason?: string }, f: (v: number | null) => string, note: string) => num(label, (x) => calcDatum(get(x), note), f)
  return (
    <div className="card scroll">
      <table className="cmp">
        <thead><tr><th scope="col"><span className="sr">Measure</span></th>{items.map((x) => <th scope="col" key={x.r.ticker} translate="no"><i style={{ background: x.color }} />{x.r.ticker}</th>)}</tr></thead>
        <tbody>
          {row('Property type', (x) => x.r.subsector)}
          {row('Quarter', (x) => x.r.quarterLabel)}
          {row('Cap rate used', (x) => (x.v.applicable ? fmtPct(x.a.capRate, 2) : 'n/a'))}
          {calc('NAV per share', (x) => x.v.navPerShare, fmtUsd, 'NAV divided by diluted shares and units')}
          {row('Share price', (x) => fmtUsd(x.r.price.close))}
          {row('Price vs. NAV', (x) => <Gap c={x.v.premium} />)}
          {calc('Implied cap rate', (x) => x.v.impliedCap, (v) => fmtPct(v, 2), 'The cap rate at which NAV equals the share price')}
          {num('FFO per share, quarter', (x) => x.r.ffoPerShareQ, fmtUsd)}
          {num('Core FFO per share, quarter', (x) => x.r.coreFfoPerShareQ, fmtUsd)}
          {num('AFFO per share, quarter', (x) => x.r.affoPerShareQ, fmtUsd)}
          {calc('Price to FFO', (x) => x.v.pFfo, fmtMult, 'Price over twelve-month FFO per share')}
          {calc('Price to AFFO', (x) => x.v.pAffo, fmtMult, 'Price over twelve-month AFFO per share')}
          {calc('Dividend yield', (x) => x.v.dividendYield, fmtPct, 'Annualized dividend over price')}
          {num('Same-property NOI growth', (x) => x.r.sameStoreNoiGrowth, fmtSignedPct)}
          {num('Total NOI growth', (x) => x.r.noiGrowthYoY, fmtSignedPct)}
          {num('Occupancy', (x) => x.r.occupancy, fmtPct)}
          {num('Net debt', (x) => x.r.netDebt, fmtBig)}
          {num('Net debt to EBITDAre', (x) => x.r.netDebtToEbitdare, fmtMult)}
          {num('Interest coverage', (x) => x.r.interestCoverage, fmtMult)}
          {num('Average debt maturity', (x) => x.r.debtMaturityYears, (v) => (v === null ? 'n/a' : `${fmtNum(v, 1)} years`))}
          {calc('Market cap', (x) => x.v.marketCap, fmtBig, 'Price times diluted shares and units')}
          {num('Shares and units', (x) => x.r.units, (v) => (v === null ? 'n/a' : `${fmtNum(v / 1e6, 1)}M`))}
        </tbody>
      </table>
    </div>
  )
}

function Crossing({ items }: { items: Item[] }) {
  const pts = (x: Item) => {
    const out: { x: number; y: number }[] = []
    for (let bps = -150; bps <= 150; bps += 12.5) {
      const p = premiumToNav(x.r.price.close, computeNav({ ...x.v.inputs, capRate: x.a.capRate + bps / 1e4 }).navPerShare).value
      if (p !== null && p < 1.5) out.push({ x: bps, y: p })
    }
    return out
  }
  const series = items.map((x) => ({ id: x.r.ticker, name: x.r.ticker, color: x.color, pts: pts(x) })).filter((s) => s.pts.length > 1)
  if (!series.length) return <Empty why="NAV could not be calculated for any of these companies." />
  return <LineChart series={series} zero height={320} xTicks={[-150, -100, -50, 0, 50, 100, 150]} xFmt={(b) => (b === 0 ? 'you' : `${b > 0 ? '+' : '−'}${fmtNum(Math.abs(b), b % 1 ? 1 : 0)} bps`)} yFmt={(y) => fmtSignedPct(y, 0)} tipFmt={(y) => `${fmtPctAbs(y)} ${y < 0 ? 'below' : 'above'} NAV`} hRef={{ y: 0, label: 'price equals NAV' }} label="Premium or discount to NAV as the cap rate moves away from the assumption" />
}

function Script({ x }: { x: Item }) {
  const lines = oralPitch(x.r, x.v, x.a.basis)
  const push = followUp(x.r, x.v)
  const [done, setDone] = useState(false)
  const copy = () => navigator.clipboard?.writeText(lines.join(' ')).then(() => { setDone(true); setTimeout(() => setDone(false), 1800) }, () => {})
  return (
    <div className="card script"><h3 className="co"><i style={{ background: x.color }} /><span translate="no">{nameOf(x.r)}</span><small translate="no">{x.r.ticker}</small></h3>
      {!lines.length ? <p className="muted">Without a NAV or a price there is nothing to defend.</p> : <>
        <ol>{lines.map((l) => <li key={l}><span>{l}</span></li>)}</ol>
        {push && <div className="push"><h4>If they push back</h4><p>{push}</p></div>}
        <button className="btn no-print" onClick={copy}>{done ? 'Copied' : 'Copy'}</button>
      </>}
    </div>
  )
}

/** Gaps every company shares come once. Only the ones that differ are listed by company. */
function Gaps({ items, each }: { items: Item[]; each: (f: (x: Item) => ReactNode, list?: Item[]) => ReactNode }) {
  const all = items.map((x) => [...(x.r.curated?.gaps ?? []), ...caveatsFor(x.r, x.a)] as Caveat[])
  const same = all[0]!.filter((c) => all.every((l) => l.some((o) => o.text === c.text)))
  const own = new Map(items.map((x, i) => [x.r.ticker, all[i]!.filter((c) => !same.some((o) => o.text === c.text))]))
  const some = items.filter((x) => own.get(x.r.ticker)!.length)
  return (
    <Section id="gaps" title="Questions they may ask" sub="Every one of these is a real gap in the math above.">
      {same.length > 0 && <><h3 className="sub">All of them</h3><Caveats list={same} /></>}
      {some.length > 0 && <div className="gaps-own">{each((x) => <Caveats list={own.get(x.r.ticker)!} />, some)}</div>}
    </Section>
  )
}
