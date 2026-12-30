import { useEffect } from 'react'
import { Link, Route, Router, Switch, useLocation } from 'wouter'
import { useHashLocation } from 'wouter/use-hash-location'
import { fmtDate } from '../core/format.ts'
import type { DataIndex } from '../core/types.ts'
import { Case } from './Case.tsx'
import { Compare } from './Compare.tsx'
import { SearchBox } from './controls.tsx'
import { useIndex } from './data.ts'
import { Home } from './Home.tsx'
import { Method } from './Method.tsx'
import { Reit } from './Reit.tsx'
import { SourceProvider } from './Source.tsx'
import { applyTheme, useStore, type Theme } from './store.ts'

const NAV = [['/', 'Explorar'], ['/case', 'Case NYU'], ['/comparar', 'Comparar'], ['/metodo', 'Método']] as const

function ThemeButton() {
  const { theme } = useStore()
  const next: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' }
  const name: Record<Theme, string> = { system: 'do sistema', light: 'claro', dark: 'escuro' }
  return (
    <button className="icon-btn theme-btn" onClick={() => applyTheme(next[theme])} aria-label={`Tema ${name[theme]}. Mudar para ${name[next[theme]]}`} title={`Tema ${name[theme]}`}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        {theme === 'dark' ? <path d="M16 11.6A6.6 6.6 0 0 1 8.4 4a6.6 6.6 0 1 0 7.6 7.6Z" /> : theme === 'light' ? <><circle cx="10" cy="10" r="3.4" /><path d="M10 2.6v1.6M10 15.8v1.6M2.6 10h1.6M15.8 10h1.6M4.8 4.8l1.1 1.1M14.1 14.1l1.1 1.1M4.8 15.2l1.1-1.1M14.1 5.9l1.1-1.1" /></> : <><circle cx="10" cy="10" r="6.4" /><path d="M10 3.6v12.8a6.4 6.4 0 0 0 0-12.8Z" className="solid" /></>}
      </svg>
    </button>
  )
}

function Shell() {
  const [loc] = useLocation()
  const ix = useIndex()
  useEffect(() => { scrollTo(0, 0) }, [loc])
  return (
    <>
      <a className="skip" href="#conteudo" onClick={(e) => { e.preventDefault(); document.getElementById('conteudo')?.focus() }}>Pular para o conteúdo</a>
      <header className="top">
        <div className="wrap top-in">
          <Link href="/" className="brand" aria-label="REIT NAV, início">REIT NAV</Link>
          <nav aria-label="Principal">{NAV.map(([h, t]) => <Link key={h} href={h} aria-current={(h === '/' ? loc === '/' : loc.startsWith(h)) ? 'page' : undefined}>{t}</Link>)}</nav>
          {loc !== '/' && ix.state === 'ready' && <SearchBox reits={ix.data.reits} />}
          <ThemeButton />
        </div>
      </header>
      {ix.state === 'ready' && ix.data.dataset === 'example' && <div className="example-bar" role="status">Dados fictícios de exemplo. Nenhum número desta tela é real.</div>}
      <main id="conteudo" tabIndex={-1} className="wrap">
        {ix.state === 'loading' && <Loading what="Carregando a lista de REITs" />}
        {ix.state === 'error' && <Failure title={ix.missing ? 'Ainda não há dados coletados' : 'Não foi possível carregar os dados'} retry={ix.retry}>{ix.missing ? <>Rode <code>npm run data</code> na pasta do projeto para baixar os filings da SEC e os preços. Depois recarregue esta página.</> : 'Confira se o servidor continua rodando e tente de novo.'}</Failure>}
        {ix.state === 'ready' && <Pages ix={ix.data} />}
      </main>
      <footer className="wrap foot">
        <p>Estimativas para estudo. Não é recomendação de investimento.</p>
        {ix.state === 'ready' && <p>Demonstrações: SEC EDGAR. Preços: {ix.data.priceProvider ?? 'indisponíveis'}. Coletado em {fmtDate(ix.data.generatedAt)}.</p>}
      </footer>
    </>
  )
}

function Pages({ ix }: { ix: DataIndex }) {
  return (
    <Switch>
      <Route path="/"><Home ix={ix} /></Route>
      <Route path="/reit/:t">{(p) => <Reit key={p.t} ticker={p.t.toUpperCase()} ix={ix} />}</Route>
      <Route path="/case"><Case ix={ix} /></Route>
      <Route path="/comparar/:list?">{(p) => <Compare ix={ix} list={p.list ?? ''} />}</Route>
      <Route path="/metodo"><Method ix={ix} /></Route>
      <Route><Failure title="Página não encontrada">Volte para <Link href="/">Explorar</Link> e busque pelo ticker.</Failure></Route>
    </Switch>
  )
}

export function Loading({ what }: { what: string }) {
  return <div className="loading" role="status"><span className="sr">{what}</span><div className="sk sk-title" /><div className="sk sk-line" /><div className="sk sk-block" /><div className="sk sk-block" /></div>
}
export function Failure({ title, children, retry }: { title: string; children: React.ReactNode; retry?: () => void }) {
  return <section className="failure"><h1>{title}</h1><p>{children}</p>{retry && <button className="btn" onClick={retry}>Tentar de novo</button>}</section>
}

export const App = () => <Router hook={useHashLocation}><SourceProvider><Shell /></SourceProvider></Router>
