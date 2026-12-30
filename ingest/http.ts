import { createHash } from 'node:crypto'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const CACHE = join(import.meta.dirname, '..', '.cache')

/**
 * The SEC asks automated clients to identify themselves and stay under 10 requests per second.
 * data.sec.gov answers a generic client. www.sec.gov (filing documents) wants a contact:
 * set SEC_USER_AGENT to a name and a contact of your own.
 */
const UA = process.env.SEC_USER_AGENT ?? 'reit-nav-research/0.1'
const gapMs: Record<string, number> = { default: 250, sec: 125, 'api.massive.com': 12_300 }
const last: Record<string, number> = {}
const chain: Record<string, Promise<void>> = {}

async function throttle(url: string) {
  const host = new URL(url).hostname
  const key = host.endsWith('sec.gov') ? 'sec' : host
  const gap = gapMs[key] ?? gapMs.default!
  const prev = chain[key] ?? Promise.resolve()
  let release!: () => void
  chain[key] = new Promise((r) => (release = r))
  await prev
  const wait = (last[key] ?? 0) + gap - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  last[key] = Date.now()
  release()
}

export class HttpError extends Error {
  status: number
  constructor(status: number, url: string) {
    super(`HTTP ${status} at ${url}`)
    this.status = status
  }
}

export interface Fetched { text: string; collectedAt: string; fromCache: boolean }

/** GET with a disk cache. maxAgeHours = Infinity for documents that never change, such as published filings. */
export async function get(url: string, maxAgeHours: number, headers: Record<string, string> = {}): Promise<Fetched> {
  const file = join(CACHE, createHash('sha1').update(url).digest('hex'))
  try {
    const st = await stat(file)
    if (Date.now() - st.mtimeMs < maxAgeHours * 3.6e6) {
      return { text: await readFile(file, 'utf8'), collectedAt: st.mtime.toISOString(), fromCache: true }
    }
  } catch { /* not cached yet */ }

  let err: unknown
  for (let attempt = 0; attempt < 4; attempt++) {
    await throttle(url)
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate', ...headers }, signal: AbortSignal.timeout(60_000) })
      if (res.ok) {
        const text = await res.text()
        await mkdir(CACHE, { recursive: true })
        await writeFile(file, text)
        return { text, collectedAt: new Date().toISOString(), fromCache: false }
      }
      err = new HttpError(res.status, url)
      if (res.status === 429 && new URL(url).hostname === 'api.massive.com') await new Promise((r) => setTimeout(r, 30_000))
      if (res.status !== 429 && res.status < 500) break
    } catch (e) {
      err = e
    }
    await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt))
  }
  throw err
}

export const getJson = async <T>(url: string, maxAgeHours: number, headers?: Record<string, string>) => {
  const r = await get(url, maxAgeHours, headers)
  return { data: JSON.parse(r.text) as T, collectedAt: r.collectedAt }
}
