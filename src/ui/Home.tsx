import { useMemo, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { fmtBig, fmtDate, fmtMult, fmtPct, fmtPctAbs, fmtSignedPct, fmtUsd } from '../core/format.ts'
import type { DataIndex, ReitSummary } from '../core/types.ts'
import { valueReit, type Valuation } from '../core/valuation.ts'
import { Gap, MiniRuler, SearchBox, Segmented } from './controls.tsx'
import { assumptionsFor, set, useStore } from './store.ts'

type Row = { r: ReitSummary; v: Valuation; cap: number }
type Key = 'premium' | 'implied' | 'pffo' | 'yield' | 'mcap' | 'growth' | 'pb' | 'ticker'
const SORTS: { k: Key; label: string; get: (x: Row) => number | string | null; dir: 1 | -1; only?: 'equity' | 'mortgage' }[] = [
  { k: 'premium', label: 'Maior desconto para o NAV', get: (x) => x.v.premium.value, dir: 1, only: 'equity' },
  { k: 'implied', label: 'Maior cap rate implícito', get: (x) => x.v.impliedCap.value, dir: -1, only: 'equity' },
  { k: 'pffo', label: 'Menor múltiplo de FFO', get: (x) => x.v.pFfo.value, dir: 1, only: 'equity' },
  { k: 'pb', label: 'Menor preço sobre patrimônio', get: (x) => x.v.priceToBook.value, dir: 1, only: 'mortgage' },
  { k: 'yield', label: 'Maior dividend yield', get: (x) => x.v.dividendYield.value, dir: -1 },
  { k: 'mcap', label: 'Maior valor de mercado', get: (x) => x.v.marketCap.value, dir: -1 },
  { k: 'growth', label: 'Maior crescimento de NOI', get: (x) => x.r.sameStoreNoiGrowth.v ?? x.r.noiGrowthYoY.v, dir: -1, only: 'equity' },
  { k: 'ticker', label: 'Ordem alfabética', get: (x) => x.r.ticker, dir: 1 },
]

export function Home({ ix }: { ix: DataIndex }) {
  const s = useStore()
  const [, go] = useLocation()
  const [cat, setCat] = useState<'equity' | 'mortgage'>('equity')
  const [sector, setSector] = useState<string | null>(null)
  const [sort, setSort] = useState<{ k: Key; flip: boolean }>({ k: 'premium', flip: false })
  const [limit, setLimit] = useState(40)

  const rows = useMemo<Row[]>(() => ix.reits.map((r) => { const a = assumptionsFor(r, s); return { r, v: valueReit(r, a), cap: a.capRate } }), [ix, s])
  const inCat = rows.filter((x) => x.r.category === cat)
  const sectors = useMemo(() => { const m = new Map<string, number>(); inCat.forEach((x) => m.set(cat === 'mortgage' ? x.r.subsector : x.r.sector, (m.get(cat === 'mortgage' ? x.r.subsector : x.r.sector) ?? 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]) }, [ix, cat]) // eslint-disable-line
  const sorts = SORTS.filter((o) => !o.only || o.only === cat)
  const by = sorts.find((o) => o.k === sort.k) ?? sorts[0]!
  const shown = inCat.filter((x) => !sector || x.r.sector === sector || x.r.subsector === sector).sort((a, b) => {
    const x = by.get(a), y = by.get(b)
    if (x === null) return y === null ? a.r.ticker.localeCompare(b.r.ticker) : 1
    if (y === null) return -1
    const c = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
    return c * by.dir * (sort.flip ? -1 : 1)
  })

  // Ranking: só NOI com confiança alta ou média e negócios que cap rate descreve bem
  const rank = rows.filter((x) => x.r.category === 'equity' && x.v.premium.value !== null && x.r.noiConfidence !== 'baixa' && (!sector || x.r.sector === sector)).sort((a, b) => a.v.premium.value! - b.v.premium.value!)
  const below = rank.filter((x) => x.v.premium.value! < 0)
  const discounts = below.slice(0, 5)
  const premiums = rank.filter((x) => x.v.premium.value! > 0).reverse().slice(0, 5)
  // Uma escala só para as duas listas, para as barras serem comparáveis
  const rankMax = Math.max(0.05, ...[...discounts, ...premiums].map((x) => Math.min(1, Math.abs(x.v.premium.value!))))
  const priceDate = ix.reits.map((r) => r.price.date).filter(Boolean).sort().at(-1)
  const th = (k: Key, label: string) => (
    <th scope="col" aria-sort={by.k === k ? 'other' : undefined}><button onClick={() => setSort((x) => ({ k, flip: x.k === k ? !x.flip : false }))} className={by.k === k ? 'on' : ''}>{label}{by.k === k && <span aria-hidden="true">{(by.dir === 1) !== sort.flip ? ' ↑' : ' ↓'}</span>}</button></th>
  )

  return (
    <>
      <section className="lead">
        <h1>{rank.length > 0 ? <>{below.length} de {rank.length} REITs custam menos que os prédios que possuem.</> : 'Compare o preço da ação com o valor dos prédios.'}</h1>
        <p className="lead-sub">{rank.length > 0 ? <>Conta feita com o cap rate de referência de cada setor{s.shiftBps !== 0 && <> {s.shiftBps > 0 ? 'mais' : 'menos'} {Math.abs(s.shiftBps)} pontos-base</>} e preços de {fmtDate(priceDate)}. Mude a premissa e veja a resposta mudar.</> : 'Faltam preços ou NOI para montar o ranking.'}</p>
        <SearchBox reits={ix.reits} big />
      </section>

      <section className="panel premise" aria-label="Premissas gerais">
        <div className="premise-shift">
          <label htmlFor="shift">Todos os cap rates de referência</label>
          <output htmlFor="shift">{s.shiftBps === 0 ? 'sem ajuste' : `${s.shiftBps > 0 ? '+' : '−'}${Math.abs(s.shiftBps)} pontos-base`}</output>
          <input id="shift" type="range" min={-150} max={150} step={5} value={s.shiftBps} onChange={(e) => set({ shiftBps: Number(e.target.value) })} />
          <div className="shift-scale" aria-hidden="true"><span>Imóveis valem mais</span><span>Imóveis valem menos</span></div>
        </div>
        <div className="premise-basis">
          <span className="field-label">NOI usado na conta</span>
          <Segmented label="Base de NOI" value={s.basis} onChange={(basis) => set({ basis })} options={[{ v: 'quarter', label: 'Trimestre × 4' }, { v: 'ltm', label: 'Doze meses' }]} />
          {(Object.keys(s.caps).length > 0 || s.shiftBps !== 0) && <button className="link" onClick={() => set({ caps: {}, shiftBps: 0 })}>Restaurar referências{Object.keys(s.caps).length > 0 ? ` (${Object.keys(s.caps).length} ajustado${Object.keys(s.caps).length > 1 ? 's' : ''} por você)` : ''}</button>}
        </div>
      </section>

      {rank.length > 0 && (
        <section className="extremes" aria-label="Extremos">
          <RankList title="Maiores descontos" rows={discounts} max={rankMax} empty="Nenhum REIT abaixo do NAV com estas premissas." />
          <RankList title="Maiores prêmios" rows={premiums} max={rankMax} empty="Nenhum REIT acima do NAV com estas premissas." />
          <p className="fine">Um desconto grande pode ser oportunidade ou aviso: o mercado pode esperar queda do NOI. O ranking deixa de fora empresas cujo NOI foi calculado com confiança baixa.</p>
        </section>
      )}

      <section aria-label="Lista completa">
        <div className="list-head">
          <h2>{cat === 'equity' ? 'Equity REITs' : 'Mortgage REITs'}</h2>
          <Segmented label="Categoria" value={cat} onChange={(c) => { setCat(c); setSector(null) }} options={[{ v: 'equity', label: 'Imóveis' }, { v: 'mortgage', label: 'Mortgage' }]} />
          <label className="sort"><span>Ordenar por</span><select value={by.k} onChange={(e) => setSort({ k: e.target.value as Key, flip: false })}>{sorts.map((o) => <option key={o.k} value={o.k}>{o.label}</option>)}</select></label>
        </div>
        <div className="chips" role="group" aria-label="Filtrar por setor">
          <button aria-pressed={sector === null} onClick={() => setSector(null)}>Todos <small>{inCat.length}</small></button>
          {sectors.map(([n, c]) => <button key={n} aria-pressed={sector === n} onClick={() => setSector(sector === n ? null : n)}>{n} <small>{c}</small></button>)}
        </div>
        {shown.length === 0 ? <div className="chart-empty"><p>Nenhum REIT nesta combinação de filtros. <button className="link" onClick={() => setSector(null)}>Ver todos</button></p></div> : (
          <table className="screen">
            <thead><tr>
              {th('ticker', 'Empresa')}<th scope="col">Preço</th>
              {cat === 'equity' ? <>{<th scope="col">NAV por ação</th>}{th('premium', 'Preço contra NAV')}{th('implied', 'Cap implícito')}{th('pffo', 'P/FFO')}</> : <><th scope="col">Patrimônio por ação</th>{th('pb', 'P/Patrimônio')}</>}
              {th('yield', 'Yield')}{th('mcap', 'Valor de mercado')}{cat === 'equity' && th('growth', 'NOI em 12 meses')}
            </tr></thead>
            <tbody>
              {shown.slice(0, limit).map(({ r, v, cap }) => (
                <tr key={r.ticker} onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) go(`/reit/${r.ticker}`) }}>
                  <th scope="row"><Link href={`/reit/${r.ticker}`}><b>{r.ticker}</b><span>{r.name}</span></Link></th>
                  <td data-l="Preço">{fmtUsd(r.price.close)}<small>{fmtSignedPct(change(r), 1)}</small></td>
                  {cat === 'equity' ? <>
                    <td data-l="NAV por ação" title={v.navPerShare.reason}>{fmtUsd(v.navPerShare.value)}{r.noiConfidence === 'baixa' && <small className="warn">NOI incerto</small>}</td>
                    <td data-l="Preço contra NAV" className="c-gap"><Gap c={v.premium} /></td>
                    <td data-l="Cap implícito" title={v.impliedCap.reason}><span className="cap-cell">{fmtPct(v.impliedCap.value, 2)}<MiniRuler cap={cap} implied={v.impliedCap.value} /></span><small>ref. {fmtPct(cap, 2)}</small></td>
                    <td data-l="P/FFO" title={v.pFfo.reason}>{fmtMult(v.pFfo.value)}</td>
                  </> : <>
                    <td data-l="Patrimônio por ação">{fmtUsd(r.bookPerShare.v)}</td>
                    <td data-l="P/Patrimônio">{fmtMult(v.priceToBook.value, 2)}</td>
                  </>}
                  <td data-l="Yield" title={v.dividendYield.reason}>{fmtPct(v.dividendYield.value)}</td>
                  <td data-l="Valor de mercado">{fmtBig(v.marketCap.value)}</td>
                  {cat === 'equity' && <td data-l="NOI em 12 meses" title={r.noiGrowthYoY.why}>{fmtSignedPct(r.sameStoreNoiGrowth.v ?? r.noiGrowthYoY.v)}{r.sameStoreNoiGrowth.v !== null && <small>mesmas prop.</small>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {shown.length > limit && <button className="btn more" onClick={() => setLimit((l) => l + 60)}>Mostrar mais {Math.min(60, shown.length - limit)}</button>}
        {ix.excluded.length > 0 && (
          <details className="excluded"><summary>{ix.excluded.length === 1 ? '1 empresa ficou de fora' : `${ix.excluded.length} empresas ficaram de fora`}</summary>
            <ul>{ix.excluded.map((e) => <li key={e.ticker}><b>{e.ticker}</b> {e.name !== e.ticker && e.name}<span className="muted"> {e.why}.</span></li>)}</ul>
          </details>
        )}
      </section>
    </>
  )
}

export const change = (r: ReitSummary) => (r.price.close !== null && r.price.prevClose ? r.price.close / r.price.prevClose - 1 : null)

function RankList({ title, rows, empty, max }: { title: string; rows: Row[]; empty: string; max: number }) {
  return (
    <div className="rank">
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <ol>{rows.map(({ r, v, cap }) => {
          const p = v.premium.value!
          return (
            <li key={r.ticker}><Link href={`/reit/${r.ticker}`}>
              <span className="rank-id"><b>{r.ticker}</b><span>{r.name}</span></span>
              <span className="rank-v">{fmtPctAbs(p, 0)} {p < 0 ? 'abaixo' : 'acima'}</span>
              <span className="rank-bar"><i className={p < 0 ? 'is-disc' : 'is-prem'} style={{ width: `${(Math.min(1, Math.abs(p)) / max) * 100}%` }} /></span>
              <span className="rank-cap">{r.subsector}, referência {fmtPct(cap, 2)}</span>
            </Link></li>
          )
        })}</ol>
      )}
    </div>
  )
}
