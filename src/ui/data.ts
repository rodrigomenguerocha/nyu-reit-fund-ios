import { useEffect, useState } from 'react'
import type { DataIndex, ReitDetail } from '../core/types.ts'

const DIR = import.meta.env.VITE_DATASET === 'example' ? 'data-example' : 'data'
const cache = new Map<string, Promise<unknown>>()

function load<T>(path: string): Promise<T> {
  const hit = cache.get(path)
  if (hit) return hit as Promise<T>
  const p = fetch(`${import.meta.env.BASE_URL}${DIR}/${path}`).then(async (r) => {
    // O servidor de desenvolvimento devolve index.html para arquivo inexistente
    if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error(r.status === 404 || r.ok ? 'missing' : `HTTP ${r.status}`)
    return (await r.json()) as T
  })
  p.catch(() => cache.delete(path))
  cache.set(path, p)
  return p
}

export type Async<T> = { state: 'loading' } | { state: 'error'; missing: boolean; retry: () => void } | { state: 'ready'; data: T }

function useLoad<T>(path: string | null): Async<T> {
  const [n, setN] = useState(0)
  const [r, setR] = useState<{ path: string | null; v: Async<T> }>({ path: null, v: { state: 'loading' } })
  useEffect(() => {
    if (!path) return
    let live = true
    load<T>(path).then(
      (data) => live && setR({ path, v: { state: 'ready', data } }),
      (e: Error) => live && setR({ path, v: { state: 'error', missing: e.message === 'missing', retry: () => { setR({ path: null, v: { state: 'loading' } }); setN((x) => x + 1) } } }),
    )
    return () => { live = false }
  }, [path, n])
  return r.path === path ? r.v : { state: 'loading' }
}

export const useIndex = () => useLoad<DataIndex>('index.json')
export const useReit = (ticker: string | null) => useLoad<ReitDetail>(ticker ? `reits/${ticker}.json` : null)

export function useReits(tickers: string[]): Record<string, Async<ReitDetail>> {
  const key = tickers.join(',')
  const [m, setM] = useState<Record<string, Async<ReitDetail>>>({})
  useEffect(() => {
    let live = true
    for (const t of key ? key.split(',') : []) {
      const run = () => load<ReitDetail>(`reits/${t}.json`).then(
        (data) => live && setM((x) => ({ ...x, [t]: { state: 'ready', data } })),
        (e: Error) => live && setM((x) => ({ ...x, [t]: { state: 'error', missing: e.message === 'missing', retry: () => void run() } })),
      )
      void run()
    }
    return () => { live = false }
  }, [key])
  return Object.fromEntries(tickers.map((t) => [t, m[t] ?? { state: 'loading' as const }]))
}
