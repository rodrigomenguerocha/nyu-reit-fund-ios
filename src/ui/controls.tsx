import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useLocation } from 'wouter'
import { guideFor, sliderBounds } from '../core/assumptions.ts'
import { fmtPct, fmtPctAbs, parseNumber } from '../core/format.ts'
import type { Calc, ReitSummary } from '../core/types.ts'
import { resetCap, setCap, useStore } from './store.ts'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Property type inside a sentence: lower case, except for place names. */
export const lower = (s: string) => (/^(Sun Belt|West Coast)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))

/** Discount or premium label: the word carries the sign, color only reinforces it. */
export function Gap({ c, size = '' }: { c: Calc; size?: 'lg' | '' }) {
  if (c.value === null) return <span className="gap gap-na" title={c.reason}>n/a</span>
  const v = c.value
  const kind = Math.abs(v) < 0.005 ? 'flat' : v < 0 ? 'disc' : 'prem'
  return <span className={`gap gap-${kind} ${size && `gap-${size}`}`}>{kind === 'flat' ? 'at NAV' : `${fmtPctAbs(v)} ${v < 0 ? 'discount' : 'premium'}`}</span>
}

/**
 * The cap rate ruler. The distance between what the market prices and what you assume
 * is the discount or premium itself, so it is drawn on the track.
 */
export function CapRuler({ r, cap, implied, premium, average }: { r: ReitSummary; cap: number; implied: Calc; premium: Calc; average: number | null }) {
  const g = guideFor(r.capKey)
  const s = useStore()
  const { min, max } = useMemo(() => sliderBounds(g, implied.value), [g, implied.value])
  const lo = Math.min(min, cap, average ?? cap), hi = Math.max(max, cap, average ?? cap)
  // The thumb is 28px wide and stops at the ends of the track, so marks follow the same inset
  const pos = (v: number) => { const p = clamp((v - lo) / (hi - lo), 0, 1); return `calc(14px + ${p} * (100% - 28px))` }
  const id = useId()
  const [text, setText] = useState<string | null>(null)
  const commit = (t: string) => { const n = parseNumber(t); if (n !== null && n >= 1 && n <= 25) setCap(r.ticker, Math.round(n * 1000) / 1e5); setText(null) }
  const step = (d: number) => setCap(r.ticker, Math.round(clamp(cap + d, 0.01, 0.25) * 1e5) / 1e5)
  const imp = implied.value
  const frac = (a: number, b: number) => (clamp((b - lo) / (hi - lo), 0, 1) - clamp((a - lo) / (hi - lo), 0, 1))
  const seg = (a: number, b: number): CSSProperties => ({ left: pos(a), width: `calc(${frac(a, b)} * (100% - 28px))` })
  const discount = premium.value !== null && premium.value < 0
  const impPct = imp !== null ? clamp((imp - lo) / (hi - lo), 0, 1) : 0
  return (
    <div className="ruler">
      <div className="ruler-top">
        <label htmlFor={id}>Your cap rate</label>
        <div className="stepper">
          <button type="button" onClick={() => step(-0.0005)} aria-label="Lower by 5 basis points">−</button>
          <span className="stepper-field">
            <input inputMode="decimal" aria-label="Cap rate, percent" value={text ?? fmtPct(cap, 2).replace('%', '')} onFocus={(e) => { setText(e.target.value); e.target.select() }} onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />%
          </span>
          <button type="button" onClick={() => step(0.0005)} aria-label="Raise by 5 basis points">+</button>
        </div>
      </div>
      <div className="ruler-body">
        {imp !== null && <div className="ruler-implied" style={{ left: pos(imp) }}><span style={{ transform: `translateX(${-impPct * 100}%)` }}>Market <b>{fmtPct(imp, 2)}</b></span></div>}
        <div className="ruler-track">
          <div className="ruler-band" style={seg(g.low, g.high)} />
          {average !== null && <div className="ruler-avg" style={{ left: pos(average) }} title={`Peer average ${fmtPct(average, 2)}`} />}
          {imp !== null && <div className={`ruler-gap ${discount ? 'is-disc' : 'is-prem'}`} style={seg(Math.min(imp, cap), Math.max(imp, cap))} />}
        </div>
        <input id={id} type="range" min={lo} max={hi} step={0.0005} value={cap} onChange={(e) => setCap(r.ticker, Math.round(Number(e.target.value) * 1e5) / 1e5)} aria-valuetext={`${fmtPct(cap, 2)}, ${premium.value === null ? 'comparison unavailable' : discount ? `${fmtPctAbs(premium.value)} discount` : `${fmtPctAbs(premium.value)} premium`}`} />
      </div>
      <div className="ruler-foot">
        {average !== null && <span className="ruler-peer"><i className="swatch-avg" />{`Peer average ${fmtPct(average, 2)}`}</span>}
        <span><i className="swatch-band" />Suggested range for {lower(g.label)}: {fmtPct(g.low, 2)} to {fmtPct(g.high, 2)}</span>
        {s.caps[r.ticker] !== undefined && <button className="link" onClick={() => resetCap(r.ticker)}>Reset to {fmtPct(g.ref + s.shiftBps / 1e4, 2)}</button>}
      </div>
    </div>
  )
}

/** Small version of the ruler for the list: only the distance between market and assumption. */
export function MiniRuler({ cap, implied }: { cap: number; implied: number | null }) {
  if (implied === null) return null
  const span = 0.03
  const p = (v: number) => clamp(50 + ((v - cap) / span) * 50, 2, 98)
  const a = p(implied)
  return (
    <span className="mini" aria-hidden="true">
      <span className={`mini-gap ${implied > cap ? 'is-disc' : 'is-prem'}`} style={{ left: `${Math.min(a, 50)}%`, width: `${Math.abs(a - 50)}%` }} />
      <span className="mini-ref" /><span className="mini-dot" style={{ left: `${a}%` }} />
    </span>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <button key={o.v} type="button" role="radio" aria-checked={o.v === value} tabIndex={o.v === value ? 0 : -1} onClick={() => onChange(o.v)}
          onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); const k = (i + d + options.length) % options.length; onChange(options[k]!.v); (e.currentTarget.parentElement!.children[k] as HTMLElement).focus() } }}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function searchReits(q: string, reits: ReitSummary[]): ReitSummary[] {
  const n = norm(q.trim())
  if (!n) return []
  const score = (r: ReitSummary) => { const t = r.ticker.toLowerCase(), m = norm(r.name); return t === n ? 0 : t.startsWith(n) ? 1 : m.startsWith(n) ? 2 : m.split(/\s+/).some((w) => w.startsWith(n)) ? 3 : m.includes(n) || norm(r.sector).includes(n) || norm(r.subsector).includes(n) ? 4 : 9 }
  return reits.map((r) => [score(r), r] as const).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].ticker.localeCompare(b[1].ticker)).map(([, r]) => r)
}

export function SearchBox({ reits, onPick, placeholder = 'Search by name or ticker', big, clearOnPick = true }: { reits: ReitSummary[]; onPick?: (r: ReitSummary) => void; placeholder?: string; big?: boolean; clearOnPick?: boolean }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const [open, setOpen] = useState(false)
  const [, go] = useLocation()
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  const hits = useMemo(() => searchReits(q, reits).slice(0, 8), [q, reits])
  useEffect(() => {
    if (big) return
    const k = (e: KeyboardEvent) => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); ref.current?.focus() } }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [big])
  const pick = (r: ReitSummary) => { setOpen(false); if (clearOnPick) setQ(''); ref.current?.blur(); if (onPick) onPick(r); else go(`/reit/${r.ticker}`) }
  const show = open && q.trim() !== ''
  return (
    <div className={`search ${big ? 'search-big' : ''}`} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5" /><path d="m13.2 13.2 4 4" /></svg>
      <input ref={ref} type="search" role="combobox" aria-expanded={show} aria-controls={id} aria-activedescendant={show && hits[i] ? `${id}-${i}` : undefined} aria-label={placeholder} placeholder={big ? placeholder : 'Search'} value={q} autoComplete="off" spellCheck={false}
        onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setI(0); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(hits.length - 1, x + 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)) }
          if (e.key === 'Enter' && hits[i]) pick(hits[i]!)
          if (e.key === 'Escape') { setOpen(false); setQ('') }
        }} />
      {show && (
        <ul className="search-pop" id={id} role="listbox">
          {hits.length === 0 && <li className="search-none">{`No match for "${q}". Try the ticker or part of the name.`}</li>}
          {hits.map((r, k) => (
            <li key={r.ticker} id={`${id}-${k}`} role="option" aria-selected={k === i} onPointerDown={(e) => { e.preventDefault(); pick(r) }} onPointerEnter={() => setI(k)}>
              <b translate="no">{r.ticker}</b><span translate="no">{r.name}</span><em>{r.sector}</em>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Opens the print dialog. A page shown inside another site's frame usually cannot print, so the button stays out. */
export const ExportButton = () => (window.self === window.top ? <button className="btn btn-main" onClick={() => print()}>Export PDF</button> : null)
