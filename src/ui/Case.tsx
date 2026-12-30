import { useState } from 'react'
import { Link } from 'wouter'
import { oralPitch } from '../core/caseScript.ts'
import { caveatsFor } from '../core/caveats.ts'
import { fmtDate, fmtMult, fmtNum, fmtPct, fmtPctAbs, fmtSignedPct, fmtUsd } from '../core/format.ts'
import { computeNav, navPerShareDelta, premiumToNav } from '../core/nav.ts'
import type { CuratedPoint, DataIndex, ReitDetail } from '../core/types.ts'
import { valueReit, type Assumptions, type Valuation } from '../core/valuation.ts'
import { Failure, Loading } from './App.tsx'
import { Empty, LineChart } from './charts.tsx'
import { CapRuler, Gap, Segmented } from './controls.tsx'
import { useReits } from './data.ts'
import { PriceLine, Section, SourcesSection } from './Reit.tsx'
import { Num } from './Source.tsx'
import { assumptionsFor, set, setCap, useStore } from './store.ts'
import { Bridge, SensitivityTable } from './valuationParts.tsx'

const PAIR = ['CUZ', 'ESS'] as const
const COLOR: Record<string, string> = { CUZ: 'var(--s1)', ESS: 'var(--s2)' }
interface Item { r: ReitDetail; a: Assumptions; v: Valuation; color: string; short: string }

export function Case({ ix }: { ix: DataIndex }) {
  const have = PAIR.filter((t) => ix.reits.some((r) => r.ticker === t))
  const d = useReits([...have])
  const s = useStore()
  if (have.length < 2) return <Failure title="O case precisa de CUZ e ESS">{ix.dataset === 'example' ? 'Os dados de exemplo usam empresas fictícias, então esta tela só funciona com dados reais.' : 'Uma das duas não está na base.'} Rode <code>npm run data -- --tickers=CUZ,ESS</code> e recarregue.</Failure>
  const bad = have.find((t) => d[t]?.state === 'error')
  if (bad) { const e = d[bad]; return <Failure title={`Não foi possível carregar ${bad}`} {...(e?.state === 'error' ? { retry: e.retry } : {})}>Confira o servidor e tente de novo.</Failure> }
  if (have.some((t) => d[t]?.state !== 'ready')) return <Loading what="Carregando Cousins e Essex" />
  const items = have.map<Item>((t) => { const x = d[t] as { state: 'ready'; data: ReitDetail }; const a = assumptionsFor(x.data, s); return { r: x.data, a, v: valueReit(x.data, a), color: COLOR[t]!, short: x.data.curated?.pitch.short.split(' ')[0] ?? t } })
  return <CaseView items={items} basis={s.basis} />
}

function CaseView({ items, basis }: { items: Item[]; basis: 'quarter' | 'ltm' }) {
  const shift = (bps: number) => items.forEach((x) => setCap(x.r.ticker, Math.round((x.a.capRate + bps / 1e4) * 1e5) / 1e5))
  const reset = () => set((s) => { const caps = { ...s.caps }; items.forEach((x) => delete caps[x.r.ticker]); return { caps, customOn: { ...s.customOn, CUZ: false, ESS: false } } })
  return (
    <article className="case">
      <header className="page-head case-head">
        <div><h1>Cousins ou Essex</h1><p>Mesma conta, mesmas regras, números do trimestre mais recente de cada uma. A resposta depende do cap rate que você defender.</p></div>
        <button className="btn btn-main no-print" onClick={() => print()}>Exportar PDF</button>
      </header>

      <div className="case-ctl no-print">
        <Segmented label="Base de NOI" value={basis} onChange={(b) => set({ basis: b, customOn: {} })} options={[{ v: 'quarter', label: 'Trimestre × 4' }, { v: 'ltm', label: 'Doze meses' }]} />
        <div className="shift-both"><span>Mover os dois</span><button className="btn" onClick={() => shift(-25)}>−25 bps</button><button className="btn" onClick={() => shift(25)}>+25 bps</button><button className="link" onClick={reset}>Restaurar</button></div>
      </div>

      <section className="duo" aria-label="Resumo das duas empresas">
        {items.map((x) => (
          <div className="panel duo-card" key={x.r.ticker}>
            <h2><i style={{ background: x.color }} /><Link href={`/reit/${x.r.ticker}`}>{x.r.curated?.pitch.short ?? x.r.name}</Link><span>{x.r.ticker}</span></h2>
            <PriceLine r={x.r} />
            <div className="duo-nav"><div><span className="hero-label">NAV por ação</span><strong>{fmtUsd(x.v.navPerShare.value)}</strong></div><Gap c={x.v.premium} size="lg" /></div>
            <CapRuler r={x.r} cap={x.a.capRate} implied={x.v.impliedCap} premium={x.v.premium} />
            <dl className="mini-facts">
              <div><dt>FFO por ação, {x.r.quarterLabel}</dt><dd><Num d={x.r.ffoPerShareQ} f={fmtUsd} title="FFO por ação" sources={x.r.sources} /></dd></div>
              <div><dt>Core FFO por ação</dt><dd><Num d={x.r.coreFfoPerShareQ} f={fmtUsd} title="Core FFO por ação" sources={x.r.sources} /></dd></div>
              <div><dt>Preço sobre FFO</dt><dd>{fmtMult(x.v.pFfo.value)}</dd></div>
              <div><dt>Dividend yield</dt><dd>{fmtPct(x.v.dividendYield.value)}</dd></div>
              <div><dt>NOI nas mesmas propriedades</dt><dd><Num d={x.r.sameStoreNoiGrowth} f={fmtSignedPct} title="NOI nas mesmas propriedades" sources={x.r.sources} /></dd></div>
              <div><dt>Ocupação</dt><dd><Num d={x.r.occupancy} f={fmtPct} title="Ocupação" sources={x.r.sources} /></dd></div>
              <div><dt>Dívida líquida sobre EBITDAre</dt><dd><Num d={x.r.netDebtToEbitdare} f={fmtMult} title="Alavancagem" sources={x.r.sources} /></dd></div>
            </dl>
          </div>
        ))}
      </section>

      <Thesis items={items} />

      <Section title="A conta das duas, linha por linha" sub="Clique em um número para abrir o filing."><div className="duo">{items.map((x) => <div key={x.r.ticker}><h3 className="co"><i style={{ background: x.color }} />{x.r.ticker}</h3><Bridge r={x.r} v={x.v} a={x.a} /></div>)}</div></Section>

      <Section title="Sensibilidade lado a lado" sub="O gráfico usa a mesma escala para as duas: quanto o preço está acima ou abaixo do NAV em cada cap rate. Onde a linha cruza o zero está o cap rate que o mercado precifica.">
        <Crossing items={items} />
        <div className="duo">{items.map((x) => <div key={x.r.ticker}><h3 className="co"><i style={{ background: x.color }} />{x.r.ticker}</h3><SensitivityTable v={x.v} r={x.r} /></div>)}</div>
      </Section>

      <Section title="Pontos fortes, pontos fracos e riscos">
        <div className="duo">{items.map((x) => <div key={x.r.ticker} className="swr"><h3 className="co"><i style={{ background: x.color }} />{x.r.ticker}</h3>{x.r.curated ? <><Points t="Pontos fortes" p={x.r.curated.strengths} /><Points t="Pontos fracos" p={x.r.curated.weaknesses} /><Points t="Riscos" p={x.r.curated.risks} /></> : <Empty why="Falta o arquivo de notas conferidas em data/curated." />}</div>)}</div>
      </Section>

      <Section title="Defesa oral em inglês" sub="Três frases por empresa, reescritas com as premissas desta tela. Ajuste o cap rate antes de decorar.">
        <div className="duo">{items.map((x) => <Script key={x.r.ticker} x={x} />)}</div>
      </Section>

      <Section title="Furos que o entrevistador pode cobrar">
        <div className="duo">{items.map((x) => <div key={x.r.ticker}><h3 className="co"><i style={{ background: x.color }} />{x.r.ticker}</h3><ul className="caveats one">{caveatsFor(x.r, x.a).map((c) => <li key={c.id}><h3>{c.title}</h3><p>{c.text}</p></li>)}</ul></div>)}</div>
      </Section>

      <div className="duo">{items.map((x) => <div key={x.r.ticker}><h3 className="co"><i style={{ background: x.color }} />{x.r.ticker}</h3><SourcesSection r={x.r} /></div>)}</div>
      <p className="print-only fine">Premissas: {items.map((x) => `${x.r.ticker} a ${fmtPct(x.a.capRate, 2)}, preço de ${fmtUsd(x.r.price.close)} em ${fmtDate(x.r.price.date)}, balanço de ${fmtDate(x.r.quarterEnd)}`).join('; ')}. Base de NOI: {basis === 'quarter' ? 'trimestre vezes quatro' : 'doze meses'}.</p>
    </article>
  )
}

/** A opinião do sistema, sempre condicionada ao cap rate. */
function Thesis({ items }: { items: Item[] }) {
  const ok = items.filter((x) => x.v.premium.value !== null && x.v.impliedCap.value !== null)
  if (ok.length < 2) return <Empty why="Falta NOI, dívida ou preço de uma das empresas, então não há como comparar as teses." />
  const rank = [...ok].sort((a, b) => a.v.premium.value! - b.v.premium.value!)
  const best = rank[0]!, other = rank[1]!
  const cush = (x: Item) => Math.round((x.v.impliedCap.value! - x.a.capRate) * 1e4)
  const bp = best.v.premium.value!
  const flip = (x: Item) => fmtPct(x.v.impliedCap.value!, 2)
  return (
    <section className="thesis" aria-label="Tese">
      <h2>{bp < -0.03 ? <>Com estas premissas, a tese mais forte é comprar {best.short}.</> : bp > 0.03 ? <>Com estas premissas, nenhuma das duas está barata.</> : <>Com estas premissas, {best.short} está perto do NAV e {other.short} está acima.</>}</h2>
      <p>{best.short} negocia {fmtPctAbs(bp, 0)} {bp < 0 ? 'abaixo' : 'acima'} do NAV a {fmtPct(best.a.capRate, 2)}, e {other.short} {fmtPctAbs(other.v.premium.value!, 0)} {other.v.premium.value! < 0 ? 'abaixo' : 'acima'} a {fmtPct(other.a.capRate, 2)}.</p>
      <p className="thesis-if"><strong>A tese depende da premissa de cap rate.</strong> {items.map((x) => {
        const c = cush(x)
        return c > 0 ? `${x.short} só está barata se os imóveis valerem menos de ${flip(x)} de cap rate: a margem de erro é de ${c} pontos-base.` : `${x.short} só fica barata se você aceitar um cap rate abaixo de ${flip(x)}, ${Math.abs(c)} pontos-base menor que o assumido.`
      }).join(' ')} {(() => { const d = navPerShareDelta(best.v.inputs, 25).value; return d !== null && best.r.price.close ? `Em ${best.short}, 25 pontos-base mudam o NAV em ${fmtUsd(Math.abs(d))}, ou ${fmtPct(Math.abs(d) / best.r.price.close)} do preço.` : '' })()}</p>
    </section>
  )
}

function Crossing({ items }: { items: Item[] }) {
  const pts = (x: Item) => {
    const out: { x: number; y: number }[] = []
    for (let bps = -150; bps <= 150; bps += 12.5) {
      const p = premiumToNav(x.r.price.close, computeNav({ ...x.v.inputs, capRate: x.a.capRate + bps / 1e4 }).navPerShare).value
      if (p !== null && p < 1.5) out.push({ x: bps, y: p })
    }
    return out
  }
  const series = items.map((x) => ({ id: x.r.ticker, name: x.r.ticker, color: x.color, pts: pts(x) })).filter((s) => s.pts.length > 1)
  if (!series.length) return <Empty why="Sem NAV calculado para nenhuma das duas." />
  return <LineChart series={series} endLabels zero height={300} xTicks={[-150, -100, -50, 0, 50, 100, 150]} xFmt={(b) => (b === 0 ? 'premissa' : `${b > 0 ? '+' : '−'}${fmtNum(Math.abs(b), b % 1 ? 1 : 0)} bps`)} yFmt={(y) => fmtSignedPct(y, 0)} tipFmt={(y) => `${fmtPctAbs(y)} ${y < 0 ? 'abaixo' : 'acima'} do NAV`} hRef={{ y: 0, label: 'preço igual ao NAV' }} label="Prêmio ou desconto sobre o NAV conforme o cap rate se afasta da premissa" />
}

const Points = ({ t, p }: { t: string; p: CuratedPoint[] }) => (
  <div className="points"><h4>{t}</h4><ul>{p.map((x) => <li key={x.text}>{x.text}{x.url && <> <a href={x.url} target="_blank" rel="noreferrer">{x.source ?? 'fonte'}</a></>}</li>)}</ul></div>
)

function Script({ x }: { x: Item }) {
  const lines = oralPitch(x.r, x.v, x.a.basis)
  const [done, setDone] = useState(false)
  if (!lines.length) return <Empty why="Sem NAV ou preço, não há defesa para montar." />
  const copy = () => navigator.clipboard?.writeText(lines.join(' ')).then(() => { setDone(true); setTimeout(() => setDone(false), 1800) }, () => {})
  return (
    <div className="script panel" lang="en"><h3 className="co"><i style={{ background: x.color }} />{x.r.curated?.pitch.short ?? x.r.name}</h3>
      <ol>{lines.map((l) => <li key={l}>{l}</li>)}</ol>
      <button className="btn no-print" lang="pt-BR" onClick={copy}>{done ? 'Copiado' : 'Copiar'}</button>
    </div>
  )
}

