import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { fmtPct, fmtSignedPct, fmtUsd } from '../core/format.ts'

export function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(640)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e!.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export function niceTicks(lo: number, hi: number, n = 4): number[] {
  if (!(hi > lo)) return [lo]
  const raw = (hi - lo) / n
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  return out
}

/** Decimals the axis needs, so that a line at 22.5 is never labeled 23. */
export const tickDigits = (ticks: number[]) => [0, 1, 2].find((d) => ticks.every((t) => Math.abs(t * 10 ** d - Math.round(t * 10 ** d)) < 1e-6)) ?? 2

export function Empty({ why }: { why: string }) {
  return <div className="chart-empty"><p><strong>Unavailable.</strong> {why}</p></div>
}

export interface Series { id: string; name: string; color: string; pts: { x: number; y: number }[]; dots?: boolean; line?: boolean }
interface LineProps {
  series: Series[]
  height?: number
  xTicks: number[]
  xFmt: (x: number) => string
  yFmt: (y: number, digits: number) => string
  tipFmt?: (y: number) => string
  tipX?: (x: number) => string
  hRef?: { y: number; label: string } | null
  vMarks?: VMark[]
  zero?: boolean
  label: string
  endLabels?: boolean
}

export interface VMark { x: number; label: string; dashed?: boolean }

/** Places the labels above the plot. Two that would touch go on different rows. */
export function placeMarks(marks: VMark[], X: (v: number) => number, w: number) {
  const sorted = [...marks].sort((a, b) => a.x - b.x), rows: [number, number][][] = []
  return sorted.map((m, i) => {
    const px = X(m.x), est = m.label.length * 6.6 + 4
    let anchor: 'start' | 'middle' | 'end' = sorted.length === 1 ? 'middle' : i === 0 ? 'end' : i === sorted.length - 1 ? 'start' : 'middle'
    const left = () => (anchor === 'end' ? px - 4 - est : anchor === 'start' ? px + 4 : px - est / 2)
    if (left() < 0) anchor = 'start'
    else if (left() + est > w) anchor = 'end'
    const l = left(), r = l + est
    let row = rows.findIndex((x) => x.every(([a, b]) => r + 8 < a || l - 8 > b))
    if (row < 0) row = rows.push([]) - 1
    rows[row]!.push([l, r])
    return { ...m, px, anchor, row, tx: px + (anchor === 'end' ? -4 : anchor === 'start' ? 4 : 0) }
  })
}

export function LineChart({ series, height = 280, xTicks, xFmt, yFmt, tipFmt = (y) => yFmt(y, 2), tipX = xFmt, hRef, vMarks = [], zero, label, endLabels }: LineProps) {
  const [ref, w] = useWidth()
  const [hx, setHx] = useState<number | null>(null)
  const id = useId()
  const all = series.flatMap((s) => s.pts)
  const xs = all.map((p) => p.x), ys = [...all.map((p) => p.y), ...(hRef ? [hRef.y] : []), ...(zero ? [0] : [])]
  const x0 = Math.min(...xs), x1 = Math.max(...xs)
  let y0 = Math.min(...ys), y1 = Math.max(...ys)
  const pad = (y1 - y0) * 0.08 || Math.abs(y1) * 0.1 || 1
  y0 = !zero && y0 >= 0 ? Math.max(0, y0 - pad) : y0 - pad
  y1 += pad
  const m = { t: 12, r: endLabels ? 52 : 12, b: 28, l: 52 }
  const X = (v: number) => m.l + ((v - x0) / (x1 - x0 || 1)) * (w - m.l - m.r)
  const marks = placeMarks(vMarks.filter((v) => v.x >= x0 && v.x <= x1), X, w)
  if (marks.length) m.t = 26 + 18 * Math.max(...marks.map((k) => k.row))
  const Y = (v: number) => m.t + (1 - (v - y0) / (y1 - y0)) * (height - m.t - m.b)
  const grid = [...new Set(xs)].sort((a, b) => a - b)
  const near = (px: number) => grid.reduce((a, b) => (Math.abs(X(b) - px) < Math.abs(X(a) - px) ? b : a))
  const at = (s: Series, x: number) => s.pts.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a))
  const move = (e: PointerEvent<SVGSVGElement>) => setHx(near(e.clientX - e.currentTarget.getBoundingClientRect().left))
  const key = (e: KeyboardEvent) => {
    const i = hx === null ? grid.length - 1 : grid.indexOf(hx)
    if (e.key === 'ArrowLeft') { setHx(grid[Math.max(0, i - 1)]!); e.preventDefault() }
    if (e.key === 'ArrowRight') { setHx(grid[Math.min(grid.length - 1, i + 1)]!); e.preventDefault() }
    if (e.key === 'Escape') setHx(null)
  }
  const maxTicks = Math.max(2, Math.floor((w - m.l - m.r) / 64))
  const every = Math.ceil(xTicks.length / maxTicks)
  return (
    <div className="chart" ref={ref}>
      {series.length > 1 && (
        <ul className="legend">{series.map((s) => <li key={s.id}><i style={{ background: s.color }} className={s.dots && s.line === false ? 'key-dot' : 'key-line'} /><span>{s.name}</span></li>)}</ul>
      )}
      <div className="chart-plot">
        <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={label} tabIndex={0} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHx(null)} onKeyDown={key} onBlur={() => setHx(null)}>
          {niceTicks(y0, y1).map((t, _, all) => (
            <g key={t}><line x1={m.l} x2={w - m.r} y1={Y(t)} y2={Y(t)} className="grid" /><text x={m.l - 8} y={Y(t) + 4} textAnchor="end" className="tick">{yFmt(t, tickDigits(all))}</text></g>
          ))}
          {xTicks.filter((_, i) => i % every === 0).map((t) => <text key={t} x={X(t)} y={height - 8} textAnchor={X(t) < m.l + 16 ? 'start' : X(t) > w - m.r - 16 ? 'end' : 'middle'} className="tick">{xFmt(t)}</text>)}
          {marks.map((k) => <line key={k.label} x1={k.px} x2={k.px} y1={19 + k.row * 18} y2={height - m.b} className={k.dashed ? 'vmark vmark-avg' : 'vmark'} />)}
          {marks.map((k) => <text key={k.label} x={k.tx} y={14 + k.row * 18} textAnchor={k.anchor} className="tick strong halo">{k.label}</text>)}
          {hRef && <line x1={m.l} x2={w - m.r} y1={Y(hRef.y)} y2={Y(hRef.y)} className="href" />}
          {series.map((s) => (
            <g key={s.id}>
              {s.line !== false && <path d={s.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('')} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
              {s.dots && s.pts.map((p) => <circle key={p.x} cx={X(p.x)} cy={Y(p.y)} r={4} fill={s.color} className="ring" />)}
              {endLabels && s.pts.length > 0 && <text x={X(s.pts.at(-1)!.x) + 6} y={Y(s.pts.at(-1)!.y) + 4} className="tick strong">{s.name}</text>}
            </g>
          ))}
          {hRef && <text x={w - m.r} y={Y(hRef.y) - 6} textAnchor="end" className="tick strong halo">{hRef.label}</text>}
          {hx !== null && (
            <g><line x1={X(hx)} x2={X(hx)} y1={m.t} y2={height - m.b} className="cross" />
              {series.map((s) => { const p = at(s, hx); return <circle key={s.id} cx={X(p.x)} cy={Y(p.y)} r={5} fill={s.color} className="ring" /> })}</g>
          )}
        </svg>
        {hx !== null && (
          <div className="tip" id={id} style={X(hx) > w / 2 ? { right: w - X(hx) + 12 } : { left: X(hx) + 12 }}>
            <div className="tip-x">{tipX(hx)}</div>
            {series.map((s) => <div key={s.id} className="tip-row"><i style={{ background: s.color }} /><strong>{tipFmt(at(s, hx).y)}</strong><span>{s.name}</span></div>)}
            {hRef && <div className="tip-row"><i className="dash" /><span>{hRef.label}</span></div>}
          </div>
        )}
      </div>
    </div>
  )
}

export function SensitivityChart({ rows, price, capRate, implied, average, color = 'var(--accent)' }: { rows: { capRate: number; nav: number }[]; price: number | null; capRate: number; implied: number | null; average: number | null; color?: string }) {
  if (rows.length < 2) return <Empty why="Without NOI, debt or a share count there is no NAV to vary." />
  const marks: VMark[] = [{ x: capRate, label: `you ${fmtPct(capRate, 2)}` }]
  if (implied !== null && Math.abs(implied - capRate) > 0.0004) marks.push({ x: implied, label: `market ${fmtPct(implied, 2)}` })
  if (average !== null) marks.push({ x: average, label: `peer average ${fmtPct(average, 2)}`, dashed: true })
  return (
    <LineChart
      series={[{ id: 'nav', name: 'NAV per share', color, pts: rows.map((r) => ({ x: r.capRate, y: r.nav })) }]}
      xTicks={rows.filter((r) => Math.abs((r.capRate * 200) % 1) < 1e-6 || Math.abs((r.capRate * 200) % 1) > 1 - 1e-6).map((r) => r.capRate)}
      xFmt={(x) => fmtPct(x, 2)} yFmt={fmtUsd} tipFmt={(y) => `${fmtUsd(y)}${price ? ` (${fmtSignedPct(price / y - 1)})` : ''}`}
      hRef={price !== null ? { y: price, label: `price ${fmtUsd(price)}` } : null} vMarks={marks} label="NAV per share at each cap rate, with the current price as a reference line"
    />
  )
}

/** Quarterly columns of a single measure. */
export function Columns({ data, yFmt, tipFmt = yFmt, label, height = 190, why }: { data: { label: string; v: number | null }[]; yFmt: (v: number) => string; tipFmt?: (v: number) => string; label: string; height?: number; why: string }) {
  const [ref, w] = useWidth()
  const [h, setH] = useState<number | null>(null)
  const vals = data.map((d) => d.v).filter((v): v is number => v !== null)
  if (vals.length < 2) return <Empty why={why} />
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals) * 1.06
  const m = { t: 22, r: 14, b: 24, l: 50 }
  const band = (w - m.l - m.r) / data.length
  const bw = Math.min(24, Math.max(4, band - 2 - band * 0.25))
  const Y = (v: number) => m.t + (1 - (v - lo) / (hi - lo || 1)) * (height - m.t - m.b)
  const lastI = data.findLastIndex((d) => d.v !== null)
  const every = Math.ceil(data.length / Math.max(2, Math.floor((w - m.l) / 46)))
  const bar = (v: number, x: number) => {
    const y0 = Y(0), y1 = Y(v), r = Math.min(4, bw / 2, Math.abs(y1 - y0))
    const s = v >= 0 ? 1 : -1
    return `M${x} ${y0}V${y1 + s * r}Q${x} ${y1} ${x + r} ${y1}H${x + bw - r}Q${x + bw} ${y1} ${x + bw} ${y1 + s * r}V${y0}Z`
  }
  const cx = (i: number) => m.l + band * i + band / 2
  const cur = h !== null ? data[h] : null
  return (
    <div className="chart" ref={ref}>
      <div className="chart-plot">
        <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={label} tabIndex={0} onPointerLeave={() => setH(null)} onBlur={() => setH(null)}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setH(Math.max(0, Math.min(data.length - 1, (h ?? data.length) + (e.key === 'ArrowLeft' ? -1 : 1)))) } }}>
          {niceTicks(lo, hi, 3).map((t) => <g key={t}><line x1={m.l} x2={w - m.r} y1={Y(t)} y2={Y(t)} className={t === 0 ? 'axis' : 'grid'} /><text x={m.l - 8} y={Y(t) + 4} textAnchor="end" className="tick">{yFmt(t)}</text></g>)}
          {data.map((d, i) => (
            <g key={d.label} onPointerEnter={() => setH(i)} onPointerDown={() => setH(i)}>
              <rect x={m.l + band * i} y={m.t} width={band} height={height - m.t - m.b} fill="transparent" />
              {d.v !== null && <path d={bar(d.v, cx(i) - bw / 2)} className={i === lastI ? 'col col-now' : 'col'} data-on={h === i || undefined} />}
              {(data.length - 1 - i) % every === 0 && <text x={cx(i)} y={height - 7} textAnchor="middle" className="tick">{d.label}</text>}
            </g>
          ))}
          {h === null && lastI >= 0 && <text x={Math.min(w - 2, cx(lastI) + 24)} y={Math.max(12, Y(Math.max(0, ...data.filter((_, i) => i <= lastI && i > lastI - Math.ceil(56 / band)).map((d) => d.v ?? 0))) - 7)} textAnchor="end" className="tick strong halo">{tipFmt(data[lastI]!.v!)}</text>}
        </svg>
        {cur && h !== null && <div className="tip" style={cx(h) > w / 2 ? { right: w - cx(h) + 10 } : { left: cx(h) + 10 }}><div className="tip-x">{cur.label}</div><div className="tip-row"><strong>{cur.v === null ? 'unavailable' : tipFmt(cur.v)}</strong></div></div>}
      </div>
    </div>
  )
}

/** Horizontal bars: one measure, one company per row, color by company. */
export function Bars({ rows, f }: { rows: { id: string; label: string; v: number | null; color: string; why?: string }[]; f: (v: number) => string }) {
  const vals = rows.map((r) => r.v).filter((v): v is number => v !== null)
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals)
  const span = hi - lo || 1
  return (
    <ul className="hbars">
      {rows.map((r) => (
        <li key={r.id}>
          <span className="hbar-label">{r.label}</span>
          <span className="hbar-track">
            {r.v !== null && <span className="hbar-fill" style={{ left: `${((Math.min(0, r.v) - lo) / span) * 100}%`, width: `${(Math.abs(r.v) / span) * 100}%`, background: r.color, borderRadius: r.v >= 0 ? '0 4px 4px 0' : '4px 0 0 4px' }} />}
          </span>
          <span className={`hbar-v ${r.v === null ? 'num-na' : ''}`} title={r.v === null ? r.why : undefined}>{r.v === null ? 'n/a' : f(r.v)}</span>
        </li>
      ))}
    </ul>
  )
}
