import { parse } from 'node-html-parser'

/**
 * Leitura do release de resultados (Exhibit 99 do 8-K, item 2.02).
 * FFO, Core FFO e AFFO por ação só existem aqui: não são GAAP e não vêm no XBRL.
 * O valor extraído passa por checagem contra o FFO calculado antes de ser aceito (ver build.ts).
 */
export interface ReleaseRow { label: string; nums: number[] }
export interface ReleaseMetrics {
  ffoPerShare?: ReleaseRow[]
  coreFfoPerShare?: ReleaseRow[]
  affoPerShare?: ReleaseRow[]
}

const clean = (t: string) => t.replace(/&nbsp;|&#160;|\u00a0/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim()

export function toNumber(cell: string): number | null {
  const t = cell.replace(/[$,\s]/g, '')
  const m = t.match(/^\(?(-?\d*\.?\d+)\)?%?$/)
  if (!m) return null
  const n = Number(m[1])
  return Number.isFinite(n) ? (t.startsWith('(') ? -n : n) : null
}

export function tableRows(html: string): ReleaseRow[] {
  const root = parse(html, { comment: false })
  return root.querySelectorAll('tr').flatMap((tr) => {
    const cells = tr.querySelectorAll('td,th').map((c) => clean(c.text)).filter((c) => c && c !== '$' && c !== ')' && c !== '%')
    const label = cells[0] ?? ''
    if (!/[a-z]{3}/i.test(label)) return []
    const nums = cells.slice(1).map((c) => toNumber(c.replace(/\)$/, '').replace(/^\((?=[^)]*$)/, '-'))).filter((n): n is number => n !== null)
    return nums.length ? [{ label, nums }] : []
  })
}

const PER_SHARE = /per\s+(?:(?:weighted\s+average\s+)?(?:diluted|fully diluted|common)\s+)*(?:common\s+)?(?:share|unit)|per diluted|\/\s*share|- diluted|–\s*diluted|—\s*diluted/i
const FFO = /\bffo\b|funds from operations/i
const CORE = /\bcore\b|\bnormalized\b|as adjusted|\badjusted ffo\b|\boperating ffo\b|\brecurring\b|comparable/i
const AFFO = /\baffo\b|adjusted funds from operations|funds available for distribution|\bfad\b|\bcad\b/i
const SKIP = /guidance|payout|growth|change|low|high|estimate|multiple|percent|%|divid/i

export function releaseMetrics(html: string): ReleaseMetrics {
  const rows = tableRows(html).filter((r) => PER_SHARE.test(r.label) && !SKIP.test(r.label) && r.nums.some((n) => Math.abs(n) < 60))
  const affo = rows.filter((r) => AFFO.test(r.label))
  const core = rows.filter((r) => FFO.test(r.label) && CORE.test(r.label) && !AFFO.test(r.label))
  const ffo = rows.filter((r) => FFO.test(r.label) && !CORE.test(r.label) && !AFFO.test(r.label))
  return { ffoPerShare: ffo, coreFfoPerShare: core, affoPerShare: affo }
}

/** Primeira linha cujo primeiro número cabe na faixa esperada em torno do FFO calculado. */
export function acceptRow(rows: ReleaseRow[] | undefined, reference: number | null, lowMul: number, highMul: number): ReleaseRow | null {
  if (!rows?.length || reference === null || reference <= 0) return null
  return rows.find((r) => r.nums[0]! >= reference * lowMul && r.nums[0]! <= reference * highMul) ?? null
}
