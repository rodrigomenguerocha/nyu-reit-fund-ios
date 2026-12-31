import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { fmtDate } from '../core/format.ts'
import type { Calc, Datum, SourceRef } from '../core/types.ts'

const METHOD: Record<NonNullable<Datum['m']>, string> = {
  reported: 'Read from the filing',
  derived: 'Derived from the filing (year to date minus the earlier period)',
  calculated: 'Calculated from lines in the filing',
  extracted: 'Reported by the company, read automatically from its release',
  curated: 'Checked by hand against the company document',
  market: 'Price source',
}

interface Open { title: string; datum: Datum; sources: SourceRef[]; at: DOMRect }
const Ctx = createContext<(o: Open | null) => void>(() => {})

/** One source panel for the whole page. On a phone it becomes a bottom sheet. */
export function SourceProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<Open | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLElement | null>(null)
  const show = (o: Open | null) => { if (o) back.current = document.activeElement as HTMLElement; setOpen(o) }

  useEffect(() => {
    if (!open) return
    const close = () => { setOpen(null); back.current?.focus({ preventScroll: true }) }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null) }
    addEventListener('keydown', key)
    addEventListener('pointerdown', out)
    return () => { removeEventListener('keydown', key); removeEventListener('pointerdown', out) }
  }, [open])

  useLayoutEffect(() => {
    const el = ref.current
    if (!open || !el) return
    if (matchMedia('(min-width: 640px)').matches) {
      const w = el.offsetWidth, h = el.offsetHeight
      const below = open.at.bottom + 8 + h < innerHeight
      el.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, open.at.left))}px`
      el.style.top = `${below ? open.at.bottom + 8 : Math.max(12, open.at.top - h - 8)}px`
    }
    el.focus({ preventScroll: true })
  }, [open])

  const d = open?.datum
  const refs = open && d?.s ? d.s.map((i) => open.sources.find((s) => s.id === i)).filter((s): s is SourceRef => !!s) : []
  const seen = new Set<string>()
  return (
    <Ctx.Provider value={show}>
      {children}
      {open && d && (
        <div className="src-pop" ref={ref} role="dialog" aria-label={`Source: ${open.title}`} tabIndex={-1}>
          <div className="src-head"><strong>{open.title}</strong><button className="icon-btn" onClick={() => setOpen(null)} aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8M14 6l-8 8" /></svg></button></div>
          {d.v === null ? <p className="src-why">Unavailable. {d.why}.</p> : (
            <>
              <p>{d.m ? METHOD[d.m] : 'Entered by you'}{d.end ? `, ${d.start && d.m !== 'reported' ? 'period ending' : 'as of'} ${fmtDate(d.end)}` : ''}.</p>
              {d.note && <p className="muted">{d.note.replace(/\.$/, '')}.</p>}
              {refs.length > 0 && (
                <ul className="src-list">
                  {refs.filter((s) => { const k = `${s.accn}|${s.concept}`; if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 12).map((s) => (
                    <li key={s.id}>
                      <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a>
                      {s.concept && <span className="src-concept">{s.concept}</span>}
                      <span className="muted">{s.accn ? `${s.accn}, ` : ''}{s.filed ? `filed ${fmtDate(s.filed)}, ` : ''}collected {fmtDate(s.collectedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </Ctx.Provider>
  )
}

/** A number with a source: clicking shows where it came from, or why it is missing. */
export function Num({ d, f, title, sources = [], className = '', short }: { d: Datum; f: (v: number | null) => string; title: string; sources?: SourceRef[]; className?: string; short?: boolean }) {
  const show = useContext(Ctx)
  return (
    <button type="button" className={`num ${d.v === null ? 'num-na' : ''} ${className}`} onClick={(e) => show({ title, datum: d, sources, at: e.currentTarget.getBoundingClientRect() })} aria-label={`${title}: ${d.v === null ? 'unavailable' : f(d.v)}. Show source`}>
      {d.v === null ? (short ? 'n/a' : 'unavailable') : f(d.v)}
    </button>
  )
}

export const calcDatum = (c: Calc, note: string, ...from: Datum[]): Datum =>
  c.value === null ? { v: null, why: c.reason ?? 'Data is missing' } : { v: c.value, m: 'calculated', note, end: from.find((x) => x.end)?.end, s: [...new Set(from.flatMap((x) => x.s ?? []))] }
