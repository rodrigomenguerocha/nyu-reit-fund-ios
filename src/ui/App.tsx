import { useEffect, type ReactNode } from 'react'
import { Link, Redirect, Route, Router, Switch, useLocation } from 'wouter'
import { useHashLocation } from 'wouter/use-hash-location'
import { fmtDate } from '../core/format.ts'
import type { DataIndex } from '../core/types.ts'
import { CapRates } from './CapRates.tsx'
import { Compare } from './Compare.tsx'
import { useIndex } from './data.ts'
import { Market } from './Market.tsx'
import { Method } from './Method.tsx'
import { Reit } from './Reit.tsx'
import { Sidebar } from './Sidebar.tsx'
import { SourceProvider } from './Source.tsx'
import { Terms } from './Terms.tsx'

const TABS: { href: string; label: string; icon: ReactNode }[] = [
  { href: '/', label: 'REITs', icon: <><path d="M4 7h9M4 12h9M4 17h9" /><path d="m16 15 2-4 2 3 1.5-5" /></> },
  { href: '/market', label: 'Market', icon: <><path d="M4 20V9.5L10 6v14" /><path d="M10 20V4l10 4v12" /><path d="M3 20h18M14 10.5v.01M17 11.5v.01M14 14v.01M17 15v.01" /></> },
  { href: '/cap-rates', label: 'Cap rates', icon: <><path d="M4 7h16M4 12h16M4 17h16" /><circle cx="9" cy="7" r="2" /><circle cx="15" cy="12" r="2" /><circle cx="11" cy="17" r="2" /></> },
  { href: '/compare', label: 'Compare', icon: <path d="M5 20v-7M10 20V9M15 20v-5M20 20V5" /> },
  { href: '/method', label: 'Glossary', icon: <><rect x="5" y="3.5" width="14" height="17" rx="3" /><path d="M8.5 8h7M8.5 12h7M8.5 16h4" /></> },
]
const isOn = (href: string, loc: string) => (href === '/' ? loc === '/' || loc.startsWith('/reit') : loc.startsWith(href))

function Shell() {
  const [loc] = useLocation()
  const ix = useIndex()
  useEffect(() => { scrollTo(0, 0) }, [loc.split('/')[1], loc.startsWith('/reit') ? loc : '']) // eslint-disable-line
  useEffect(() => {
    const t = loc.startsWith('/reit/') ? loc.split('/')[2]!.toUpperCase() : loc.startsWith('/compare') ? 'Compare' : loc === '/method' ? 'Method and glossary' : loc === '/market' ? 'Market overview' : loc.startsWith('/cap-rates') ? 'Cap rates by market' : ''
    document.title = t ? `${t} - REIT NAV` : 'REIT NAV'
  }, [loc])
  return (
    <div className="app" data-home={loc === '/' || undefined}>
      <a className="skip" href="#content" onClick={(e) => { e.preventDefault(); document.getElementById('content')?.focus() }}>Skip to content</a>
      {ix.state === 'ready' ? <Sidebar ix={ix.data} /> : <aside className="side-bar" />}
      <div className="pane">
        {ix.state === 'ready' && ix.data.dataset === 'example' && <div className="example-bar" role="status">Made-up example data. Nothing on this screen is real.</div>}
        <main id="content" tabIndex={-1}>
          {ix.state === 'loading' && <Loading what="Loading the list" />}
          {ix.state === 'error' && <Failure title={ix.missing ? 'No data yet' : 'The data did not load'} retry={ix.retry}>{ix.missing ? <>Run <code>npm run data</code> in the project folder to download the SEC filings and prices, then reload this page.</> : 'Check that the server is still running and try again.'}</Failure>}
          {ix.state === 'ready' && <Pages ix={ix.data} />}
        </main>
        <footer className="foot"><div className="wrap">
          {ix.state === 'ready' && <p>{`Financial statements from SEC EDGAR. Prices from ${ix.data.priceProvider ? priceName(ix.data) : 'no source yet'}. Collected ${fmtDate(ix.data.generatedAt)}.`}</p>}
          <p>Estimates for study. Not investment advice.</p>
        </div></footer>
      </div>
      <nav className="tabs" aria-label="Sections">
        {TABS.map((n) => <Link key={n.href} href={n.href} aria-current={isOn(n.href, loc) ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true">{n.icon}</svg><span>{n.label}</span></Link>)}
      </nav>
      <Terms />
    </div>
  )
}
export const priceName = (ix: DataIndex) => ix.reits.find((r) => r.price.provider)?.price.provider ?? ix.priceProvider ?? 'no source'

function Pages({ ix }: { ix: DataIndex }) {
  return (
    <Switch>
      <Route path="/"><Market ix={ix} /></Route>
      <Route path="/market"><Market ix={ix} /></Route>
      <Route path="/cap-rates/:id?">{(p) => <CapRates ix={ix} id={p.id ?? ''} />}</Route>
      <Route path="/reit/:t">{(p) => <Reit key={p.t} ticker={p.t.toUpperCase()} ix={ix} />}</Route>
      <Route path="/compare/:list?">{(p) => <Compare ix={ix} list={p.list ?? ''} />}</Route>
      <Route path="/case"><Redirect to="/compare" /></Route>
      <Route path="/method"><Method ix={ix} /></Route>
      <Route><Failure title="Page not found">Go back to the <Link href="/">list</Link> and search by ticker.</Failure></Route>
    </Switch>
  )
}

export function Loading({ what }: { what: string }) {
  return <div className="wrap loading" role="status"><span className="sr">{what}</span><div className="sk sk-title" /><div className="sk sk-line" /><div className="sk sk-block" /><div className="sk sk-block" /></div>
}
export function Failure({ title, children, retry }: { title: string; children: ReactNode; retry?: () => void }) {
  return <section className="wrap failure"><h1>{title}</h1><p>{children}</p>{retry && <button className="btn btn-main" onClick={retry}>Try again</button>}</section>
}

export const App = () => <Router hook={useHashLocation}><SourceProvider><Shell /></SourceProvider></Router>
