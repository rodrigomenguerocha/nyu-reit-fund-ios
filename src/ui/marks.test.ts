import { describe, expect, it } from 'vitest'
import { placeMarks } from './charts.tsx'

const X = (v: number) => v, W = 400
const box = (m: ReturnType<typeof placeMarks>[number]) => { const w = m.label.length * 6.6; return m.anchor === 'end' ? [m.tx - w, m.tx] : m.anchor === 'start' ? [m.tx, m.tx + w] : [m.tx - w / 2, m.tx + w / 2] }
describe('labels above the cap rate chart', () => {
  it('never touch each other or leave the chart, wherever the three marks fall', () => {
    for (let a = 52; a <= 388; a += 12) for (let b = 52; b <= 388; b += 12) for (let c = 52; c <= 388; c += 12) {
      const p = placeMarks([{ x: a, label: 'you 5.10%' }, { x: b, label: 'market 6.80%' }, { x: c, label: 'peer average 5.62%' }], X, W)
      for (const m of p) { const [l, r] = box(m); expect(l).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(W) }
      for (const m of p) for (const n of p) if (m !== n && m.row === n.row) { const [l, r] = box(m), [l2, r2] = box(n); expect(r! < l2! || l! > r2!).toBe(true) }
    }
  })
  it('two marks far apart stay on one row, pointing outward', () => {
    expect(placeMarks([{ x: 300, label: 'market 6.80%' }, { x: 150, label: 'you 5.10%' }], X, W).map((m) => [m.anchor, m.row])).toEqual([['end', 0], ['start', 0]])
  })
})
