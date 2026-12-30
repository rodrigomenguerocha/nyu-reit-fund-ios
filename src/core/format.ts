const cache = new Map<string, Intl.NumberFormat>()
const nf = (min: number, max = min) => {
  const k = `${min}|${max}`
  let f = cache.get(k)
  if (!f) cache.set(k, (f = new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max })))
  return f
}
const minus = (s: string) => s.replace('-', '\u2212')

export const DASH = 'n/a'
export const fmtNum = (v: number | null, d = 0) => (v === null ? DASH : minus(nf(d).format(v)))
export const fmtUsd = (v: number | null, d = 2) => (v === null ? DASH : `${v < 0 ? '\u2212' : ''}$${nf(d).format(Math.abs(v))}`)
export const fmtPct = (v: number | null, d = 1) => (v === null ? DASH : `${minus(nf(d).format(v * 100))}%`)
export const fmtPctAbs = (v: number, d = 1) => `${nf(d).format(Math.abs(v) * 100)}%`
export const fmtSignedPct = (v: number | null, d = 1) => (v === null ? DASH : `${v > 0 ? '+' : ''}${fmtPct(v, d)}`)
export const fmtMult = (v: number | null, d = 1) => (v === null ? DASH : `${minus(nf(d).format(v))}x`)

/** Dollars on a compact scale: $4.21B */
export function fmtBig(v: number | null, prefix = true): string {
  if (v === null) return DASH
  const a = Math.abs(v)
  const [n, u] = a >= 1e9 ? [a / 1e9, 'B'] : a >= 1e6 ? [a / 1e6, 'M'] : a >= 1e3 ? [a / 1e3, 'K'] : [a, '']
  const d = n >= 100 || n === 0 ? 0 : a >= 1e9 ? 2 : 1
  return `${v < 0 ? '\u2212' : ''}${prefix ? '$' : ''}${nf(d).format(n)}${u}`
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return DASH
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}`
}
/** Accepts 6.5 and 6,5; reads 1,234.5 as thousands. Returns null when it is not a number. */
export function parseNumber(t: string): number | null {
  let s = t.trim().replace(/[%$\s]/g, '')
  if (!s) return null
  s = s.includes('.') || /,\d{3}(,|$)/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}
