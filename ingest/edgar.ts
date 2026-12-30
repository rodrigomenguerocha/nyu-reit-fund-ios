import { get, getJson } from './http.ts'
import type { CompanyFacts } from './xbrl.ts'

const pad = (cik: string | number) => String(cik).padStart(10, '0')
export const filingUrl = (cik: string | number, accn: string) =>
  `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accn.replaceAll('-', '')}/${accn}-index.htm`

export interface Listed { cik: number; name: string; ticker: string; exchange: string }

export async function listedCompanies(maxAge: number): Promise<Map<string, Listed>> {
  const { data } = await getJson<{ fields: string[]; data: [number, string, string, string | null][] }>('https://www.sec.gov/files/company_tickers_exchange.json', maxAge)
  return new Map(data.data.map(([cik, name, ticker, exchange]) => [ticker, { cik, name, ticker, exchange: exchange ?? '' }]))
}

export interface Submissions {
  cik: string; name: string; sic: string; tickers: string[]; exchanges: string[]
  filings: { recent: { accessionNumber: string[]; filingDate: string[]; reportDate: string[]; form: string[]; primaryDocument: string[]; items: string[] } }
}
export interface Filing { form: string; filed: string; period: string | null; accn: string; url: string; items: string }

export async function submissions(cik: number, maxAge: number) {
  const { data, collectedAt } = await getJson<Submissions>(`https://data.sec.gov/submissions/CIK${pad(cik)}.json`, maxAge)
  const r = data.filings.recent
  const filings: Filing[] = r.accessionNumber.map((accn, i) => ({
    form: r.form[i]!, filed: r.filingDate[i]!, period: r.reportDate[i] || null, accn, items: r.items[i] ?? '',
    url: r.primaryDocument[i] ? `https://www.sec.gov/Archives/edgar/data/${cik}/${accn.replaceAll('-', '')}/${r.primaryDocument[i]}` : filingUrl(cik, accn),
  }))
  return { info: data, filings, collectedAt }
}

export const companyFacts = (cik: number, maxAge: number) =>
  getJson<CompanyFacts>(`https://data.sec.gov/api/xbrl/companyfacts/CIK${pad(cik)}.json`, maxAge)

/** CIKs com SIC 6798 (REIT), para achar empresas que ainda não estão na lista. */
export async function sicSweep(maxAge: number): Promise<Set<number>> {
  const out = new Set<number>()
  for (let start = 0; start < 6000; start += 100) {
    const { text } = await get(`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&SIC=6798&type=10-Q&owner=exclude&count=100&start=${start}&output=atom`, maxAge)
    const ciks = [...text.matchAll(/<cik>(\d+)<\/cik>/gi)].map((m) => Number(m[1]))
    ciks.forEach((c) => out.add(c))
    if (ciks.length < 100) break
  }
  return out
}

/** Exhibit 99.x do 8-K de resultados (item 2.02). */
export async function releaseExhibits(cik: number, accn: string): Promise<{ url: string; type: string }[]> {
  const { text } = await get(filingUrl(cik, accn), Infinity)
  const rows = text.split(/<tr/i).slice(1)
  return rows.flatMap((row) => {
    const type = row.match(/>\s*(EX-99[^<\s]*)\s*</i)?.[1]
    const href = row.match(/href="([^"]+\.html?)"/i)?.[1]?.replace('/ix?doc=', '')
    return type && href ? [{ type, url: new URL(href, 'https://www.sec.gov').href }] : []
  })
}
