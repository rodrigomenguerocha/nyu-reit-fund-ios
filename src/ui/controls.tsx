import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useLocation } from 'wouter'
import { guideFor, sliderBounds } from '../core/assumptions.ts'
import { fmtPct, fmtPctAbs, parseLocale } from '../core/format.ts'
import type { Calc, ReitSummary } from '../core/types.ts'
import { resetCap, setCap, useStore } from './store.ts'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** Etiqueta de desconto ou prêmio: a palavra diz o sinal, a cor só reforça. */
export function Gap({ c, size = '' }: { c: Calc; size?: 'lg' | '' }) {
  if (c.value === null) return <span className="gap gap-na" title={c.reason}>n/d</span>
  const v = c.value
  const kind = Math.abs(v) < 0.005 ? 'flat' : v < 0 ? 'disc' : 'prem'
  return <span className={`gap gap-${kind} ${size && `gap-${size}`}`}>{kind === 'flat' ? 'no NAV' : `${fmtPctAbs(v)} ${v < 0 ? 'de desconto' : 'de prêmio'}`}</span>
}

/**
 * A régua de cap rate. O vão entre o que o mercado precifica e o que você assume
 * é o próprio desconto ou prêmio, então ele aparece desenhado na régua.
 */
export function CapRuler({ r, cap, implied, premium }: { r: ReitSummary; cap: number; implied: Calc; premium: Calc }) {
  const g = guideFor(r.capKey)
  const s = useStore()
  const { min, max } = useMemo(() => sliderBounds(g, implied.value), [g, implied.value])
  const lo = Math.min(min, cap), hi = Math.max(max, cap)
  const pos = (v: number) => `${clamp((v - lo) / (hi - lo), 0, 1) * 100}%`
  const id = useId()
  const [text, setText] = useState<string | null>(null)
  const commit = (t: string) => { const n = parseLocale(t); if (n !== null && n >= 1 && n <= 25) setCap(r.ticker, Math.round(n * 1000) / 1e5); setText(null) }
  const step = (d: number) => setCap(r.ticker, Math.round(clamp(cap + d, 0.01, 0.25) * 1e5) / 1e5)
  const imp = implied.value
  const gapStyle: CSSProperties | null = imp !== null ? { left: pos(Math.min(imp, cap)), width: `calc(${pos(Math.max(imp, cap))} - ${pos(Math.min(imp, cap))})` } : null
  const discount = premium.value !== null && premium.value < 0
  const impPct = imp !== null ? clamp((imp - lo) / (hi - lo), 0, 1) : 0
  return (
    <div className="ruler">
      <div className="ruler-top">
        <label htmlFor={id}>Cap rate assumido</label>
        <div className="stepper">
          <button type="button" onClick={() => step(-0.0005)} aria-label="Diminuir 5 pontos-base">−</button>
          <span className="stepper-field">
            <input inputMode="decimal" aria-label="Cap rate em porcentagem" value={text ?? fmtPct(cap, 2).replace('%', '')} onFocus={(e) => { setText(e.target.value); e.target.select() }} onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />%
          </span>
          <button type="button" onClick={() => step(0.0005)} aria-label="Aumentar 5 pontos-base">+</button>
        </div>
      </div>
      <div className="ruler-body">
        {imp !== null && <div className="ruler-implied" style={{ left: pos(imp) }}><span style={{ transform: `translateX(${-impPct * 100}%)` }}>mercado <b>{fmtPct(imp, 2)}</b></span></div>}
        <div className="ruler-track">
          <div className="ruler-band" style={{ left: pos(g.low), width: `calc(${pos(g.high)} - ${pos(g.low)})` }} />
          {gapStyle && <div className={`ruler-gap ${discount ? 'is-disc' : 'is-prem'}`} style={gapStyle} />}
        </div>
        <input id={id} type="range" min={lo} max={hi} step={0.0005} value={cap} onChange={(e) => setCap(r.ticker, Math.round(Number(e.target.value) * 1e5) / 1e5)} aria-valuetext={`${fmtPct(cap, 2)}, ${premium.value === null ? 'comparação indisponível' : discount ? `desconto de ${fmtPctAbs(premium.value)}` : `prêmio de ${fmtPctAbs(premium.value)}`}`} />
      </div>
      <div className="ruler-foot">
        <span><i className="swatch-band" />Faixa sugerida para {g.label.charAt(0).toLowerCase() + g.label.slice(1)}: {fmtPct(g.low, 2)} a {fmtPct(g.high, 2)}</span>
        {s.caps[r.ticker] !== undefined && <button className="link" onClick={() => resetCap(r.ticker)}>Voltar à referência</button>}
      </div>
    </div>
  )
}

/** Versão mínima da régua para a lista: só a distância entre mercado e premissa. */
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
          onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); const n = options[(i + d + options.length) % options.length]!; onChange(n.v); (e.currentTarget.parentElement!.children[(i + d + options.length) % options.length] as HTMLElement).focus() } }}>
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
  const score = (r: ReitSummary) => { const t = r.ticker.toLowerCase(), m = norm(r.name); return t === n ? 0 : t.startsWith(n) ? 1 : m.startsWith(n) ? 2 : m.split(/\s+/).some((w) => w.startsWith(n)) ? 3 : m.includes(n) || norm(r.sector).includes(n) ? 4 : 9 }
  return reits.map((r) => [score(r), r] as const).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].ticker.localeCompare(b[1].ticker)).map(([, r]) => r)
}

export function SearchBox({ reits, onPick, placeholder = 'Buscar por nome ou ticker', big, clearOnPick = true }: { reits: ReitSummary[]; onPick?: (r: ReitSummary) => void; placeholder?: string; big?: boolean; clearOnPick?: boolean }) {
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const [open, setOpen] = useState(false)
  const [, go] = useLocation()
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  const hits = useMemo(() => searchReits(q, reits).slice(0, 8), [q, reits])
  useEffect(() => {
    if (!big) return
    const k = (e: KeyboardEvent) => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); ref.current?.focus() } }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [big])
  const pick = (r: ReitSummary) => { setOpen(false); if (clearOnPick) setQ(''); ref.current?.blur(); if (onPick) onPick(r); else go(`/reit/${r.ticker}`) }
  const show = open && q.trim() !== ''
  return (
    <div className={`search ${big ? 'search-big' : ''}`} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5" /><path d="m13.2 13.2 4 4" /></svg>
      <input ref={ref} type="search" role="combobox" aria-expanded={show} aria-controls={id} aria-activedescendant={show && hits[i] ? `${id}-${i}` : undefined} aria-label={placeholder} placeholder={placeholder} value={q} autoComplete="off" spellCheck={false}
        onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setI(0); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(hits.length - 1, x + 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)) }
          if (e.key === 'Enter' && hits[i]) pick(hits[i]!)
          if (e.key === 'Escape') { setOpen(false); setQ('') }
        }} />
      {show && (
        <ul className="search-pop" id={id} role="listbox">
          {hits.length === 0 && <li className="search-none">Nenhum REIT com "{q}". Tente o ticker, como CUZ.</li>}
          {hits.map((r, k) => (
            <li key={r.ticker} id={`${id}-${k}`} role="option" aria-selected={k === i} onPointerDown={(e) => { e.preventDefault(); pick(r) }} onPointerEnter={() => setI(k)}>
              <b>{r.ticker}</b><span>{r.name}</span><em>{r.sector}</em>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
