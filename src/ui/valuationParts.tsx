import { useState } from 'react'
import { fmtBig, fmtNum, fmtPct, fmtUsd, parseNumber } from '../core/format.ts'
import { capRateLadder, computeNav, navPerShareDelta, sensitivity } from '../core/nav.ts'
import type { Datum, ReitDetail } from '../core/types.ts'
import { BRIDGE_KEYS, BRIDGE_META, type Assumptions, type Valuation } from '../core/valuation.ts'
import { Gap, Segmented } from './controls.tsx'
import { SensitivityChart } from './charts.tsx'
import { Num, calcDatum } from './Source.tsx'
import { set, toggleInclude, useStore } from './store.ts'

const big = (v: number | null) => fmtBig(v)

export function NoiBasisPicker({ r }: { r: ReitDetail }) {
  const s = useStore()
  const on = !!s.customOn[r.ticker]
  const cur = s.customNoi[r.ticker]
  const [t, setT] = useState<string | null>(null)
  const val = on ? 'custom' : s.basis
  return (
    <div className="basis">
      <span className="field-label">NOI behind the math</span>
      <Segmented label="NOI basis" value={val} options={[{ v: 'quarter', label: `${r.quarterLabel ?? 'Quarter'} × 4` }, { v: 'ltm', label: 'Last 12 months' }, { v: 'custom', label: 'My NOI' }]}
        onChange={(v) => {
          if (v === 'custom') set((x) => ({ customOn: { ...x.customOn, [r.ticker]: true }, customNoi: { ...x.customNoi, [r.ticker]: x.customNoi[r.ticker] ?? Math.round(r.noi.quarterAnnualized.v ?? r.noi.ltm.v ?? 0) } }))
          else set((x) => ({ basis: v, customOn: { ...x.customOn, [r.ticker]: false } }))
        }} />
      {on && (
        <label className="custom-noi">Annual NOI, in $ millions
          <input inputMode="decimal" value={t ?? fmtNum((cur ?? 0) / 1e6, 1)} onFocus={(e) => setT(e.target.value)} onChange={(e) => setT(e.target.value)}
            onBlur={(e) => { const n = parseNumber(e.target.value); if (n !== null && n > 0) set((x) => ({ customNoi: { ...x.customNoi, [r.ticker]: n * 1e6 } })); setT(null) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
      )}
    </div>
  )
}

/** The whole calculation, line by line, with a source on each number and a switch to drop items. */
export function Bridge({ r, v, a }: { r: ReitDetail; v: Valuation; a: Assumptions }) {
  const S = r.sources
  const basis = a.basis === 'quarter' ? `${r.quarterLabel} NOI × 4` : a.basis === 'ltm' ? 'NOI of the last twelve months' : 'NOI entered by you'
  return (
    <table className="bridge">
      <caption className="sr">From NOI to NAV per share</caption>
      <tbody>
        <tr><th scope="row">{basis}{a.basis !== 'custom' && r.noiConfidence && <small className={r.noiConfidence === 'low' ? 'warn' : ''}>{r.noiConfidence.charAt(0).toUpperCase() + r.noiConfidence.slice(1)} confidence. {r.noiConfidenceWhy}.</small>}</th><td><Num d={v.noi} f={big} title={basis} sources={S} /></td></tr>
        <tr><th scope="row">Divided by the cap rate</th><td className="plain">{fmtPct(a.capRate, 2)}</td></tr>
        <tr className="sum"><th scope="row">Estimated property value</th><td><Num d={calcDatum(v.propertyValue, 'Annual NOI divided by the assumed cap rate', v.noi)} f={big} title="Property value" sources={S} /></td></tr>
        <tr><th scope="row">Minus net debt<small>At book value, after cash</small></th><td><Num d={r.netDebt} f={(x) => fmtBig(x === null ? null : -x)} title="Net debt" sources={S} /></td></tr>
        {BRIDGE_KEYS.map((k) => {
          const m = BRIDGE_META[k], d = r.bridge[k], on = a.include[k]
          if (d.v === null || d.v === 0) return null
          return (
            <tr key={k} className={on ? '' : 'off'}>
              <th scope="row"><label className="switch"><input type="checkbox" checked={on} onChange={() => toggleInclude(k)} /><i aria-hidden="true" /><span>{m.sign === 1 ? 'Plus' : 'Minus'} {m.label.charAt(0).toLowerCase() + m.label.slice(1)}<small>{m.help}</small></span></label></th>
              <td><Num d={d} f={(x) => fmtBig(x === null ? null : m.sign * x)} title={m.label} sources={S} /></td>
            </tr>
          )
        })}
        <tr className="sum"><th scope="row">NAV</th><td><Num d={calcDatum(v.nav, 'Property value minus net debt, plus other assets, minus other liabilities', v.noi, r.netDebt)} f={big} title="NAV" sources={S} /></td></tr>
        <tr><th scope="row">Divided by shares and units<small>{r.units.note}</small></th><td><Num d={r.units} f={(x) => (x === null ? 'n/a' : `${fmtNum(x / 1e6, 1)}M`)} title="Diluted shares and units" sources={S} /></td></tr>
        <tr className="total"><th scope="row">NAV per share</th><td>{v.navPerShare.value === null ? <Num d={{ v: null, why: v.navPerShare.reason }} f={fmtUsd} title="NAV per share" /> : fmtUsd(v.navPerShare.value)}</td></tr>
      </tbody>
    </table>
  )
}

export function BridgeMissing({ r }: { r: ReitDetail }) {
  const miss = BRIDGE_KEYS.filter((k) => r.bridge[k].v === null)
  if (!miss.length) return null
  return <p className="fine">Left out because the SEC data does not show them separately: {miss.map((k) => BRIDGE_META[k].label.toLowerCase()).join(', ')}.</p>
}

export function SensitivityTable({ v, r, compact }: { v: Valuation; r: ReitDetail; compact?: boolean }) {
  const rows = sensitivity(v.inputs, r.price.close, capRateLadder(v.inputs.capRate, 0.0025, compact ? 3 : 4))
  if (v.navPerShare.value === null) return null
  return (
    <table className="sens">
      <thead><tr><th scope="col">Cap rate</th><th scope="col">NAV per share</th><th scope="col">Price vs. NAV</th></tr></thead>
      <tbody>{rows.map((x) => <tr key={x.capRate} className={x.isBase ? 'base' : ''}><th scope="row">{fmtPct(x.capRate, 2)}{x.isBase && <small>you</small>}</th><td>{fmtUsd(x.navPerShare.value)}</td><td><Gap c={x.premium} /></td></tr>)}</tbody>
      {v.impliedCap.value !== null && <tfoot><tr><th scope="row">{fmtPct(v.impliedCap.value, 2)}<small>market</small></th><td>{fmtUsd(r.price.close)}</td><td><span className="gap gap-flat">at NAV</span></td></tr></tfoot>}
    </table>
  )
}

export function curveRows(v: Valuation) {
  const c = v.inputs.capRate, imp = v.impliedCap.value ?? c
  const lo = Math.max(0.025, Math.floor((Math.min(c, imp) - 0.0125) * 400) / 400), hi = Math.ceil((Math.max(c, imp) + 0.0125) * 400) / 400
  const out: { capRate: number; nav: number }[] = []
  for (let i = 0; lo + i * 0.00125 <= hi + 1e-9; i++) {
    const capRate = Math.round((lo + i * 0.00125) * 1e6) / 1e6
    const n = computeNav({ ...v.inputs, capRate }).navPerShare.value
    if (n !== null) out.push({ capRate, nav: n })
  }
  return out
}

export function Sensitivity({ r, v }: { r: ReitDetail; v: Valuation }) {
  const d = navPerShareDelta(v.inputs, 25)
  return (
    <div className="split">
      <div className="card">
        <SensitivityChart rows={curveRows(v)} price={r.price.close} capRate={v.inputs.capRate} implied={v.impliedCap.value} />
        {d.value !== null && <p className="chart-note">From your assumption, 25 more basis points of cap rate {d.value < 0 ? 'take' : 'add'} {fmtUsd(Math.abs(d.value))} {d.value < 0 ? 'off' : 'to'} NAV per share{v.navPerShare.value ? `, or ${fmtPct(Math.abs(d.value / v.navPerShare.value))}` : ''}.</p>}
      </div>
      <div className="card"><SensitivityTable v={v} r={r} /></div>
    </div>
  )
}

/** NAV per share with today's cap rate applied to every past quarter. */
export function navHistory(r: ReitDetail, a: Assumptions): { end: string; v: number }[] {
  const q = r.quarters
  return q.flatMap((row, i) => {
    const noi = a.basis === 'ltm' ? (i >= 3 ? [0, 1, 2, 3].reduce<number | null>((t, k) => (t === null || q[i - k]!.d.noi?.v == null ? null : t + q[i - k]!.d.noi!.v!), 0) : null) : row.d.noi?.v != null ? row.d.noi.v * 4 : null
    let assets = 0, liabilities = 0
    for (const k of BRIDGE_KEYS) if (a.include[k]) { const x = (row.d[k] as Datum | undefined)?.v ?? 0; if (BRIDGE_META[k].sign === 1) assets += x; else liabilities += x }
    const n = computeNav({ noi, capRate: a.capRate, netDebt: row.d.netDebt?.v ?? null, otherAssets: assets, otherLiabilities: liabilities, units: row.d.totalUnits?.v ?? null }).navPerShare.value
    return n !== null && n > 0 ? [{ end: row.end, v: n }] : []
  })
}
