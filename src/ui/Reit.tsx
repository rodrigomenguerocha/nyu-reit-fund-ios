import { useEffect, useState, type ReactNode } from 'react'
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
import { CapRuler, Gap, lower } from './controls.tsx'
import { useReit } from './data.ts'
import { Evidence } from './Evidence.tsx'
import { change } from './Home.tsx'
import { Num, calcDatum } from './Source.tsx'
import { assumptionsFor, useStore } from './store.ts'
import { Bridge, BridgeMissing, navHistory, NoiBasisPicker, Sensitivity } from './valuationParts.tsx'

export function Reit({ ticker, ix }: { ticker: string; ix: DataIndex }) {
  const d = useReit(ticker)
  if (d.state === 'loading') return <Loading what={`Loading ${ticker}`} />
  if (d.state === 'error') {
    const out = ix.excluded.find((e) => e.ticker === ticker)
    return d.missing
      ? <Failure title={`${ticker} is not covered`}>{out ? `${out.why}. ` : 'Check the ticker or search by company name. '}<Link href="/">See all REITs</Link></Failure>
      : <Failure title={`${ticker} did not load`} retry={d.retry}>Check the connection to the server and try again.</Failure>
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
      {r.price.close === null ? <span className="num-na">Price unavailable. {r.price.why}.</span> : <><b>{fmtUsd(r.price.close)}</b> {c !== null && <span className={c > 0 ? 'pos' : c < 0 ? 'neg' : ''}>{fmtSignedPct(c, 2)}</span>} <span className="muted">close, {fmtDate(r.price.date)}</span></>}
    </p>
  )
}

/** Second bar of the page, like a product page: name, sections and the main action. */
export function LocalNav({ name, items, children }: { name: ReactNode; items: [string, string][]; children?: ReactNode }) {
  const [on, setOn] = useState(items[0]?.[0])
  useEffect(() => {
    const f = () => {
      let cur = items[0]?.[0]
      for (const [id] of items) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < 160) cur = id }
      setOn(cur)
    }
    f()
    addEventListener('scroll', f, { passive: true })
    return () => removeEventListener('scroll', f)
  }, [items])
  return (
    <div className="local no-print"><div className="wrap local-in">
      <span className="local-name">{name}</span>
      <div className="local-links">{items.map(([id, t]) => <button key={id} aria-current={on === id ? 'true' : undefined} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{t}</button>)}</div>
      <div className="local-act">{children}</div>
    </div></div>
  )
}

const EQUITY_NAV: [string, string][] = [['overview', 'Overview'], ['math', 'NAV math'], ['sensitivity', 'Sensitivity'], ['trends', 'Trends'], ['metrics', 'Metrics'], ['gaps', 'Gaps'], ['sources', 'Sources']]
const MORTGAGE_NAV: [string, string][] = [['overview', 'Overview'], ['trends', 'Trends'], ['metrics', 'Metrics'], ['gaps', 'Gaps'], ['sources', 'Sources']]

function Page({ r }: { r: ReitDetail }) {
  const s = useStore()
  const a = assumptionsFor(r, s)
  const v = valueReit(r, a)
  const bb = bullBear(r, v)
  const gaps = [...caveatsFor(r, a), ...(r.curated?.gaps ?? [])]
  return (
    <>
      <LocalNav name={<>{r.ticker}<small>{r.name}</small></>} items={v.applicable ? EQUITY_NAV : MORTGAGE_NAV}>
        <Link className="btn btn-quiet" href={`/compare/${r.ticker}`}>Compare</Link><button className="btn btn-main" onClick={() => print()}>Export PDF</button>
      </LocalNav>
      <article className="wrap reit">
        <header className="reit-head" id="overview">
          <p className="eyebrow">{r.exchange}: {r.ticker}</p>
          <h1>{r.name}</h1>
          <PriceLine r={r} />
          <p className="muted reit-meta">{r.sector === r.subsector ? r.sector : `${r.sector}, ${lower(r.subsector)}`}. Last reported quarter: {r.quarterLabel}, ended {fmtDate(r.quarterEnd)}, filed {fmtDate(r.filedAt)}. Data collected {fmtDate(r.updatedAt)}.</p>
        </header>

        {v.applicable ? <Hero r={r} v={v} a={a} /> : <MortgageHero r={r} v={v} />}

        <section className="sides" aria-label="Both sides">
          <Side title="A buyer would say" pts={r.curated ? [...bb.bull.filter((p) => p.price).map((p) => p.text), ...r.curated.strengths.map((p) => p.text)].slice(0, 3) : bb.bull.map((p) => p.text)} empty="The numbers available do not make a strong case to buy." />
          <Side title="A seller would say" pts={r.curated ? [...bb.bear.filter((p) => p.price).map((p) => p.text), ...r.curated.weaknesses.map((p) => p.text)].slice(0, 3) : bb.bear.map((p) => p.text)} empty="The numbers available do not make a strong case to sell." />
        </section>

        {v.applicable && <>
          <Section id="math" title="How the NAV adds up" sub="Click any number to see the filing it came from. Switch a line off to see what it is worth."><div className="card"><Bridge r={r} v={v} a={a} /></div><BridgeMissing r={r} /></Section>
          {r.curated?.evidence && <Section id="evidence" title="Is that cap rate reasonable?" sub="Deals the company itself has done or disclosed."><Evidence r={r} v={v} /></Section>}
          <Section id="sensitivity" title="What if the cap rate is wrong?"><Sensitivity r={r} v={v} /></Section>
          <Section id="history" title="Price against NAV" sub={`Your ${fmtPct(a.capRate, 2)} cap rate applied to every quarter. It shows how NOI, debt and share count moved, not what investors demanded at the time.`}>
            <div className="card"><PriceVsNav price={r.priceHistory} nav={navHistory(r, a)} capRate={a.capRate} /></div>
          </Section>
        </>}

        <Trends r={r} />
        <Metrics r={r} v={v} />
        <Section id="gaps" title="Where this math can mislead" sub="What it simplifies, and which way that pushes the result.">
          <Caveats list={gaps} />
        </Section>
        <SourcesSection r={r} />
      </article>
    </>
  )
}

export function Caveats({ list }: { list: ReturnType<typeof caveatsFor> }) {
  return <ul className="caveats">{list.map((c) => <li key={c.id}><h3>{c.title}</h3><p>{c.text}</p>{c.effect !== 'unclear' && <span className="effect">{c.effect === 'inflates' ? 'Makes NAV look too high' : 'Makes NAV look too low'}</span>}</li>)}</ul>
}

function Hero({ r, v, a }: { r: ReitDetail; v: Valuation; a: Assumptions }) {
  const S = r.sources
  return (
    <>
      <section className="card hero" aria-label="Summary">
        <div className="hero-main">
          <p className="hero-label">Estimated NAV per share</p>
          <p className="hero-num">{v.navPerShare.value === null ? <Num d={{ v: null, why: v.navPerShare.reason }} f={fmtUsd} title="NAV per share" /> : fmtUsd(v.navPerShare.value)}</p>
          <Gap c={v.premium} size="lg" />
          <p className="verdict">{verdict(v)}</p>
        </div>
        <div className="hero-ctl">
          <CapRuler r={r} cap={a.capRate} implied={v.impliedCap} premium={v.premium} />
          <NoiBasisPicker r={r} />
        </div>
      </section>
      <dl className="facts">
        <Fact k="FFO per share"><Num d={r.ffoPerShareQ} f={fmtUsd} title={`FFO per share, ${r.quarterLabel}`} sources={S} /><small>{r.quarterLabel}</small></Fact>
        <Fact k="Price to FFO"><Num d={calcDatum(v.pFfo, 'Price divided by twelve-month FFO per share', r.ffoPerShareLtm)} f={fmtMult} title="Price to FFO" sources={S} /><small>last 12 months</small></Fact>
        <Fact k="Dividend yield"><Num d={calcDatum(v.dividendYield, r.dividendAnnual.note ?? 'Annualized dividend over price', r.dividendAnnual)} f={fmtPct} title="Dividend yield" sources={S} /><small>{r.dividendAnnual.v !== null ? `${fmtUsd(r.dividendAnnual.v)} a year` : ''}</small></Fact>
        <Fact k="Market cap"><Num d={calcDatum(v.marketCap, 'Price times diluted shares and units', r.units)} f={fmtBig} title="Market cap" sources={S} /><small>{r.units.v !== null ? `${fmtNum(r.units.v / 1e6, 1)}M shares and units` : ''}</small></Fact>
        <Fact k="Enterprise value"><Num d={calcDatum(v.enterpriseValue, 'Market cap plus net debt, preferred stock and outside partners', r.units, r.netDebt)} f={fmtBig} title="Enterprise value" sources={S} /><small>equity plus net debt</small></Fact>
        <Fact k="Net debt"><Num d={r.netDebt} f={fmtBig} title="Net debt" sources={S} /><small>{r.netDebtToEbitdare.v !== null ? `${fmtMult(r.netDebtToEbitdare.v)} EBITDAre` : ''}</small></Fact>
      </dl>
    </>
  )
}

function MortgageHero({ r, v }: { r: ReitDetail; v: Valuation }) {
  return (
    <>
      <section className="card hero hero-mortgage" aria-label="Summary">
        <div className="hero-main">
          <p className="hero-label">Book value per share</p>
          <p className="hero-num"><Num d={r.bookPerShare} f={fmtUsd} title="Book value per share" sources={r.sources} /></p>
          <p className="verdict">{v.priceToBook.value !== null ? `The stock trades at ${fmtMult(v.priceToBook.value, 2)} book. ` : ''}{guideFor('mortgage').fitNote}</p>
        </div>
      </section>
      <dl className="facts facts-3">
        <Fact k="Dividend yield"><Num d={calcDatum(v.dividendYield, r.dividendAnnual.note ?? '', r.dividendAnnual)} f={fmtPct} title="Dividend yield" sources={r.sources} /></Fact>
        <Fact k="Market cap"><Num d={calcDatum(v.marketCap, 'Price times diluted shares', r.units)} f={fmtBig} title="Market cap" sources={r.sources} /></Fact>
        <Fact k="Net debt"><Num d={r.netDebt} f={fmtBig} title="Net debt" sources={r.sources} /></Fact>
      </dl>
    </>
  )
}

const Fact = ({ k, children }: { k: string; children: ReactNode }) => <div><dt>{k}</dt><dd>{children}</dd></div>

export function Side({ title, pts, empty }: { title: string; pts: string[]; empty: string }) {
  return <div className="card side"><h2>{title}</h2>{pts.length ? <ul>{pts.map((p) => <li key={p}>{p}</li>)}</ul> : <p className="muted">{empty}</p>}</div>
}

function Trends({ r }: { r: ReitDetail }) {
  const q = r.quarters.slice(-12)
  const col = (k: QuarterField) => q.map((x) => ({ label: x.label, v: x.d[k]?.v ?? null }))
  const lastWhy = (k: QuarterField) => `${(q.at(-1)?.d[k]?.why ?? 'Fewer than two quarters have this number').replace(/\.$/, '')}.`
  const M = r.category === 'mortgage'
  const bigAxis = (v: number) => fmtBig(v, false)
  const rows: [string, QuarterField, (v: number | null) => string][] = [['NOI', 'noi', fmtBig], ['FFO per share', 'ffoPerShare', fmtUsd], ['Core FFO per share', 'coreFfoPerShare', fmtUsd], ['AFFO per share', 'affoPerShare', fmtUsd], ['Net debt', 'netDebt', fmtBig], ['Shares and units', 'totalUnits', (v) => (v === null ? 'n/a' : `${fmtNum(v / 1e6, 1)}M`)], ['Dividend per share', 'dividendPerShare', fmtUsd]]
  return (
    <Section id="trends" title="Quarter by quarter">
      <div className="trio">
        {!M && <figure className="card"><figcaption>Quarterly NOI</figcaption><Columns data={col('noi')} yFmt={bigAxis} tipFmt={fmtBig} label="NOI by quarter" why={lastWhy('noi')} /></figure>}
        {!M && <figure className="card"><figcaption>FFO per share</figcaption><Columns data={col('ffoPerShare')} yFmt={(v) => fmtNum(v, 2)} tipFmt={fmtUsd} label="FFO per share by quarter" why={lastWhy('ffoPerShare')} /></figure>}
        <figure className="card"><figcaption>Net debt</figcaption><Columns data={col('netDebt')} yFmt={bigAxis} tipFmt={fmtBig} label="Net debt by quarter" why={lastWhy('netDebt')} /></figure>
        {M && <figure className="card"><figcaption>Dividend per share</figcaption><Columns data={col('dividendPerShare')} yFmt={(v) => fmtNum(v, 2)} tipFmt={fmtUsd} label="Dividend per share by quarter" why={lastWhy('dividendPerShare')} /></figure>}
      </div>
      <details className="table-view"><summary>Show as a table, with a source on each number</summary>
        <div className="scroll card"><table className="qtable"><thead><tr><th scope="col">Measure</th>{q.map((x) => <th scope="col" key={x.end}>{x.label}</th>)}</tr></thead>
          <tbody>{rows.filter(([, k]) => !M || !['noi', 'ffoPerShare', 'coreFfoPerShare', 'affoPerShare'].includes(k)).map(([n, k, f]) => <tr key={k}><th scope="row">{n}</th>{q.map((x) => <td key={x.end}>{x.d[k]?.v != null ? <Num d={x.d[k]!} f={f} title={`${n}, ${x.label}`} sources={r.sources} /> : <span className="num-na" title={x.d[k]?.why}>n/a</span>}</td>)}</tr>)}</tbody></table></div>
      </details>
    </Section>
  )
}

function Metrics({ r, v }: { r: ReitDetail; v: Valuation }) {
  const S = r.sources
  const M = r.category === 'mortgage'
  const m = (k: string, d: Datum, f: (v: number | null) => string) => ({ k, d, f })
  const pct0 = (x: number | null) => fmtPct(x, 0)
  const groups = [
    { t: 'Earnings per share', rows: [
      m('FFO, last 12 months', r.ffoPerShareLtm, fmtUsd), m('Core FFO, quarter', r.coreFfoPerShareQ, fmtUsd), m('Core FFO, last 12 months', r.coreFfoPerShareLtm, fmtUsd), m('AFFO, quarter', r.affoPerShareQ, fmtUsd), m('AFFO, last 12 months', r.affoPerShareLtm, fmtUsd),
      m('FFO growth, year over year', r.ffoGrowthYoY, fmtSignedPct),
    ] },
    { t: 'Multiples and dividend', rows: [
      m('Price to annualized quarterly FFO', calcDatum(priceMultiple(r.price.close, r.ffoPerShareQ.v === null ? null : r.ffoPerShareQ.v * 4), 'Price over quarterly FFO times four', r.ffoPerShareQ), fmtMult),
      m('Price to Core FFO', calcDatum(v.pCoreFfo, 'Price over twelve-month Core FFO', r.coreFfoPerShareLtm), fmtMult), m('Price to AFFO', calcDatum(v.pAffo, 'Price over twelve-month AFFO', r.affoPerShareLtm), fmtMult),
      m('Payout, share of FFO', calcDatum(payoutRatio(r.dividendAnnual.v, r.ffoPerShareLtm.v), 'Annualized dividend over twelve-month FFO', r.dividendAnnual, r.ffoPerShareLtm), pct0),
      m('Payout, share of AFFO', calcDatum(payoutRatio(r.dividendAnnual.v, r.affoPerShareLtm.v, 'AFFO'), 'Annualized dividend over twelve-month AFFO', r.dividendAnnual, r.affoPerShareLtm), pct0),
    ] },
    { t: 'Operations', rows: [
      m('Same-property NOI growth', r.sameStoreNoiGrowth, fmtSignedPct), m('Total NOI growth', r.noiGrowthYoY, fmtSignedPct), m('Occupancy', r.occupancy, fmtPct), m('Rent change on new and renewed leases', r.leasingSpread, fmtSignedPct),
    ] },
    { t: 'Debt', rows: [
      m('Net debt to EBITDAre', r.netDebtToEbitdare, fmtMult), m('Interest coverage', r.interestCoverage, fmtMult), m('Unsecured share of debt', r.unsecuredPct, pct0), m('Average debt maturity', r.debtMaturityYears, (x) => (x === null ? 'n/a' : `${fmtNum(x, 1)} years`)),
    ] },
  ]
  const filed = r.quarters.slice(-12).map((x) => ({ label: x.label, v: x.d.dividendPerShare?.v ?? null }))
  const divs = filed.some((d) => d.v !== null) ? filed : r.dividends.slice(-12).map((d) => ({ label: d.d.slice(2, 7).replace('-', '/'), v: d.v as number | null }))
  return (
    <Section id="metrics" title="The rest of the numbers" sub="Where it says unavailable, click to see why.">
      <div className="metric-groups">
        {groups.filter((g) => !M || g.t === 'Debt').map((g) => (
          <div key={g.t} className="card"><h3>{g.t}</h3><dl>{g.rows.map((x) => <div key={x.k}><dt>{x.k}</dt><dd><Num d={x.d} f={x.f} title={x.k} sources={S} /></dd></div>)}</dl></div>
        ))}
      </div>
      {!M && <figure className="card divs"><figcaption>Dividend per share</figcaption>{divs.length ? <Columns data={divs} yFmt={(x) => fmtNum(x, 2)} tipFmt={fmtUsd} label="Dividend per share" height={170} why="Fewer than two dividends on record." /> : <Empty why="Neither the filings nor the price source show a dividend for this company." />}</figure>}
    </Section>
  )
}

export function SourcesSection({ r, bare }: { r: ReitDetail; bare?: boolean }) {
  const used = new Map<string, ReitDetail['sources'][number]>()
  for (const s of r.sources) { const k = s.accn ?? s.url ?? s.label; if (!used.has(k)) used.set(k, s) }
  const list = [...used.values()].sort((a, b) => (b.filed ?? '9').localeCompare(a.filed ?? '9')).slice(0, bare ? 8 : 14)
  const body = <ul className="card sources">{list.map((s) => <li key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a><span>{s.accn ?? ''}</span><span className="muted">{s.filed ? `filed ${fmtDate(s.filed)}` : `collected ${fmtDate(s.collectedAt)}`}</span></li>)}</ul>
  return bare ? body : <Section title="Sources" sub={`SEC CIK ${r.cik}. Collected ${fmtDate(r.updatedAt)}.`} id="sources">{body}</Section>
}
