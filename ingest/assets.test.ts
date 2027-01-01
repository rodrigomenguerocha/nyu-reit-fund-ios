import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AssetList } from '../src/core/types.ts'

const DIR = join(import.meta.dirname, '..', 'data', 'assets')
describe('property lists read from company documents', () => {
  for (const f of readdirSync(DIR).filter((x) => x.endsWith('.json'))) {
    const a = JSON.parse(readFileSync(join(DIR, f), 'utf8')) as AssetList
    it(`${f} adds up and cites its pages`, () => {
      expect(a.docs.length).toBeGreaterThan(0)
      for (const d of a.docs) { expect(d.url).toMatch(/^https:\/\//); expect(d.where).toMatch(/\d/) }
      expect(new Set(a.rows.map((r) => r.name)).size).toBe(a.rows.length)
      expect(a.rows.reduce((t, r) => t + (r.noiShare ?? 0), 0)).toBeCloseTo(1, 2)
      const noi = a.rows.reduce((t, r) => t + (r.noi ?? 0), 0)
      expect(noi).toBeLessThanOrEqual(a.noiTotal! * 1.002)
      expect(noi).toBeGreaterThan(a.noiTotal! * 0.9)
      for (const r of a.rows) {
        expect(r.type && r.location, r.name).toBeTruthy()
        if (r.noi === null) expect(r.noiWhy, r.name).toBeTruthy()
        else expect(Math.abs(r.noi / noi - r.noiShare!), r.name).toBeLessThan(0.004)
      }
    })
  }
})
