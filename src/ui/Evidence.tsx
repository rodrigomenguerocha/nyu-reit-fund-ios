import { fmtPct, fmtUsd } from '../core/format.ts'
import { impliedPropertyValue } from '../core/nav.ts'
import type { ReitDetail } from '../core/types.ts'
import type { Valuation } from '../core/valuation.ts'

const perUnit = (v: number, unit: string) => (v >= 1e4 ? `$${Math.round(v / 1e3).toLocaleString('en-US')}K` : fmtUsd(v, 0)) + ` per ${unit}`

/** Real deals next to the cap rate on screen, so the assumption can be argued with something other than opinion. */
export function Evidence({ r, v }: { r: ReitDetail; v: Valuation }) {
  const c = r.curated
  if (!c?.evidence?.length) return null
  const mine = v.propertyValue.value, mkt = impliedPropertyValue({ price: r.price.close, units: v.inputs.units, netDebt: v.inputs.netDebt, otherAssets: v.inputs.otherAssets, otherLiabilities: v.inputs.otherLiabilities }).value
  return (
    <div className="evidence">
      {c.size && mine !== null && (
        <div className="ev-check">
          <div><span>At your {fmtPct(v.inputs.capRate, 2)}</span><strong>{perUnit(mine / c.size.count, c.size.unit)}</strong></div>
          {mkt !== null && <div><span>At the share price</span><strong>{perUnit(mkt / c.size.count, c.size.unit)}</strong></div>}
        </div>
      )}
      <ul>
        {c.evidence.map((e) => (
          <li key={e.label}>
            <div><b>{e.label}</b><p>{e.detail}</p><a href={e.url} target="_blank" rel="noreferrer">{e.source}</a></div>
            {e.cap !== undefined && <div className="ev-cap"><strong>{fmtPct(e.cap)}</strong><small>{e.basis}</small></div>}
          </li>
        ))}
      </ul>
      {c.capNote && <p className="fine">{c.capNote}{c.size && ` Size: ${c.size.count.toLocaleString('en-US')} ${c.size.unit === 'square foot' ? 'square feet' : `${c.size.unit}s`}, wholly owned and consolidated.`}</p>}
    </div>
  )
}
