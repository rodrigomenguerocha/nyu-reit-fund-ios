import { getJson, get } from './http.ts'
import type { CompanyFacts } from './xbrl.ts'

const pad = (cik: string | number) => String(cik).padStart(10, '0')
export const filingUrl = (cik: string | number, accn: string) =>
  `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accn.replaceAll('-', '')}/${accn}-index.htm`

export interface Submissions {
  cik: string; name: string; sic: string; tickers: string[]; exchanges: (string | null)[]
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

/** Companies that report property on the balance sheet for a quarter. Used to find REITs missing from the universe. */
export async function propertyOwners(frame: string, maxAge: number): Promise<number[]> {
  const { data } = await getJson<{ data: { cik: number }[] }>(`https://data.sec.gov/api/xbrl/frames/us-gaap/RealEstateInvestmentPropertyNet/USD/${frame}.json`, maxAge)
  return data.data.map((x) => x.cik)
}

/** Filing documents live on www.sec.gov, which only answers clients that identify themselves with a contact. */
export const canReadDocuments = () => /\S+@\S+/.test(process.env.SEC_USER_AGENT ?? '')

/** Exhibit 99.x of the earnings 8-K (item 2.02). */
export async function releaseExhibits(cik: number, accn: string): Promise<{ url: string; type: string }[]> {
  const { text } = await get(filingUrl(cik, accn), Infinity)
  const rows = text.split(/<tr/i).slice(1)
  return rows.flatMap((row) => {
    const type = row.match(/>\s*(EX-99[^<\s]*)\s*</i)?.[1]
    const href = row.match(/href="([^"]+\.html?)"/i)?.[1]?.replace('/ix?doc=', '')
    return type && href ? [{ type, url: new URL(href, 'https://www.sec.gov').href }] : []
  })
}
