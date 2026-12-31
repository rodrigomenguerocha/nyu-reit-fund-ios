import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CAP_RATE_GUIDE } from './assumptions.ts'
import { splitTerms, termFor } from './glossary.ts'
import { BRIDGE_META } from './valuation.ts'

describe('acronyms', () => {
  it('finds each one, longest first', () => {
    expect(splitTerms('Core FFO and P/FFO, then FFO')).toEqual([{ term: 'Core FFO' }, ' and ', { term: 'P/FFO' }, ', then ', { term: 'FFO' }])
    expect(splitTerms('32 REITs, +25 bps, 3Q26 10-Q')).toEqual(['32 ', { term: 'REITs' }, ', +25 ', { term: 'bps' }, ', ', { term: '3Q26' }, ' ', { term: '10-Q' }])
  })
  it('leaves other words alone', () => {
    expect(splitTerms('Cousins trades at a cap rate of 8%')).toBeNull()
    expect(splitTerms('NAVAL SECTOR 13Q26')).toBeNull()
    expect(splitTerms('946.1M units and $75.6M of land')).toBeNull()
  })
  it('explains the cap rate in labels only', () => expect(splitTerms('Your cap rate', true)).toEqual(['Your ', { term: 'cap rate' }]))
  it('explains a chart period on its own', () => expect(splitTerms('6M')).toEqual([{ term: '6M' }]))
  it('spells out a quarter', () => expect(termFor('3Q26')?.full).toBe('Third quarter of 2026'))
})

/** Text the pipeline writes into the data files. A new acronym there fails here until the glossary explains it. */
describe('nothing on file is left unexplained', () => {
  const dir = join(import.meta.dirname, '..', '..', 'public', 'data', 'reits')
  const files = existsSync(dir) ? readdirSync(dir) : []
  const SHOWN = new Set(['note', 'why', 'noiConfidenceWhy', 'structureIssue', 'label', 'text', 'title', 'capNote', 'detail', 'basis', 'help', 'fitNote', 'followUp', 'cheap', 'rich', 'risk'])
  // Not acronyms in need of a definition: country, rating scale, page labels of company documents, tickers inside notes
  const PLAIN = /^(US|SF|S-\d.*|II|III|LLC|LP)$/
  const loose = (t: string) => (splitTerms(t) ?? [t]).flatMap((p) => (typeof p === 'string' ? p.match(/\b[A-Z][A-Z&]+[a-z]{0,2}\b/g) ?? [] : [])).filter((w) => !PLAIN.test(w))
  const scan = (o: unknown, found: Set<string>, own: string): void => {
    if (Array.isArray(o)) o.forEach((x) => scan(x, found, own))
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (typeof v === 'string' && SHOWN.has(k)) loose(v).filter((w) => w !== own).forEach((w) => found.add(w)); else scan(v, found, own) }
  }
  it.skipIf(!files.length)('in the company files', () => {
    const found = new Set<string>()
    for (const f of files) scan(JSON.parse(readFileSync(join(dir, f), 'utf8')), found, f.replace('.json', ''))
    expect([...found]).toEqual([])
  })
  it('in the assumptions and the NAV lines', () => {
    const found = new Set<string>()
    scan(CAP_RATE_GUIDE, found, ''); scan(BRIDGE_META, found, '')
    expect([...found]).toEqual([])
  })
})
