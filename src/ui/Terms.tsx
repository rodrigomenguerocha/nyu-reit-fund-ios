import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { termFor } from '../core/glossary.ts'

/** One explanation box for the whole page. src/jsx marks the acronyms; this listens for pointer, focus and tap. */
export function Terms() {
  const [open, setOpen] = useState<{ term: string; el: Element } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const at = (e: Event) => (e.target as Element | null)?.closest?.('.abbr') ?? null
    const show = (el: Element) => setOpen({ term: el.getAttribute('data-term')!, el })
    const hide = () => setOpen(null)
    const over = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const el = at(e); if (el) show(el); else hide() }
    const focus = (e: FocusEvent) => { const el = at(e); if (el && el.matches(':focus-visible')) show(el) }
    // Touch: a tap on the acronym opens it, a tap anywhere else closes it. Inside a button or link the tap keeps its job
    const tap = (e: PointerEvent) => { if (e.pointerType === 'mouse') return; const el = at(e); if (el && !el.closest('a, button, summary, [role="option"]')) show(el); else hide() }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && hide()
    const on: [string, EventListener, boolean?][] = [['pointerover', over as EventListener], ['focusin', focus as EventListener], ['focusout', hide], ['pointerup', tap as EventListener], ['keydown', key as EventListener], ['scroll', hide, true]]
    on.forEach(([n, f, c]) => document.addEventListener(n, f, { passive: true, capture: !!c }))
    return () => on.forEach(([n, f, c]) => document.removeEventListener(n, f, { capture: !!c }))
  }, [])
  useLayoutEffect(() => {
    const box = ref.current
    if (!open || !box) return
    if (!open.el.isConnected) { setOpen(null); return }
    const r = open.el.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight
    const above = r.top - h - 10 > 8
    box.style.left = `${Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2))}px`
    box.style.top = `${above ? r.top - h - 10 : r.bottom + 10}px`
  }, [open])
  const t = open && termFor(open.term)
  if (!t) return null
  // translate="no" keeps the explanation itself from being marked again
  return <div className="term-tip" role="tooltip" ref={ref}><strong translate="no">{t.full}</strong><span translate="no">{t.text}</span></div>
}
