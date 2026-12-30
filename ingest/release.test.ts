import { describe, expect, it } from 'vitest'
import { acceptRow, releaseMetrics, toNumber } from './release.ts'

// Made-up excerpt in the usual layout of an earnings release table
const html = `<table>
<tr><td>Net income per share - diluted</td><td>$</td><td>0.10</td><td>$</td><td>0.12</td></tr>
<tr><td>FFO per diluted share</td><td>$</td><td>0.71</td><td>$</td><td>0.69</td></tr>
<tr><td>Core FFO per diluted share</td><td>$</td><td>0.74</td><td>$</td><td>0.70</td></tr>
<tr><td>AFFO per share</td><td></td><td>0.55</td><td></td><td>0.51</td></tr>
<tr><td>Core FFO per share guidance, low</td><td>2.80</td></tr>
<tr><td>FFO</td><td>$</td><td>71,200</td></tr>
</table>`

describe('reading the release', () => {
  it('separates FFO, Core FFO and AFFO per share and ignores guidance and totals', () => {
    const m = releaseMetrics(html)
    expect(m.ffoPerShare!.map((r) => r.nums[0])).toEqual([0.71])
    expect(m.coreFfoPerShare!.map((r) => r.nums[0])).toEqual([0.74])
    expect(m.affoPerShare!.map((r) => r.nums[0])).toEqual([0.55])
  })
  it('rejects a value out of range of the calculated FFO', () => {
    const m = releaseMetrics(html)
    expect(acceptRow(m.coreFfoPerShare, 0.72, 0.7, 1.5)?.nums[0]).toBe(0.74)
    expect(acceptRow(m.coreFfoPerShare, 7.2, 0.7, 1.5)).toBeNull()
    expect(acceptRow(m.coreFfoPerShare, null, 0.7, 1.5)).toBeNull()
  })
  it('reads accounting numbers', () => {
    expect(toNumber('(1,234.5)')).toBe(-1234.5)
    expect(toNumber('$ 0.71')).toBe(0.71)
    expect(toNumber('n/a')).toBeNull()
  })
})
