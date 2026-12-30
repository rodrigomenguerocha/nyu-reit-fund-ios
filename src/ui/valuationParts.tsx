import { useState } from 'react'
import { fmtBig, fmtNum, fmtPct, fmtUsd, parseLocale } from '../core/format.ts'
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
      <span className="field-label">NOI usado na conta</span>
      <Segmented label="Base de NOI" value={val} options={[{ v: 'quarter', label: `${r.quarterLabel ?? 'Trimestre'} × 4` }, { v: 'ltm', label: 'Doze meses' }, { v: 'custom', label: 'Meu NOI' }]}
        onChange={(v) => {
          if (v === 'custom') set((x) => ({ customOn: { ...x.customOn, [r.ticker]: true }, customNoi: { ...x.customNoi, [r.ticker]: x.customNoi[r.ticker] ?? Math.round(r.noi.quarterAnnualized.v ?? r.noi.ltm.v ?? 0) } }))
          else set((x) => ({ basis: v, customOn: { ...x.customOn, [r.ticker]: false } }))
        }} />
      {on && (
        <label className="custom-noi">NOI anual, em US$ milhões
          <input inputMode="decimal" value={t ?? fmtNum((cur ?? 0) / 1e6, 1)} onFocus={(e) => setT(e.target.value)} onChange={(e) => setT(e.target.value)}
            onBlur={(e) => { const n = parseLocale(e.target.value); if (n !== null && n > 0) set((x) => ({ customNoi: { ...x.customNoi, [r.ticker]: n * 1e6 } })); setT(null) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
      )}
    </div>
  )
}

/** A conta inteira, linha por linha, com origem em cada número e chave para tirar itens. */
export function Bridge({ r, v, a }: { r: ReitDetail; v: Valuation; a: Assumptions }) {
  const S = r.sources
  const basis = a.basis === 'quarter' ? `NOI do ${r.quarterLabel} × 4` : a.basis === 'ltm' ? 'NOI dos últimos doze meses' : 'NOI informado por você'
  return (
    <table className="bridge">
      <caption className="sr">Ponte do NOI até o NAV por ação</caption>
      <tbody>
        <tr><th scope="row">{basis}{a.basis !== 'custom' && r.noiConfidence && <small className={r.noiConfidence === 'baixa' ? 'warn' : ''}>Confiança {r.noiConfidence}. {r.noiConfidenceWhy}.</small>}</th><td><Num d={v.noi} f={big} title={basis} sources={S} /></td></tr>
        <tr><th scope="row">Dividido pelo cap rate</th><td className="plain">{fmtPct(a.capRate, 2)}</td></tr>
        <tr className="sum"><th scope="row">Valor estimado dos imóveis</th><td><Num d={calcDatum(v.propertyValue, 'NOI anual dividido pelo cap rate assumido', v.noi)} f={big} title="Valor dos imóveis" sources={S} /></td></tr>
        <tr><th scope="row">Menos dívida líquida<small>Pelo valor de livro, já descontado o caixa</small></th><td><Num d={r.netDebt} f={(x) => fmtBig(x === null ? null : -x)} title="Dívida líquida" sources={S} /></td></tr>
        {BRIDGE_KEYS.map((k) => {
          const m = BRIDGE_META[k], d = r.bridge[k], on = a.include[k]
          if (d.v === null || d.v === 0) return null
          return (
            <tr key={k} className={on ? '' : 'off'}>
              <th scope="row"><label className="switch"><input type="checkbox" checked={on} onChange={() => toggleInclude(k)} /><i aria-hidden="true" /><span>{m.sign === 1 ? 'Mais' : 'Menos'} {m.label.charAt(0).toLowerCase() + m.label.slice(1)}<small>{m.help}</small></span></label></th>
              <td><Num d={d} f={(x) => fmtBig(x === null ? null : m.sign * x)} title={m.label} sources={S} /></td>
            </tr>
          )
        })}
        <tr className="sum"><th scope="row">NAV</th><td><Num d={calcDatum(v.nav, 'Imóveis menos dívida líquida, mais outros ativos, menos outros passivos', v.noi, r.netDebt)} f={big} title="NAV" sources={S} /></td></tr>
        <tr><th scope="row">Dividido por ações e units<small>{r.units.note}</small></th><td><Num d={r.units} f={(x) => (x === null ? 'n/d' : `${fmtNum(x / 1e6, 1)} mi`)} title="Ações diluídas e units" sources={S} /></td></tr>
        <tr className="total"><th scope="row">NAV por ação</th><td>{v.navPerShare.value === null ? <Num d={{ v: null, why: v.navPerShare.reason }} f={fmtUsd} title="NAV por ação" /> : fmtUsd(v.navPerShare.value)}</td></tr>
      </tbody>
    </table>
  )
}

export function BridgeMissing({ r }: { r: ReitDetail }) {
  const miss = BRIDGE_KEYS.filter((k) => r.bridge[k].v === null)
  if (!miss.length) return null
  return <p className="fine">Ficaram de fora por não aparecerem em separado nos dados da SEC: {miss.map((k) => BRIDGE_META[k].label.toLowerCase()).join(', ')}.</p>
}

export function SensitivityTable({ v, r, compact }: { v: Valuation; r: ReitDetail; compact?: boolean }) {
  const rows = sensitivity(v.inputs, r.price.close, capRateLadder(v.inputs.capRate, 0.0025, compact ? 3 : 4))
  if (v.navPerShare.value === null) return null
  return (
    <table className="sens">
      <thead><tr><th scope="col">Cap rate</th><th scope="col">NAV por ação</th><th scope="col">Preço contra NAV</th></tr></thead>
      <tbody>{rows.map((x) => <tr key={x.capRate} className={x.isBase ? 'base' : ''}><th scope="row">{fmtPct(x.capRate, 2)}{x.isBase && <small>premissa</small>}</th><td>{fmtUsd(x.navPerShare.value)}</td><td><Gap c={x.premium} /></td></tr>)}</tbody>
      {v.impliedCap.value !== null && <tfoot><tr><th scope="row">{fmtPct(v.impliedCap.value, 2)}<small>implícito</small></th><td>{fmtUsd(r.price.close)}</td><td><span className="gap gap-flat">no NAV</span></td></tr></tfoot>}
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
      <div>
        <SensitivityChart rows={curveRows(v)} price={r.price.close} capRate={v.inputs.capRate} implied={v.impliedCap.value} />
        {d.value !== null && <p className="chart-note">A partir da premissa, cada 25 pontos-base a mais no cap rate {d.value < 0 ? 'tiram' : 'somam'} {fmtUsd(Math.abs(d.value))} do NAV por ação{v.navPerShare.value ? `, ou ${fmtPct(Math.abs(d.value / v.navPerShare.value))}` : ''}.</p>}
      </div>
      <SensitivityTable v={v} r={r} />
    </div>
  )
}

/** Série de NAV por ação com o cap rate de hoje aplicado a cada trimestre passado. */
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
