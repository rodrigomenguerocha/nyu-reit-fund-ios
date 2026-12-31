import { describe, expect, it } from 'vitest'
import { cushion, headline } from './readout.ts'

const x = (name: string, premium: number, stressed: number | null = null) => ({ name, premium, stressed })

describe('headline of a comparison', () => {
  it('names the widest discount, whatever the order', () => {
    expect(headline([x('B', 0.1), x('A', -0.12)])).toBe('A is cheaper against NAV.')
    expect(headline([x('C', 0.02), x('A', -0.12), x('B', -0.05)])).toBe('A is the cheapest against NAV.')
  })
  it('calls gaps under two points a tie', () => {
    expect(headline([x('A', -0.08), x('B', -0.07)])).toBe('A and B cost about the same against NAV.')
  })
  it('says so when nothing is below NAV', () => {
    expect(headline([x('A', 0.05), x('B', 0.2)])).toBe('Neither one trades below NAV.')
    expect(headline([x('A', 0.05), x('B', 0.2), x('C', 0.3)])).toBe('None of them trades below NAV.')
  })
  it('warns when one cost on file erases the lead', () => {
    expect(headline([x('A', -0.12, -0.071), x('B', -0.07)])).toBe('A looks cheaper, but one cost erases the lead.')
  })
  it('stays quiet with fewer than two companies', () => expect(headline([x('A', -0.1)])).toBe(''))
})

it('measures the room in basis points', () => {
  expect(cushion(0.055, 0.05)).toContain('50 basis points of room')
  expect(cushion(0.045, 0.05)).toContain('50 basis points under your number')
  expect(cushion(0.05, 0.05)).toBe('Priced exactly at your cap rate.')
})
