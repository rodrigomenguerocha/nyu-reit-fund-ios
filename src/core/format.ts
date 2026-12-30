const L = 'pt-BR'
const cache = new Map<string, Intl.NumberFormat>()
const nf = (min: number, max = min) => {
  const k = `${min}|${max}`
  let f = cache.get(k)
  if (!f) cache.set(k, (f = new Intl.NumberFormat(L, { minimumFractionDigits: min, maximumFractionDigits: max })))
  return f
}
const minus = (s: string) => s.replace('-', '\u2212')

export const DASH = 'n/d'
export const fmtNum = (v: number | null, d = 0) => (v === null ? DASH : minus(nf(d).format(v)))
export const fmtUsd = (v: number | null, d = 2) => (v === null ? DASH : `${v < 0 ? '\u2212' : ''}US$\u00a0${nf(d).format(Math.abs(v))}`)
export const fmtPct = (v: number | null, d = 1) => (v === null ? DASH : `${minus(nf(d).format(v * 100))}%`)
export const fmtPctAbs = (v: number, d = 1) => `${nf(d).format(Math.abs(v) * 100)}%`
export const fmtSignedPct = (v: number | null, d = 1) => (v === null ? DASH : `${v > 0 ? '+' : ''}${fmtPct(v, d)}`)
export const fmtMult = (v: number | null, d = 1) => (v === null ? DASH : `${minus(nf(d).format(v))}×`)

/** Dólares em escala compacta: US$ 4,2 bi */
export function fmtBig(v: number | null, prefix = true): string {
  if (v === null) return DASH
  const a = Math.abs(v)
  const [n, u] = a >= 1e9 ? [a / 1e9, ' bi'] : a >= 1e6 ? [a / 1e6, ' mi'] : a >= 1e3 ? [a / 1e3, ' mil'] : [a, '']
  const d = n >= 100 ? 0 : a >= 1e9 ? 2 : 1
  return `${v < 0 ? '\u2212' : ''}${prefix ? 'US$\u00a0' : ''}${nf(d).format(n)}${u.replace(' ', '\u00a0')}`
}
export const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return DASH
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}
/** Aceita 6,5 e 6.5. Devolve null se não for número. */
export function parseLocale(t: string): number | null {
  const s = t.trim().replace(/[%\s]|US\$/g, '')
  if (!s) return null
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
  return Number.isFinite(n) ? n : null
}
