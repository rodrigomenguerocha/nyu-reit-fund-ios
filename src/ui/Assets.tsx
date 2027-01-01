import { useState } from 'react'
import { fmtBig, fmtDate, fmtNum, fmtPct } from '../core/format.ts'
import type { AssetRow, ReitDetail } from '../core/types.ts'
import { Section } from './Reit.tsx'

const PAGE = 10
type Key = 'noi' | 'size' | 'name'
const KEYS: { k: Key; label: string }[] = [{ k: 'noi', label: 'Most NOI' }, { k: 'size', label: 'Largest' }, { k: 'name', label: 'A to Z' }]
const order: Record<Key, (a: AssetRow, b: AssetRow) => number> = {
  noi: (a, b) => (b.noi ?? -1) - (a.noi ?? -1) || (b.noiShare ?? 0) - (a.noiShare ?? 0),
  size: (a, b) => Number(a.unit !== b.unit) * (a.unit === 'sq ft' ? -1 : 1) || (b.size ?? -1) - (a.size ?? -1),
  name: (a, b) => a.name.localeCompare(b.name),
}

/** What the company owns. Only REITs whose own documents have been read get a list. The others say where it is. */
export function Assets({ r }: { r: ReitDetail }) {
  const [place, setPlace] = useState<string | null>(null)
  const [key, setKey] = useState<Key>('noi')
  const [full, setFull] = useState(false)
  const a = r.assets
  if (!a) {
    const k = r.filings.find((f) => f.form === '10-K')
    return (
      <Section id="assets" title="Properties">
        <div className="card no-assets">
          <p><b>This property list is not loaded yet.</b></p>
          <p>{`It is in the annual report, under Item 2 and Schedule III, with the type and location of each property. Few REITs say how much NOI each one makes.`}</p>
          {k && <a href={k.url} target="_blank" rel="noreferrer"><span>{`Open the 10-K filed ${fmtDate(k.filed)}`}</span></a>}
        </div>
      </Section>
    )
  }
  const places = [...new Map(a.rows.map((x) => [x.location, a.rows.filter((y) => y.location === x.location)])).entries()].sort((x, y) => y[1].reduce((t, z) => t + (z.noiShare ?? 0), 0) - x[1].reduce((t, z) => t + (z.noiShare ?? 0), 0))
  const rows = a.rows.filter((x) => !place || x.location === place).sort(order[key])
  const region = a.level === 'region'
  const has = (k: 'owned' | 'occupied') => a.rows.some((x) => x[k] !== null)
  const known = a.rows.reduce((t, x) => t + (x.noi ?? 0), 0)
  const M = (v: number | null) => (v === null ? 'n/a' : fmtBig(v))
  return (
    <Section id="assets" title={region ? 'Properties by region' : 'Properties'} sub={region ? 'The company publishes NOI by region and not for each property.' : `${a.rows.length} properties on ${fmtDate(a.asOf)}, with the NOI the company reports for each one.`}>
      <div className="assets-ctl no-print">
        <div className="chips" role="group" aria-label="Filter by location">
          <button aria-pressed={!place} onClick={() => setPlace(null)}>All <small>{a.rows.length}</small></button>
          {places.map(([p, l]) => <button key={p} aria-pressed={place === p} onClick={() => setPlace(place === p ? null : p)}><span translate="no">{p}</span> <small>{l.length}</small></button>)}
        </div>
        <label className="sort"><span>Sort by</span><select value={key} onChange={(e) => setKey(e.target.value as Key)}>{KEYS.map((o) => <option key={o.k} value={o.k}>{o.label}</option>)}</select></label>
      </div>
      <table className="tbl assets">
        <thead><tr><th scope="col">{region ? 'Region' : 'Property'}</th><th scope="col">Type</th><th scope="col">Location</th><th scope="col">Size</th>{has('owned') && <th scope="col" className="c-own">Owned</th>}{has('occupied') && <th scope="col" className="c-occ">Occupied</th>}<th scope="col">{`NOI, ${a.period}`}</th><th scope="col" className="c-share">Share of NOI</th></tr></thead>
        <tbody>{rows.map((x, i) => (
          <tr key={x.name} className={!full && i >= PAGE ? 'more-row' : undefined}>
            <th scope="row"><b translate="no">{x.name}</b></th>
            <td data-l="Type" className="c-text">{x.type}</td>
            <td data-l="Location" className="c-text"><span translate="no">{x.location}</span></td>
            <td data-l="Size">{x.size === null ? <span className="num-na">n/a</span> : `${fmtNum(x.size)} ${x.unit}`}</td>
            {has('owned') && <td data-l="Owned" className="c-own">{fmtPct(x.owned, x.owned !== null && (x.owned * 100) % 1 ? 1 : 0)}</td>}
            {has('occupied') && <td data-l="Occupied" className="c-occ">{fmtPct(x.occupied)}</td>}
            <td data-l={`NOI, ${a.period}`} className="c-main" title={x.noiWhy}>{x.noi === null ? <span className="num-na">n/a</span> : M(x.noi)}</td>
            <td data-l="Share of NOI" className="c-share">{fmtPct(x.noiShare)}</td>
          </tr>
        ))}</tbody>
      </table>
      {rows.length > PAGE && !full && <button className="btn more no-print" onClick={() => setFull(true)}>{`Show all ${rows.length}`}</button>}
      <p className="fine">{`${a.note} ${a.noiTotal !== null && !region ? `The rows with an NOI add up to ${M(known)} of the ${M(a.noiTotal)} total. ` : ''}${a.rows.some((x) => x.noiWhy) ? 'Where NOI says n/a, the company groups that property with others. ' : ''}`}{a.docs.map((d, i) => <span key={d.where}>{i > 0 && ', '}<a href={d.url} target="_blank" rel="noreferrer"><span>{`${d.label}, ${d.where}`}</span></a></span>)}.</p>
    </Section>
  )
}
