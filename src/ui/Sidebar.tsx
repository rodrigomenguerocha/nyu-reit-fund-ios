import { memo, useMemo, type ReactNode } from 'react'
import { Link, useLocation } from 'wouter'
import { fmtBig, fmtDate, fmtPct, fmtSignedPct, fmtUsd } from '../core/format.ts'
import type { DataIndex, ReitSummary } from '../core/types.ts'
import { valueReit, type Valuation } from '../core/valuation.ts'
import { SearchBox } from './controls.tsx'
import { applyTheme, assumptionsFor, set, useStore, type Shown, type SortBy, type Theme } from './store.ts'

/** One-day change. A stock that stopped trading has none to show. */
export const change = (r: ReitSummary) => (!r.price.stopped && r.price.close !== null && r.price.prevClose ? r.price.close / r.price.prevClose - 1 : null)
const SHOWN: { v: Shown; label: string }[] = [{ v: 'change', label: 'Price change' }, { v: 'premium', label: 'Price vs. NAV' }, { v: 'implied', label: 'Implied cap rate' }, { v: 'yield', label: 'Dividend yield' }, { v: 'mcap', label: 'Market cap' }]
const next = (v: Shown) => SHOWN[(SHOWN.findIndex((x) => x.v === v) + 1) % SHOWN.length]!.v

interface Row { r: ReitSummary; text: string; tone: 'up' | 'down' | 'flat'; key: number | null; say: string }
function rowFor(r: ReitSummary, v: Valuation, shown: Shown): Row {
  const tone = (x: number | null, flip = false): Row['tone'] => (x === null || Math.abs(x) < 0.00005 ? 'flat' : (x > 0) !== flip ? 'up' : 'down')
  const c = change(r)
  if (shown === 'premium') return { r, text: fmtSignedPct(v.premium.value), tone: tone(v.premium.value, true), key: v.premium.value, say: 'price against NAV' }
  if (shown === 'implied') return { r, text: fmtPct(v.impliedCap.value, 2), tone: 'flat', key: v.impliedCap.value === null ? null : -v.impliedCap.value, say: 'implied cap rate' }
  if (shown === 'yield') return { r, text: fmtPct(v.dividendYield.value), tone: 'flat', key: v.dividendYield.value === null ? null : -v.dividendYield.value, say: 'dividend yield' }
  if (shown === 'mcap') return { r, text: fmtBig(v.marketCap.value), tone: 'flat', key: v.marketCap.value === null ? null : -v.marketCap.value, say: 'market cap' }
  return { r, text: fmtSignedPct(c, 2), tone: tone(c), key: c === null ? null : -c, say: 'change on the day' }
}

/** The list of REITs: a column on a computer, the first screen on a phone. */
export function Sidebar({ ix }: { ix: DataIndex }) {
  const s = useStore()
  const [loc, go] = useLocation()
  const open = loc.startsWith('/reit/') ? loc.split('/')[2]!.toUpperCase() : ''
  const types = useMemo(() => [...new Set(ix.reits.map((r) => (r.category === 'mortgage' ? 'Mortgage' : r.sector)))].sort(), [ix])
  const list = s.list === 'mine' || s.list === 'all' || types.includes(s.list) ? s.list : 'all'
  const rows = useMemo(() => {
    const inList = ix.reits.filter((r) => (list === 'all' ? true : list === 'mine' ? s.mine.includes(r.ticker) : list === 'Mortgage' ? r.category === 'mortgage' : r.category === 'equity' && r.sector === list))
    const all = inList.map((r) => { const v = valueReit(r, assumptionsFor(r, s)); return { ...rowFor(r, v, s.shown), cap: v.marketCap.value ?? -1 } })
    return all.sort((a, b) => {
      if (s.sort === 'ticker') return a.r.ticker.localeCompare(b.r.ticker)
      if (s.sort === 'mcap') return b.cap - a.cap
      return a.key === null ? 1 : b.key === null ? -1 : a.key - b.key
    })
  }, [ix, s, list])
  const date = ix.reits.map((r) => r.price.date).filter(Boolean).sort().at(-1)
  return (
    <aside className="side-bar" aria-label="REITs">
      <div className="side-top">
        <div className="side-title"><h1>REITs</h1><ThemeButton /></div>
        <p className="side-date">{date ? `${fmtDate(date).replace(/, \d+$/, '')} close` : 'No prices yet'}</p>
        <SearchBox reits={ix.reits} />
        <nav className="side-nav" aria-label="Main">
          <Link href="/market" aria-current={loc === '/market' || loc === '/' ? 'page' : undefined}><b>Market overview</b><span>Discounts, premiums and every REIT in a table</span></Link>
          <Link href="/cap-rates" aria-current={loc.startsWith('/cap-rates') ? 'page' : undefined}><b>Cap rates by market</b><span>Who trades below the average of its peers</span></Link>
          <Link href="/compare" aria-current={loc.startsWith('/compare') ? 'page' : undefined}><b>Compare</b><span translate="no">{s.picked.length ? s.picked.join(', ') : 'Pick any two to five'}</span></Link>
        </nav>
        <div className="side-ctl">
          <Pick label="List" value={list} onChange={(v) => set({ list: v })}><option value="mine">My REITs</option><option value="all">All REITs</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}</Pick>
          <Pick label="Sort by" value={s.sort} onChange={(v) => set({ sort: v as SortBy })}><option value="mcap">By size</option><option value="ticker">A to Z</option><option value="shown">By {SHOWN.find((x) => x.v === s.shown)!.label.toLowerCase().replace('nav', 'NAV')}</option></Pick>
          <Pick label="Show in the list" value={s.shown} onChange={(v) => set({ shown: v as Shown })}>{SHOWN.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}</Pick>
        </div>
      </div>
      {rows.length === 0 ? <p className="side-empty">Your list is empty. Open a REIT and choose Add, or <button className="link" onClick={() => set({ list: 'all' })}>see all {ix.reits.length}</button>.</p> : (
        <ul className="rows">{rows.map((x) => <SideRow key={x.r.ticker} r={x.r} text={x.text} tone={x.tone} say={x.say} on={open === x.r.ticker} go={go} />)}</ul>
      )}
      <div className="side-foot"><Link href="/method">Method and glossary</Link></div>
    </aside>
  )
}

const cycle = () => set((s) => ({ shown: next(s.shown) }))
const SideRow = memo(function SideRow({ r, text, tone, say, on, go }: Omit<Row, 'key'> & { on: boolean; go: (to: string) => void }) {
  return (
    <li className="row" data-on={on || undefined} onClick={(e) => { if (!(e.target as HTMLElement).closest('a, button')) go(`/reit/${r.ticker}`) }}>
      <Link href={`/reit/${r.ticker}`} aria-current={on ? 'page' : undefined}><b translate="no">{r.ticker}</b><span translate="no">{r.name}</span></Link>
      <Spark pts={r.spark ?? []} />
      <span className="row-v"><span>{r.price.close === null ? 'n/a' : fmtUsd(r.price.close).slice(1)}</span>
        <button className={`pill pill-${tone}`} onClick={cycle} aria-label={`${r.ticker} ${say}: ${text}. Show something else`}>{text}</button></span>
    </li>
  )
})

/** Three months of closes. Color follows the direction over the period, not the last day. */
export function Spark({ pts }: { pts: number[] }) {
  if (pts.length < 5) return <span className="spark" />
  const lo = Math.min(...pts), hi = Math.max(...pts), w = 64, h = 26
  const y = (v: number) => 2 + (1 - (v - lo) / (hi - lo || 1)) * (h - 4)
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * w).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const up = pts.at(-1)! >= pts[0]!
  return (
    <svg className={`spark ${up ? 'is-up' : 'is-down'}`} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path className="spark-fill" d={`${line}V${h}H0Z`} /><path className="spark-base" d={`M0 ${y(pts[0]!).toFixed(1)}H${w}`} /><path className="spark-line" d={line} />
    </svg>
  )
}

function Pick({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return <select className="pick" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
}

export function ThemeButton() {
  const { theme } = useStore()
  const nxt: Record<Theme, Theme> = { dark: 'light', light: 'system', system: 'dark' }
  const name: Record<Theme, string> = { system: 'automatic', light: 'light', dark: 'dark' }
  return (
    <button className="icon-btn" onClick={() => applyTheme(nxt[theme])} aria-label={`Appearance: ${name[theme]}. Switch to ${name[nxt[theme]]}`} title={`Appearance: ${name[theme]}`}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        {theme === 'dark' ? <path d="M16 11.6A6.6 6.6 0 0 1 8.4 4a6.6 6.6 0 1 0 7.6 7.6Z" /> : theme === 'light' ? <><circle cx="10" cy="10" r="3.4" /><path d="M10 2.6v1.6M10 15.8v1.6M2.6 10h1.6M15.8 10h1.6M4.8 4.8l1.1 1.1M14.1 14.1l1.1 1.1M4.8 15.2l1.1-1.1M14.1 5.9l1.1-1.1" /></> : <><circle cx="10" cy="10" r="6.4" /><path d="M10 3.6v12.8a6.4 6.4 0 0 0 0-12.8Z" className="solid" /></>}
      </svg>
    </button>
  )
}
