import { describe, expect, it } from 'vitest'
import { fmtBig, fmtDate, fmtSignedPct, fmtUsd, parseNumber } from './format.ts'

describe('formatting', () => {
  it('formats dollars, scale and dates', () => {
    expect(fmtUsd(25.314)).toBe('$25.31')
    expect(fmtUsd(-3)).toBe('\u2212$3.00')
    expect(fmtUsd(null)).toBe('n/a')
    expect(fmtBig(4213e6)).toBe('$4.21B')
    expect(fmtBig(-179.3e6)).toBe('\u2212$179M')
    expect(fmtSignedPct(0.0123)).toBe('+1.2%')
    expect(fmtDate('2026-09-30')).toBe('Sep 30, 2026')
  })
  it('reads typed numbers with either decimal separator', () => {
    expect(parseNumber('6.5')).toBe(6.5)
    expect(parseNumber('6,5%')).toBe(6.5)
    expect(parseNumber('1,234.5')).toBe(1234.5)
    expect(parseNumber('1,234')).toBe(1234)
    expect(parseNumber('abc')).toBeNull()
    expect(parseNumber('')).toBeNull()
  })
})
