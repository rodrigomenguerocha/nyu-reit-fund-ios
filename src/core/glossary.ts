/**
 * Every acronym the interface may show, in plain words.
 * src/jsx turns each one on screen into a hover, focus or tap explanation, so a new acronym only needs an entry here.
 */
export interface Term { full: string; text: string }

export const GLOSSARY: Record<string, Term> = {
  REIT: { full: 'Real estate investment trust', text: 'A company that owns or finances property and must pay out at least 90% of its taxable income as dividends.' },
  NAV: { full: 'Net asset value', text: 'What the buildings are worth at a given cap rate, minus debt and other claims. Divide by shares and units to compare it with the stock price.' },
  NOI: { full: 'Net operating income', text: 'Rent and other property income minus the cost of running the buildings. It comes before interest, depreciation and head office costs.' },
  'Core FFO': { full: 'Core funds from operations', text: 'FFO without one-off items. Each company sets its own definition, so compare with care.' },
  'P/FFO': { full: 'Price to funds from operations', text: 'Share price divided by twelve months of FFO per share. It is what REIT investors use in place of a price to earnings ratio.' },
  AFFO: { full: 'Adjusted funds from operations', text: 'FFO minus the spending that keeps buildings leased, usually also minus rent booked but not yet received. Close to the cash available for dividends.' },
  FFO: { full: 'Funds from operations', text: 'Net income with real estate depreciation added back and gains on property sales taken out. The standard earnings measure for REITs.' },
  FAD: { full: 'Funds available for distribution', text: 'Another name some companies use for AFFO.' },
  EBITDAre: { full: 'Earnings before interest, taxes, depreciation and amortization, for real estate', text: 'Earnings before financing costs, without gains on property sales. Used to judge how heavy the debt is.' },
  'Cap rate': { full: 'Capitalization rate', text: 'One year of NOI divided by the value of the property. A higher cap rate means a lower value for the same income.' },
  capex: { full: 'Capital expenditures', text: 'Money spent on renovations, tenant build-outs and equipment. It is not part of NOI.' },
  bps: { full: 'Basis points', text: 'One basis point is 0.01 of a percentage point, so 25 basis points are 0.25%.' },
  GAAP: { full: 'Generally accepted accounting principles', text: 'The US accounting rules. GAAP rent is averaged over the lease, so it can differ from the cash received.' },
  SEC: { full: 'Securities and Exchange Commission', text: 'The US market regulator. Listed companies file their financial statements with it.' },
  EDGAR: { full: 'Electronic Data Gathering, Analysis, and Retrieval', text: 'The free public database of company filings run by the SEC.' },
  CIK: { full: 'Central Index Key', text: 'The permanent number the SEC gives each company. It stays the same when the ticker changes.' },
  XBRL: { full: 'eXtensible Business Reporting Language', text: 'The tags companies attach to each number in a filing, which is how this tool reads them.' },
  '10-K': { full: 'Form 10-K, annual report', text: 'The audited report a US company files with the SEC once a year.' },
  '10-Q': { full: 'Form 10-Q, quarterly report', text: 'The unaudited report a US company files with the SEC after each of the first three quarters.' },
  '8-K': { full: 'Form 8-K, current report', text: 'The filing for news that cannot wait for the next report, such as quarterly results.' },
  'DEF 14A': { full: 'Definitive proxy statement', text: 'The document a company sends shareholders before the annual meeting.' },
  NYSE: { full: 'New York Stock Exchange', text: 'The exchange where most US REITs trade.' },
  Nasdaq: { full: 'National Association of Securities Dealers Automated Quotations', text: 'The second large US stock exchange.' },
  Nareit: { full: 'National Association of Real Estate Investment Trusts', text: 'The US trade group for REITs. It sets the standard definition of FFO.' },
  USD: { full: 'United States dollar', text: 'Every price and amount here is in US dollars.' },
  YTD: { full: 'Year to date', text: 'From the first trading day of the year to the last close.' },
  '1M': { full: 'One month', text: 'Daily closes.' },
  '3M': { full: 'Three months', text: 'Daily closes.' },
  PDF: { full: 'Portable Document Format', text: 'A file ready to print or send. It keeps the numbers and cap rates now on screen.' },
  '6M': { full: 'Six months', text: 'Daily closes.' },
  '1Y': { full: 'One year', text: 'Daily closes for the last six months, weekly before that.' },
  '2Y': { full: 'Two years', text: 'Daily closes for the last six months, weekly before that.' },
}

const ALIAS: Record<string, string> = { REITs: 'REIT', NAVs: 'NAV', 'Core FFO': 'Core FFO', 'cap rate': 'Cap rate', 'cap rates': 'Cap rate', 'Cap rates': 'Cap rate', 'implied cap': 'Cap rate', 'Implied cap': 'Cap rate', Capex: 'capex', NASDAQ: 'Nasdaq' }
const QUARTER = ['First', 'Second', 'Third', 'Fourth']
const MONTHS = ['January to March', 'April to June', 'July to September', 'October to December']

/** "NAVs" → NAV, "3Q26" → third quarter of 2026. Null when the word is not in the glossary. */
export function termFor(token: string): Term | null {
  const q = token.match(/^([1-4])Q(\d\d)$/)
  if (q) return { full: `${QUARTER[Number(q[1]) - 1]} quarter of 20${q[2]}`, text: `${MONTHS[Number(q[1]) - 1]}. Companies with an unusual fiscal year are placed in the calendar quarter that fits best.` }
  return GLOSSARY[ALIAS[token] ?? token] ?? null
}

const esc = (s: string) => s.replace(/[/.-]/g, '\\$&')
/** Chart periods. They only count when they are the whole text, or "$75.6M" would be read as six months. */
const PERIOD = /^\d[MY]$/
const words = [...new Set([...Object.keys(GLOSSARY), ...Object.keys(ALIAS)])].filter((w) => !PERIOD.test(w) && (!/cap/i.test(w) || /capex/i.test(w))).sort((a, b) => b.length - a.length)
const make = (list: string[]) => new RegExp(`(?<![A-Za-z0-9])(${list.map(esc).join('|')}|[1-4]Q\\d\\d)(?![A-Za-z0-9])`, 'g')
const PROSE = make(words)
/** Labels also explain "cap rate". In running text it shows up too often to mark every time. */
const LABEL = make([...Object.keys(ALIAS).filter((w) => /cap /i.test(w) || /cap$/i.test(w)), 'Cap rate', ...words].sort((a, b) => b.length - a.length))

/** Splits a text into plain pieces and acronyms. Returns null when there is nothing to explain. */
export function splitTerms(text: string, label = false): (string | { term: string })[] | null {
  if (PERIOD.test(text)) return GLOSSARY[text] ? [{ term: text }] : null
  const re = label ? LABEL : PROSE
  const out: (string | { term: string })[] = []
  let at = 0
  for (const m of text.matchAll(re)) {
    if (m.index > at) out.push(text.slice(at, m.index))
    out.push({ term: m[0] })
    at = m.index + m[0].length
  }
  if (!out.length) return null
  if (at < text.length) out.push(text.slice(at))
  return out
}
