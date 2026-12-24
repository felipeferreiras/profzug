/**
 * Memória do Treinador: os registros das partidas analisadas, em IndexedDB
 * (o localStorage não comporta esse volume). Sem IndexedDB, vale só para a aba aberta.
 */
import { useSyncExternalStore } from 'react'
import { RECORD_V, type GameRecord } from './record'
import { sanitizeRecords } from './sanitize'

const DB = 'fortaleza'
const STORE = 'partidas'
let cache: GameRecord[] | null = null
let loading: Promise<GameRecord[]> | null = null
const subs = new Set<() => void>()
const EMPTY: GameRecord[] = []

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'key' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open()
  try {
    return await new Promise((ok, fail) => {
      const t = db.transaction(STORE, mode)
      const r = fn(t.objectStore(STORE))
      t.oncomplete = () => ok(r ? r.result : undefined)
      t.onerror = t.onabort = () => fail(t.error)
    })
  } finally {
    db.close()
  }
}
const publish = (list: GameRecord[]) => {
  cache = list.sort((a, b) => a.date - b.date)
  subs.forEach((f) => f())
}

export function loadRecords(): Promise<GameRecord[]> {
  if (cache) return Promise.resolve(cache)
  loading ??= tx('readonly', (s) => s.getAll())
    .then((all) => sanitizeRecords(all).filter((r) => r.v === RECORD_V))
    .catch(() => [])
    .then((list) => {
      publish(list)
      return cache!
    })
  return loading
}
/** null enquanto carrega. */
export function useRecords(): GameRecord[] | null {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      void loadRecords()
      return () => subs.delete(cb)
    },
    () => cache,
  )
}
/** Devolve false se não deu para gravar no disco (cota cheia, aba anônima). */
export async function saveRecord(r: GameRecord): Promise<boolean> {
  const list = await loadRecords()
  publish([...list.filter((x) => x.key !== r.key), r])
  return tx('readwrite', (s) => void s.put(r)).then(() => true, () => false)
}
export async function replaceRecords(list: GameRecord[]) {
  await loadRecords()
  publish(list.slice())
  await tx('readwrite', (s) => {
    s.clear()
    for (const r of list) s.put(r)
  }).catch(() => {})
}
export async function clearRecords() {
  publish(EMPTY.slice())
  await tx('readwrite', (s) => void s.clear()).catch(() => {})
}
