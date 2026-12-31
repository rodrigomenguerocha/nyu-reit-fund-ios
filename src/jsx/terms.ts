import { createElement, Fragment, type ReactNode } from 'react'
import { splitTerms } from '../core/glossary.ts'

/**
 * Explains acronyms everywhere. The project's JSX goes through this file (see jsxImportSource in tsconfig.json),
 * so every piece of text on screen is checked against the glossary and nobody has to remember to do it by hand.
 * translate="no" marks proper names, such as "NNN REIT", which are left alone.
 */
const SKIP = new Set(['option', 'title', 'style', 'script', 'textarea', 'code', 'abbr'])
const LABELS = new Set(['dt', 'th', 'label', 'h1', 'h2', 'h3', 'figcaption'])
const INTERACTIVE = 'a, button, label, summary, select, [role="option"], [role="radio"]'
const TAB_STOPS = 'dt, th, h1, h2, h3, figcaption'

/** Keyboard users reach the terms in labels and headings. Terms in running text repeat those, so they are not tab stops. */
const stop = (el: Element | null) => { if (el?.closest(TAB_STOPS) && !el.parentElement?.closest(INTERACTIVE)) el.setAttribute('tabindex', '0') }

function mark(text: string, tag: string): ReactNode {
  const parts = splitTerms(text, LABELS.has(tag))
  if (!parts) return text
  const svg = tag === 'text' || tag === 'tspan'
  return createElement(Fragment, null, ...parts.map((p) => (typeof p === 'string' ? p : createElement(svg ? 'tspan' : 'abbr', { className: 'abbr', 'data-term': p.term, ...(svg ? {} : { ref: stop }) }, p.term))))
}

export function withTerms(type: unknown, props: unknown): unknown {
  if (typeof type !== 'string' || SKIP.has(type) || !props) return props
  const p = props as { children?: ReactNode; translate?: string }
  if (p.translate === 'no') return props
  const c = p.children
  if (typeof c === 'string') { const m = mark(c, type); return m === c ? props : { ...p, children: m } }
  if (Array.isArray(c) && c.some((x) => typeof x === 'string')) return { ...p, children: c.map((x) => (typeof x === 'string' ? mark(x, type) : x)) }
  return props
}
