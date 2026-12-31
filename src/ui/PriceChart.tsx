import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { fmtDate, fmtPctAbs, fmtSignedPct, fmtUsd } from '../core/format.ts'
import { valueOn, type PastValue, type PastValues } from '../core/navHistory.ts'
import type { PricePoint } from '../core/types.ts'
import { Empty, niceTicks, tickDigits, useWidth } from './charts.tsx'
import { Segmented } from './controls.tsx'
import { set, useStore, type Range } from './store.ts'

const RANGES: Range[] = ['1M', '3M', '6M', 'YTD', '1Y', '2Y']
const SAY: Record<Range, string> = { '1M': 'past month', '3M': 'past three months', '6M': 'past six months', YTD: 'this year', '1Y': 'past year', '2Y': 'past two years' }
/** "3Q26" to a number that sorts */
const order = (label: string) => Number(label.slice(2)) * 4 + Number(label[0])
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** First day of a range that ends on the last close. */
export function startOf(range: Range, last: string): string {
  if (range === 'YTD') return `${last.slice(0, 4)}-01-01`
  const d = new Date(`${last}T00:00:00Z`)
  const day = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() - { '1M': 1, '3M': 3, '6M': 6, '1Y': 12, '2Y': 24 }[range])
  // November 31 does not exist: stay on the last day of the month
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()))
  return d.toISOString().slice(0, 10)
}

function ticks(range: Range, from: string, to: string): { d: string; label: string }[] {
  const out: { d: string; label: string }[] = []
  if (range === '1M') {
    for (let t = Date.parse(to); t > Date.parse(from) + 2 * 864e5; t -= 7 * 864e5) { const d = new Date(t).toISOString().slice(0, 10); out.push({ d, label: `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}` }) }
    return out.reverse()
  }
  const step = range === '2Y' ? 3 : range === '1Y' || range === 'YTD' ? 2 : 1
  let y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7))
  for (let i = 0; i < 26; i++) {
    const d = `${y}-${String(m).padStart(2, '0')}-01`
    if (d > to) break
    if (d >= from && (m - 1) % step === 0) out.push({ d, label: m === 1 ? String(y) : MONTHS[m - 1]! })
    if (++m > 12) { m = 1; y++ }
  }
  return out
}

/** One value until the next filing comes out, so the line moves in steps. */
function stepPath(points: PastValue[], from: string, to: string, X: (d: string) => number, Y: (v: number) => number): string {
  let out = ''
  const start = valueOn(points, from)
  if (start) out = `M${X(from).toFixed(1)} ${Y(start.v).toFixed(1)}`
  for (const p of points) {
    if (p.from <= from || p.from > to) continue
    out += out ? `H${X(p.from).toFixed(1)}V${Y(p.v).toFixed(1)}` : `M${X(p.from).toFixed(1)} ${Y(p.v).toFixed(1)}`
  }
  return out && `${out}H${X(to).toFixed(1)}`
}
const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`)

/** The share price and what the company was worth per share on each day, by the filings public at the time. */
export function PriceChart({ points, past, yard, note, ticker }: { points: PricePoint[]; past: PastValues; yard: 'NAV' | 'Book value'; note: string; ticker: string }) {
  const { range, navLine } = useStore()
  const [ref, w] = useWidth()
  const [at, setAt] = useState<number | null>(null)
  const id = useId()
  const view = useMemo(() => {
    const last = points.at(-1)?.d
    if (!last) return []
    const from = startOf(range, last)
    return points.filter((p) => p.d >= from)
  }, [points, range])
  const picker = <Segmented label="Period" value={range} onChange={(r) => { setAt(null); set({ range: r }) }} options={RANGES.map((r) => ({ v: r, label: r }))} />
  if (view.length < 3) return <div className="px">{picker}<Empty why="The price source returned no history for this ticker." /></div>

  const h = w < 560 ? 240 : 320
  const m = { t: 14, r: 46, b: 24, l: 0 }
  const first = view[0]!, end = view.at(-1)!
  const c = view.map((p) => p.c)
  const lo0 = Math.min(...c), hi0 = Math.max(...c)
  const start = valueOn(past.points, first.d)
  const seen = [...(start ? [start] : []), ...past.points.filter((p) => p.from > first.d && p.from <= end.d)]
  const vals = seen.map((p) => p.v)
  // Four times the price, or a negative value, would leave the price as a flat line at the edge
  const fits = vals.length > 0 && Math.min(...vals) > lo0 / 4 && Math.max(...vals) < hi0 * 4
  const drawn = fits && navLine
  const lo1 = drawn ? Math.min(lo0, ...vals) : lo0, hi1 = drawn ? Math.max(hi0, ...vals) : hi0
  const pad = (hi1 - lo1) * 0.08 || hi1 * 0.05
  const lo = Math.max(0, lo1 - pad), hi = hi1 + pad
  const t0 = Date.parse(first.d), t1 = Date.parse(end.d)
  const X = (d: string) => m.l + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * (w - m.l - m.r)
  const Y = (v: number) => m.t + (1 - (v - lo) / (hi - lo)) * (h - m.t - m.b)
  const line = view.map((p, i) => `${i ? 'L' : 'M'}${X(p.d).toFixed(1)} ${Y(p.c).toFixed(1)}`).join('')
  const cur = at === null ? null : view[Math.min(at, view.length - 1)]!
  const day = cur ?? end
  const worth = valueOn(past.points, day.d)
  const change = end.c / first.c - 1
  const moved = start && worth && start.v > 0 && worth.v > 0 ? worth.v / start.v - 1 : null
  const gap = worth && worth.v > 0 ? day.c / worth.v - 1 : null
  const up = end.c >= first.c
  const near = (px: number) => { let b = 0; view.forEach((p, i) => { if (Math.abs(X(p.d) - px) < Math.abs(X(view[b]!.d) - px)) b = i }); return b }
  const move = (e: PointerEvent<SVGSVGElement>) => setAt(near(e.clientX - e.currentTarget.getBoundingClientRect().left))
  const key = (e: KeyboardEvent) => {
    const i = at ?? view.length - 1
    if (e.key === 'ArrowLeft') { setAt(Math.max(0, i - 1)); e.preventDefault() }
    if (e.key === 'ArrowRight') { setAt(Math.min(view.length - 1, i + 1)); e.preventDefault() }
    if (e.key === 'Escape') setAt(null)
  }
  const xt = ticks(range, first.d, end.d).filter((t, i, a) => i === 0 || X(t.d) - X(a[i - 1]!.d) > 34)
  const firstUse = past.points.findIndex((p) => p.label === seen[0]?.label)
  const left = past.skipped.filter((k) => k.label && firstUse >= 0 && order(k.label) > order(seen[0]!.label))
  const pc = (v: number) => <span className={v > 0 ? 'pos' : v < 0 ? 'neg' : ''}>{fmtSignedPct(v)}</span>
  return (
    <div className={`px ${up ? 'is-up' : 'is-down'}`}>
      <div className="px-head">{picker}<p className="px-read" aria-live="polite">{cur ? fmtDate(cur.d) : SAY[range]}</p></div>
      <ul className="px-key">
        <li><i className="px-k" /><span>Share price</span> <b>{fmtUsd(day.c)}</b> {pc(day.c / first.c - 1)}</li>
        {past.points.length > 0 && <li><button className="px-toggle" aria-pressed={drawn} disabled={!fits} onClick={() => set({ navLine: !navLine })}><i className="px-k px-k-nav" /><span>{`${yard} per share`}</span></button> <b>{worth ? fmtUsd(worth.v) : 'n/a'}</b> {moved !== null && pc(moved)}</li>}
        {gap !== null && <li className="px-gap">{`${fmtPctAbs(gap, 0)} ${gap >= 0 ? 'above' : 'below'} ${yard === 'NAV' ? 'NAV' : 'book'}`}{cur && worth && <small>{`${worth.label} figures`}</small>}</li>}
      </ul>
      <div ref={ref}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" tabIndex={0} aria-label={`${ticker} share price, ${SAY[range]}: from ${fmtUsd(first.c)} to ${fmtUsd(end.c)}, ${fmtSignedPct(change)}.${drawn ? ` ${yard} per share: from ${fmtUsd(vals[0]!)} to ${fmtUsd(vals.at(-1)!)}.` : ''}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
          <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--px)" stopOpacity=".34" /><stop offset="1" stopColor="var(--px)" stopOpacity="0" /></linearGradient></defs>
          {niceTicks(lo, hi, 4).map((t, _, all) => <g key={t}><line x1={m.l} x2={w - m.r} y1={Y(t)} y2={Y(t)} className="grid" /><text x={w - m.r + 8} y={Y(t) + 4} className="tick">{t >= 1000 ? t.toLocaleString('en-US') : t.toFixed(tickDigits(all))}</text></g>)}
          {xt.map((t) => <g key={t.d}><line x1={X(t.d)} x2={X(t.d)} y1={m.t} y2={h - m.b} className="grid" /><text x={X(t.d) + 5} y={h - 7} className="tick">{X(t.d) + 34 < w - m.r + 20 ? t.label : ''}</text></g>)}
          <path d={`${line}L${X(end.d).toFixed(1)} ${h - m.b}L${m.l} ${h - m.b}Z`} fill={`url(#${id})`} />
          <path d={line} className="px-line" />
          {drawn && <path d={stepPath(past.points, first.d, end.d, X, Y)} className="px-nav" />}
          {drawn && seen.filter((p) => p.from > first.d).map((p) => <circle key={p.label} cx={X(p.from)} cy={Y(p.v)} r={3.5} className="px-nav-dot" />)}
          {cur && <g><line x1={X(cur.d)} x2={X(cur.d)} y1={m.t - 8} y2={h - m.b} className="cross" /><circle cx={X(cur.d)} cy={Y(cur.c)} r={5} className="px-dot" />{drawn && worth && <circle cx={X(cur.d)} cy={Y(worth.v)} r={5} className="px-nav-dot" />}</g>}
        </svg>
      </div>
      {vals.length > 0 && !fits && <p className="chart-note">{`${yard} per share is too far from the price to draw on the same scale.`}</p>}
      {drawn && <p className="chart-note">{note}{left.length > 0 && ` ${list(left.map((k) => k.label))} ${left.length > 1 ? 'are' : 'is'} left out, and the line stays on the quarter before.`}</p>}
      {drawn && left.length > 0 && <details className="px-why"><summary>Why</summary><ul>{left.map((k) => <li key={k.label}><b>{k.label}</b> {`${k.why.replace(/\.$/, '')}.`}</li>)}</ul></details>}
    </div>
  )
}
