import { CAP_RATE_GUIDE } from '../core/assumptions.ts'
import { fmtDate, fmtPct } from '../core/format.ts'
import { GLOSSARY } from '../core/glossary.ts'
import type { DataIndex } from '../core/types.ts'
import { priceName } from './App.tsx'

// The chart periods explain themselves next to the chart
const TERMS = Object.entries(GLOSSARY).filter(([k]) => !/^\d[MY]$/.test(k)).sort((a, b) => a[0].localeCompare(b[0], 'en', { sensitivity: 'base' }))

export function Method({ ix }: { ix: DataIndex }) {
  const eq = ix.reits.filter((r) => r.category === 'equity')
  const noi = eq.filter((r) => r.noi.quarterAnnualized.v !== null)
  const by = (c: string) => noi.filter((r) => r.noiConfidence === c).length
  return (
    <article className="wrap method">
      <header className="page-head"><h1>Method and glossary</h1><p>How each number is made, where it comes from and where it can fail. Acronyms are explained wherever they appear: point at one, or tap it on a phone.</p></header>
      <section id="glossary"><h2>Glossary</h2>
        <dl className="card terms">{TERMS.map(([k, t]) => <div key={k}><dt translate="no">{k}</dt><dd><b translate="no">{t.full}</b><span translate="no">{t.text}</span></dd></div>)}</dl></section>
      <section><h2>NAV per share</h2>
        <p>Property value is annual NOI divided by the cap rate. Net debt comes off. Other assets go in: joint venture stakes, projects and land. Other liabilities come out: preferred stock, outside partners and payables. What is left is divided by diluted shares plus operating partnership units.</p>
        <p className="formula">NAV per share = (NOI ÷ cap rate − net debt + other assets − other liabilities) ÷ (diluted shares + units)</p></section>
      <section><h2>Implied cap rate</h2>
        <p>The same math in reverse: the cap rate at which NAV would equal the share price.</p>
        <p className="formula">Implied cap rate = NOI ÷ (price × shares and units + net debt + other liabilities − other assets)</p>
        <p>If it is above the cap rate you think is fair, the stock trades at a discount. If it is below, at a premium.</p></section>
      <section><h2>Average of a market</h2>
        <p>The cap rate page averages the implied cap rates of REITs in the same market. By size adds up all their NOI and divides it by all their property value. Simple gives every REIT the same weight, and Median takes the one in the middle. REITs with uncertain NOI, a stopped price, joint ventures with no stated value, or a cap rate outside 2.5% to 15% are shown but not counted.</p>
        <p>A REIT below the average is expensive next to its peers, because investors accept less NOI for each dollar they pay.</p></section>
      <section><h2>NOI</h2>
        <p>NOI is not an official accounting measure and the SEC data does not include it. It is calculated up to three ways: revenue minus property expenses; operating income plus depreciation and overhead; and net income with interest, depreciation and non-operating items added back. Confidence is high when two of them agree within 4%, medium within 10%, and low when they disagree or only one is possible.</p>
        {noi.length > 0 && <p>{`Today ${noi.length} of ${eq.length} equity REITs have an NOI: ${by('high')} with high confidence, ${by('medium')} medium and ${by('low')} low. When someone has read a company's own report by hand, that NOI replaces the calculated one.`}</p>}
        <p>This NOI is GAAP. It includes straight-line rent, so for long leases it runs above cash NOI, and the reference cap rates are set a little higher to match.</p></section>
      <section><h2>FFO, Core FFO and AFFO</h2>
        <p>FFO follows the Nareit definition: net income to common shareholders plus real estate depreciation and impairment, minus gains on property sales. When an earnings release gives FFO per share, that number replaces the calculated one, as long as the two are compatible. Core FFO and AFFO use each company's own definition, so they do not compare perfectly across companies.</p></section>
      <section><h2>Occupancy, same-property growth and debt maturity</h2>
        <p>Companies publish these only in their earnings releases and supplements, not in the structured SEC data. They are unavailable until those documents are read, and the screen says so instead of guessing.</p></section>
      <section><h2>Reference cap rates</h2>
        <p>These are assumptions of this system, not market data. They are a starting point. Replace them with your own reading of recent sales.</p>
        <div className="card"><table className="sens caps"><thead><tr><th scope="col">Property type</th><th scope="col">Range</th><th scope="col">Reference</th></tr></thead>
          <tbody>{Object.entries(CAP_RATE_GUIDE).filter(([, g]) => g.fit !== 'none').map(([k, g]) => <tr key={k}><th scope="row">{g.label}{g.fitNote && <small>{g.fitNote}</small>}</th><td>{fmtPct(g.low, 2)} to {fmtPct(g.high, 2)}</td><td>{fmtPct(g.ref, 2)}</td></tr>)}</tbody></table></div></section>
      <section><h2>Data</h2>
        <p>{`Financial statements come from SEC EDGAR, with the accession number and a link to the original filing. Prices come from ${priceName(ix)} and are up to one trading day old. Last collected ${fmtDate(ix.generatedAt)}. When a number does not exist or fails a check, the screen says unavailable and gives the reason.`}</p></section>
    </article>
  )
}
