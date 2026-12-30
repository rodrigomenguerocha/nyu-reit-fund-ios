import { useEffect, type ReactNode } from 'react'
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

const NAV: { href: string; label: string; short: string; icon: ReactNode }[] = [
  { href: '/', label: 'Explore', short: 'Explore', icon: <><path d="M4 20V9.5L10 6v14" /><path d="M10 20V4l10 4v12" /><path d="M3 20h18M14 10.5v.01M17 11.5v.01M14 14v.01M17 15v.01" /></> },
  { href: '/case', label: 'Cousins vs. Essex', short: 'Case', icon: <><path d="M12 4v16M7 20h10M5 7h14" /><path d="m5 7-2.5 6.5a2.6 2.6 0 0 0 5 0L5 7ZM19 7l-2.5 6.5a2.6 2.6 0 0 0 5 0L19 7Z" /></> },
  { href: '/compare', label: 'Compare', short: 'Compare', icon: <path d="M5 20v-7M10 20V9M15 20v-5M20 20V5" /> },
  { href: '/method', label: 'Method', short: 'Method', icon: <><rect x="5" y="3.5" width="14" height="17" rx="3" /><path d="M8.5 8h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h3.5" /></> },
]
const isOn = (href: string, loc: string) => (href === '/' ? loc === '/' || loc.startsWith('/reit') : loc.startsWith(href))

function ThemeButton() {
  const { theme } = useStore()
  const next: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' }
  const name: Record<Theme, string> = { system: 'automatic', light: 'light', dark: 'dark' }
  return (
    <button className="icon-btn" onClick={() => applyTheme(next[theme])} aria-label={`Appearance: ${name[theme]}. Switch to ${name[next[theme]]}`} title={`Appearance: ${name[theme]}`}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        {theme === 'dark' ? <path d="M16 11.6A6.6 6.6 0 0 1 8.4 4a6.6 6.6 0 1 0 7.6 7.6Z" /> : theme === 'light' ? <><circle cx="10" cy="10" r="3.4" /><path d="M10 2.6v1.6M10 15.8v1.6M2.6 10h1.6M15.8 10h1.6M4.8 4.8l1.1 1.1M14.1 14.1l1.1 1.1M4.8 15.2l1.1-1.1M14.1 5.9l1.1-1.1" /></> : <><circle cx="10" cy="10" r="6.4" /><path d="M10 3.6v12.8a6.4 6.4 0 0 0 0-12.8Z" className="solid" /></>}
      </svg>
    </button>
  )
}

function Shell() {
  const [loc] = useLocation()
  const ix = useIndex()
  useEffect(() => { scrollTo(0, 0) }, [loc.split('/')[1], loc.startsWith('/reit') ? loc : '']) // eslint-disable-line
  useEffect(() => {
    const t = loc.startsWith('/reit/') ? loc.split('/')[2]!.toUpperCase() : loc === '/case' ? 'Cousins vs. Essex' : loc.startsWith('/compare') ? 'Compare' : loc === '/method' ? 'Method' : ''
    document.title = t ? `${t} - REIT NAV` : 'REIT NAV'
  }, [loc])
  return (
    <>
      <a className="skip" href="#content" onClick={(e) => { e.preventDefault(); document.getElementById('content')?.focus() }}>Skip to content</a>
      <header className="top">
        <div className="wrap top-in">
          <Link href="/" className="brand" aria-label="REIT NAV, home">REIT NAV</Link>
          <nav aria-label="Main">{NAV.map((n) => <Link key={n.href} href={n.href} aria-current={isOn(n.href, loc) ? 'page' : undefined}>{n.label}</Link>)}</nav>
          {loc !== '/' && ix.state === 'ready' && <SearchBox reits={ix.data.reits} />}
          <ThemeButton />
        </div>
      </header>
      {ix.state === 'ready' && ix.data.dataset === 'example' && <div className="example-bar" role="status">Made-up example data. Nothing on this screen is real.</div>}
      <main id="content" tabIndex={-1}>
        {ix.state === 'loading' && <Loading what="Loading the list of REITs" />}
        {ix.state === 'error' && <Failure title={ix.missing ? 'No data yet' : 'The data did not load'} retry={ix.retry}>{ix.missing ? <>Run <code>npm run data</code> in the project folder to download the SEC filings and prices, then reload this page.</> : 'Check that the server is still running and try again.'}</Failure>}
        {ix.state === 'ready' && <Pages ix={ix.data} />}
      </main>
      <footer className="foot"><div className="wrap">
        {ix.state === 'ready' && <p>Financial statements from SEC EDGAR. Prices from {ix.data.priceProvider ? priceName(ix.data) : 'no source yet'}. Collected {fmtDate(ix.data.generatedAt)}.</p>}
        <p>Estimates for study. Not investment advice.</p>
      </div></footer>
      <nav className="tabs" aria-label="Sections">
        {NAV.map((n) => <Link key={n.href} href={n.href} aria-current={isOn(n.href, loc) ? 'page' : undefined}><svg viewBox="0 0 24 24" aria-hidden="true">{n.icon}</svg>{n.short}</Link>)}
      </nav>
    </>
  )
}
export const priceName = (ix: DataIndex) => ix.reits.find((r) => r.price.provider)?.price.provider ?? ix.priceProvider ?? 'no source'

function Pages({ ix }: { ix: DataIndex }) {
  return (
    <Switch>
      <Route path="/"><Home ix={ix} /></Route>
      <Route path="/reit/:t">{(p) => <Reit key={p.t} ticker={p.t.toUpperCase()} ix={ix} />}</Route>
      <Route path="/case"><Case ix={ix} /></Route>
      <Route path="/compare/:list?">{(p) => <Compare ix={ix} list={p.list ?? ''} />}</Route>
      <Route path="/method"><Method ix={ix} /></Route>
      <Route><Failure title="Page not found">Go back to <Link href="/">Explore</Link> and search by ticker.</Failure></Route>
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
