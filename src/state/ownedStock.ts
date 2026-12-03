import { useSyncExternalStore } from 'react'
import { NEW_OWNED, type OwnedWatch } from '../domain/owned.ts'
import { demoStock } from './demoStock.ts'
import { deletePhotos } from './ownedPhotos.ts'

const STORAGE_KEY = 'watch-watchers:my-stock:v1'

/** Shows the demo until something is saved. An emptied stock list stays empty. */
export function parseStock(raw: string | null, now: number): OwnedWatch[] {
  if (raw === null) return demoStock(now)
  try {
    const saved: unknown = JSON.parse(raw)
    if (!Array.isArray(saved)) return []
    return saved
      .filter((item): item is OwnedWatch => typeof item === 'object' && item !== null && typeof item.id === 'string')
      .map((item) => ({ ...NEW_OWNED, ...item }))
  } catch {
    return []
  }
}

let watches = parseStock(typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY), Date.now())
const listeners = new Set<() => void>()

/** Throws when the browser refuses to save, so the form can say so instead of losing the watch. */
function commit(next: OwnedWatch[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  watches = next
  for (const listener of listeners) listener()
}

export const newStockId = () => `own-${crypto.randomUUID()}`

/** Adds new watches and replaces those whose id is already in stock. */
export function saveWatches(changed: OwnedWatch[]) {
  const byId = new Map(changed.map((watch) => [watch.id, watch]))
  const kept = watches.map((watch) => byId.get(watch.id) ?? watch)
  const known = new Set(watches.map((watch) => watch.id))
  commit([...changed.filter((watch) => !known.has(watch.id)), ...kept])
}

function removeWhere(matches: (watch: OwnedWatch) => boolean) {
  const removed = watches.filter(matches)
  commit(watches.filter((watch) => !matches(watch)))
  void deletePhotos(removed.flatMap((watch) => watch.photoIds))
}

export const removeWatch = (id: string) => removeWhere((watch) => watch.id === id)
export const clearDemoStock = () => removeWhere((watch) => watch.demo)

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return
    watches = parseStock(event.newValue, Date.now())
    listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useOwnedStock(): OwnedWatch[] {
  return useSyncExternalStore(subscribe, () => watches)
}
