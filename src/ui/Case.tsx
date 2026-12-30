import { useState, type ReactNode } from 'react'
import { Link } from 'wouter'
import { followUp, oralPitch, stressedPremium } from '../core/caseScript.ts'
import { caveatsFor } from '../core/caveats.ts'
import { fmtDate, fmtMult, fmtNum, fmtPct, fmtPctAbs, fmtSignedPct, fmtUsd } from '../core/format.ts'
import { computeNav, navPerShareDelta, premiumToNav } from '../core/nav.ts'
import type { CuratedPoint, DataIndex, ReitDetail } from '../core/types.ts'
import { valueReit, type Assumptions, type Valuation } from '../core/valuation.ts'
import { Failure, Loading } from './App.tsx'
import { Empty, LineChart } from './charts.tsx'
import { CapRuler, Gap, Segmented } from './controls.tsx'
import { useReits } from './data.ts'
import { Evidence } from './Evidence.tsx'
import { Caveats, LocalNav, PriceLine, Section, SourcesSection } from './Reit.tsx'
import { Num } from './Source.tsx'
import { assumptionsFor, set, setCap, useStore } from './store.ts'
import { Bridge, SensitivityTable } from './valuationParts.tsx'

const PAIR = ['CUZ', 'ESS'] as const
const COLOR: Record<string, string> = { CUZ: 'var(--s1)', ESS: 'var(--s2)' }
interface Item { r: ReitDetail; a: Assumptions; v: Valuation; color: string; short: string }

export function Case({ ix }: { ix: DataIndex }) {
  const have = PAIR.filter((t) => ix.reits.some((r) => r.ticker === t))
  const d = useReits([...have])
  const s = useStore()
  if (have.length < 2) return <Failure title="This case needs CUZ and ESS">{ix.dataset === 'example' ? 'The example data uses made-up companies, so this page only works with real data.' : 'One of them is missing from the data.'} Run <code>npm run data</code> and reload.</Failure>
  const bad = have.find((t) => d[t]?.state === 'error')
  if (bad) { const e = d[bad]; return <Failure title={`${bad} did not load`} {...(e?.state === 'error' ? { retry: e.retry } : {})}>Check the server and try again.</Failure> }
  if (have.some((t) => d[t]?.state !== 'ready')) return <Loading what="Loading Cousins and Essex" />
  const items = have.map<Item>((t) => { const x = d[t] as { state: 'ready'; data: ReitDetail }; const a = assumptionsFor(x.data, s); return { r: x.data, a, v: valueReit(x.data, a), color: COLOR[t]!, short: x.data.curated?.pitch.short ?? t } })
  return <CaseView items={items} basis={s.basis} />
}

const NAV: [string, string][] = [['overview', 'Overview'], ['math', 'NAV math'], ['evidence', 'Cap rates'], ['sensitivity', 'Sensitivity'], ['points', 'Pros and cons'], ['pitch', 'Pitch'], ['gaps', 'Gaps']]

function CaseView({ items, basis }: { items: Item[]; basis: 'quarter' | 'ltm' }) {
  const shift = (bps: number) => items.forEach((x) => setCap(x.r.ticker, Math.round((x.a.capRate + bps / 1e4) * 1e5) / 1e5))
  const reset = () => set((s) => { const caps = { ...s.caps }; items.forEach((x) => delete caps[x.r.ticker]); return { caps, customOn: { ...s.customOn, CUZ: false, ESS: false } } })
  const both = (f: (x: Item) => ReactNode) => <div className="duo">{items.map((x) => <div key={x.r.ticker} className="duo-col"><h3 className="co"><i style={{ background: x.color }} />{x.short}<small>{x.r.ticker}</small></h3>{f(x)}</div>)}</div>
  return (
    <>
      <LocalNav name="Cousins vs. Essex" items={NAV}><button className="btn btn-main" onClick={() => print()}>Export PDF</button></LocalNav>
      <article className="wrap case">
        <header className="page-head" id="overview">
          <h1>Cousins or Essex?</h1>
          <p>Same math, same rules, each company's {items[0]!.r.quarterLabel} numbers. The answer depends on the cap rate you are willing to defend.</p>
          <p className="print-only fine">Assumptions: {items.map((x) => `${x.r.ticker} at ${fmtPct(x.a.capRate, 2)}, price ${fmtUsd(x.r.price.close)} on ${fmtDate(x.r.price.date)}, balance sheet of ${fmtDate(x.r.quarterEnd)}`).join('; ')}. NOI basis: {basis === 'quarter' ? 'quarter times four' : 'last twelve months'}.</p>
        </header>

        <div className="case-ctl no-print">
          <Segmented label="NOI basis" value={basis} onChange={(b) => set({ basis: b, customOn: {} })} options={[{ v: 'quarter', label: 'Quarter × 4' }, { v: 'ltm', label: 'Last 12 months' }]} />
          <div className="shift-both"><span>Move both</span><button className="btn" onClick={() => shift(-25)}>−25 bps</button><button className="btn" onClick={() => shift(25)}>+25 bps</button><button className="link" onClick={reset}>Reset</button></div>
        </div>

        <section className="duo" aria-label="Both companies at a glance">
          {items.map((x) => (
            <div className="card duo-card" key={x.r.ticker}>
              <h2><i style={{ background: x.color }} /><Link href={`/reit/${x.r.ticker}`}>{x.short}</Link><span>{x.r.ticker}</span></h2>
              <PriceLine r={x.r} />
              <div className="duo-nav"><div><span className="hero-label">NAV per share</span><strong>{fmtUsd(x.v.navPerShare.value)}</strong></div><Gap c={x.v.premium} size="lg" /></div>
              <CapRuler r={x.r} cap={x.a.capRate} implied={x.v.impliedCap} premium={x.v.premium} />
              <dl className="mini-facts">
                <div><dt>FFO per share, {x.r.quarterLabel}</dt><dd><Num d={x.r.ffoPerShareQ} f={fmtUsd} title="FFO per share" sources={x.r.sources} /></dd></div>
                <div><dt>Core FFO per share, {x.r.quarterLabel}</dt><dd><Num d={x.r.coreFfoPerShareQ} f={fmtUsd} title="Core FFO per share" sources={x.r.sources} /></dd></div>
                <div><dt>AFFO per share, {x.r.quarterLabel}</dt><dd><Num d={x.r.affoPerShareQ} f={fmtUsd} title="AFFO per share" sources={x.r.sources} /></dd></div>
                <div><dt>Price to FFO</dt><dd>{fmtMult(x.v.pFfo.value)}</dd></div>
                <div><dt>Dividend yield</dt><dd>{fmtPct(x.v.dividendYield.value)}</dd></div>
                <div><dt>Same-property NOI growth</dt><dd><Num d={x.r.sameStoreNoiGrowth} f={fmtSignedPct} title="Same-property NOI growth" sources={x.r.sources} /></dd></div>
                <div><dt>Occupancy</dt><dd><Num d={x.r.occupancy} f={fmtPct} title="Occupancy" sources={x.r.sources} /></dd></div>
                <div><dt>Net debt to EBITDAre</dt><dd><Num d={x.r.netDebtToEbitdare} f={fmtMult} title="Net debt to EBITDAre" sources={x.r.sources} /></dd></div>
                <div><dt>Average debt maturity</dt><dd><Num d={x.r.debtMaturityYears} f={(y) => (y === null ? 'n/a' : `${fmtNum(y, 1)} years`)} title="Average debt maturity" sources={x.r.sources} /></dd></div>
              </dl>
            </div>
          ))}
        </section>

        <Thesis items={items} />

        <Section id="math" title="Both NAVs, line by line" sub="Click a number to open the filing.">{both((x) => <div className="card"><Bridge r={x.r} v={x.v} a={x.a} /></div>)}</Section>

        <Section id="evidence" title="What supports each cap rate" sub="Deals the companies have done or disclosed, and what your cap rate says each building is worth.">{both((x) => <Evidence r={x.r} v={x.v} />)}</Section>

        <Section id="sensitivity" title="How much room for error" sub="Both companies on one scale: how far the price is above or below NAV as the cap rate moves away from your assumption. Where a line crosses zero, the market agrees with you.">
          <div className="card"><Crossing items={items} /></div>
          {both((x) => <div className="card"><SensitivityTable v={x.v} r={x.r} /></div>)}
        </Section>

        <Section id="points" title="Strengths, weaknesses, risks">
          {both((x) => (x.r.curated ? <div className="card swr"><Points t="Strengths" p={x.r.curated.strengths} /><Points t="Weaknesses" p={x.r.curated.weaknesses} /><Points t="Risks" p={x.r.curated.risks} /></div> : <Empty why="The hand-checked notes in data/curated are missing." />))}
        </Section>

        <Section id="pitch" title="Say it out loud" sub="Three sentences per company, rewritten from the assumptions on this page. Settle the cap rate before you memorize them.">
          <div className="duo">{items.map((x) => <Script key={x.r.ticker} x={x} />)}</div>
        </Section>

        <Section id="gaps" title="Questions they may ask" sub="Every one of these is a real gap in the math above.">{both((x) => <Caveats list={[...(x.r.curated?.gaps ?? []), ...caveatsFor(x.r, x.a)]} />)}</Section>

        <Section id="sources" title="Sources">{both((x) => <SourcesSection r={x.r} bare />)}</Section>
      </article>
    </>
  )
}

/** The system's view, always conditional on the cap rate. */
function Thesis({ items }: { items: Item[] }) {
  const ok = items.filter((x) => x.v.premium.value !== null && x.v.impliedCap.value !== null)
  if (ok.length < 2) return <Empty why="NOI, debt or price is missing for one of them, so the two cannot be compared." />
  const rank = [...ok].sort((a, b) => a.v.premium.value! - b.v.premium.value!)
  const best = rank[0]!, other = rank[1]!
  const bp = best.v.premium.value!, op = other.v.premium.value!
  const side = (p: number) => `${fmtPctAbs(p, 0)} ${p < 0 ? 'below' : 'above'} NAV`
  const d = navPerShareDelta(best.v.inputs, 25).value
  const stressed = (x: Item) => stressedPremium(x.r, x.v)
  const bestAfter = stressed(best)
  const fragile = bestAfter !== null && op - bp > 0.02 && op - bestAfter < 0.02
  return (
    <section className="thesis" aria-label="Thesis">
      <h2>{bp < -0.03 && fragile ? <>On these assumptions, {best.short} looks cheaper. One cost erases that lead.</> : bp < -0.03 ? <>On these assumptions, {best.short} is the better buy.</> : bp > 0.03 ? <>On these assumptions, neither one is cheap.</> : <>On these assumptions, {best.short} trades near NAV{op > 0.03 ? <> and {other.short} above it</> : null}.</>}</h2>
      <p>{best.short} trades {side(bp)} at {fmtPct(best.a.capRate, 2)}. {other.short} trades {side(op)} at {fmtPct(other.a.capRate, 2)}.</p>
      <div className="thesis-if">
        <h3>The thesis stands or falls on the cap rate</h3>
        {items.map((x) => {
          const imp = x.v.impliedCap.value!, c = Math.round((imp - x.a.capRate) * 1e4)
          return <p key={x.r.ticker}><b>{x.short}.</b> {c > 0 ? `Cheap only if its buildings are worth a cap rate below ${fmtPct(imp, 2)}. You have ${c} basis points of room.` : c < 0 ? `Cheap only if you accept a cap rate below ${fmtPct(imp, 2)}, which is ${Math.abs(c)} basis points under your assumption.` : 'Priced exactly at your cap rate.'}</p>
        })}
        {items.map((x) => {
          const t = x.r.curated?.stress
          const p = stressed(x)
          if (!t) return null
          const rival = items.find((y) => y !== x)!
          const rp = rival.v.premium.value
          if (p === null || rp === null) return null
          return <p key={`s-${x.r.ticker}`} className="thesis-test"><b>The test that matters for {x.short}.</b> {t.text} (<a href={t.url} target="_blank" rel="noreferrer">{t.source}</a>). Charge it, and {x.short} goes from {side(x.v.premium.value!)} to {fmtPctAbs(p, 1)} {p < 0 ? 'below' : 'above'}. {rival.short} is at {fmtPctAbs(rp, 1)} {rp < 0 ? 'below' : 'above'}{Math.abs(p - rp) < 0.02 && x.v.premium.value! < rp - 0.02 ? ', so the gap between the two all but disappears' : ''}.</p>
        })}
        {d !== null && best.r.price.close && <p>At {best.short}, 25 basis points move NAV by {fmtUsd(Math.abs(d))} a share, or {fmtPct(Math.abs(d) / best.r.price.close)} of the price.</p>}
      </div>
    </section>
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
  if (!series.length) return <Empty why="NAV could not be calculated for either company." />
  return <LineChart series={series} zero height={320} xTicks={[-150, -100, -50, 0, 50, 100, 150]} xFmt={(b) => (b === 0 ? 'you' : `${b > 0 ? '+' : '−'}${fmtNum(Math.abs(b), b % 1 ? 1 : 0)} bps`)} yFmt={(y) => fmtSignedPct(y, 0)} tipFmt={(y) => `${fmtPctAbs(y)} ${y < 0 ? 'below' : 'above'} NAV`} hRef={{ y: 0, label: 'price equals NAV' }} label="Premium or discount to NAV as the cap rate moves away from the assumption" />
}

const Points = ({ t, p }: { t: string; p: CuratedPoint[] }) => (
  <div className="points"><h4>{t}</h4><ul>{p.map((x) => <li key={x.text}>{x.text}{x.url && <> <a href={x.url} target="_blank" rel="noreferrer">{x.source ?? 'source'}</a></>}</li>)}</ul></div>
)

function Script({ x }: { x: Item }) {
  const lines = oralPitch(x.r, x.v, x.a.basis)
  const push = followUp(x.r, x.v)
  const [done, setDone] = useState(false)
  if (!lines.length) return <Empty why="Without a NAV or a price there is nothing to defend." />
  const copy = () => navigator.clipboard?.writeText(lines.join(' ')).then(() => { setDone(true); setTimeout(() => setDone(false), 1800) }, () => {})
  return (
    <div className="card script"><h3 className="co"><i style={{ background: x.color }} />{x.short}<small>{x.r.ticker}</small></h3>
      <ol>{lines.map((l) => <li key={l}>{l}</li>)}</ol>
      {push && <div className="push"><h4>If they push back</h4><p>{push}</p></div>}
      <button className="btn no-print" onClick={copy}>{done ? 'Copied' : 'Copy'}</button>
    </div>
  )
}
