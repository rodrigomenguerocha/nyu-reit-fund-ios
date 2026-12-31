import { UNIVERSE } from './universe.ts'
import { closesOn, readStore, writeStore } from './prices/massive.ts'

/**
 * npm run data:history
 * Fills past closes: every trading day of the last six months, then one a week back to two years.
 * One call per day. On the free plan the first run takes about 45 minutes; later runs only fetch what is
 * missing. It is safe to stop and resume.
 */
try { process.loadEnvFile() } catch { /* .env is optional */ }
const DAY = 864e5
const DAILY = 185
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const tickers = new Set(UNIVERSE.map((u) => u.ticker))
const store = await readStore()
const closed = new Set(store.closed ?? [])
const now = Date.now()
const weekday = (t: number) => ![0, 6].includes(new Date(t).getUTCDay())

/** Stores one day. False when the market was closed. */
async function save(d: string): Promise<boolean> {
  const r = await closesOn(d, tickers, Infinity)
  // Read again before writing: the main pipeline may have added days meanwhile
  const cur = await readStore()
  if (r) { cur.days[d] = r.closes; cur.collectedAt = r.collectedAt } else cur.closed = [...new Set([...(cur.closed ?? []), d])].sort()
  await writeStore(cur)
  return !!r
}

const recent = Array.from({ length: DAILY }, (_, i) => now - (i + 1) * DAY).filter(weekday).map(iso).filter((d) => !store.days[d] && !closed.has(d))
const lastFriday = now - ((new Date(now).getUTCDay() + 2) % 7) * DAY
const has = (t: number) => Array.from({ length: 5 }, (_, i) => iso(t - i * DAY)).some((d) => store.days[d])
const weeks = Array.from({ length: 103 }, (_, i) => lastFriday - i * 7 * DAY).filter((t) => t < now - DAILY * DAY && !has(t))
console.log(`${recent.length} days and ${weeks.length} earlier weeks to download`)
let n = 0
const tick = () => { if (++n % 10 === 0) console.log(`${n}/${recent.length + weeks.length}`) }
for (const d of recent) { await save(d); tick() }
for (const t of weeks) {
  for (let back = 0; back < 4; back++) if (await save(iso(t - back * DAY))) break
  tick()
}
console.log('History complete')
