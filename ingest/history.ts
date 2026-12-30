import { UNIVERSE } from './universe.ts'
import { closesOn, readStore, writeStore } from './prices/massive.ts'

/**
 * npm run data:history
 * Fills weekly closes for the last two years, one call per week. On the free plan the first run takes
 * about 25 minutes; later runs only fetch the weeks that are missing. It is safe to stop and resume.
 */
try { process.loadEnvFile() } catch { /* .env is optional */ }
const DAY = 864e5
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const tickers = new Set(UNIVERSE.map((u) => u.ticker))
const store = await readStore()
const now = Date.now()
const lastFriday = now - ((new Date(now).getUTCDay() + 2) % 7) * DAY
const weeks = Array.from({ length: 103 }, (_, i) => lastFriday - i * 7 * DAY)
const has = (t: number) => Array.from({ length: 5 }, (_, i) => iso(t - i * DAY)).some((d) => store.days[d])
const todo = weeks.filter((t) => !has(t))
console.log(`${todo.length} weeks to download`)
let n = 0
for (const t of todo) {
  for (let back = 0; back < 4; back++) {
    const d = iso(t - back * DAY)
    const r = await closesOn(d, tickers, Infinity)
    if (!r) continue
    // Read again before writing: the main pipeline may have added days meanwhile
    const cur = await readStore()
    cur.days[d] = r.closes
    cur.collectedAt = r.collectedAt
    await writeStore(cur)
    break
  }
  if (++n % 10 === 0) console.log(`${n}/${todo.length}`)
}
console.log('History complete')
