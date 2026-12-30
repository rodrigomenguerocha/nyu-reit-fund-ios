import { describe, expect, it } from 'vitest'
import { displayName } from './names.ts'

describe('company names', () => {
  it('turns capitals into normal case and drops the legal suffix', () => {
    expect(displayName('COUSINS PROPERTIES INC')).toBe('Cousins Properties')
    expect(displayName('ESSEX PROPERTY TRUST, INC.')).toBe('Essex Property Trust')
    expect(displayName('AMERICAN TOWER CORP /MA/')).toBe('American Tower')
    expect(displayName('CBL & ASSOCIATES PROPERTIES INC')).toBe('CBL & Associates Properties')
  })
  it('leaves names already in normal case and acronyms alone', () => {
    expect(displayName('American Homes 4 Rent')).toBe('American Homes 4 Rent')
    expect(displayName('BXP, Inc.')).toBe('BXP')
    expect(displayName('EPR PROPERTIES')).toBe('EPR Properties')
  })
})
