import { useSyncExternalStore } from 'react'

export const STAGES = ['Suggested', 'Contacted', 'Negotiating', 'Done', 'Lost'] as const
export type Stage = (typeof STAGES)[number]

export interface PairingRecord {
  stage: Stage
  notes: string
  agreedPrice: number | null
}

export interface DealerRecord {
  tags: string[]
  notes: string
}

export interface CrmState {
  pairings: Record<string, PairingRecord>
  dealers: Record<string, DealerRecord>
}

const STORAGE_KEY = 'watch-watchers:crm:v1'
export const NEW_PAIRING: PairingRecord = { stage: 'Suggested', notes: '', agreedPrice: null }
export const NEW_DEALER: DealerRecord = { tags: [], notes: '' }

export function parseCrm(raw: string | null): CrmState {
  try {
    const saved = JSON.parse(raw ?? '{}') as Partial<CrmState> | null
    return { pairings: saved?.pairings ?? {}, dealers: saved?.dealers ?? {} }
  } catch {
    return { pairings: {}, dealers: {} }
  }
}

/** Pairings the user has touched. They stay on the board after the watch sells. */
export function activePairingIds(state: CrmState): Set<string> {
  return new Set(
    Object.entries(state.pairings)
      .filter(([, record]) => record.stage !== 'Suggested' || record.notes !== '' || record.agreedPrice !== null)
      .map(([id]) => id),
  )
}

let state = parseCrm(typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY))
const listeners = new Set<() => void>()

function commit(next: CrmState) {
  state = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch (error) {
    console.error('Could not save CRM changes to localStorage', error)
  }
  for (const listener of listeners) listener()
}

export function updatePairing(id: string, change: Partial<PairingRecord>) {
  const record = { ...NEW_PAIRING, ...state.pairings[id], ...change }
  commit({ ...state, pairings: { ...state.pairings, [id]: record } })
}

export function updateDealer(key: string, change: Partial<DealerRecord>) {
  const record = { ...NEW_DEALER, ...state.dealers[key], ...change }
  commit({ ...state, dealers: { ...state.dealers, [key]: record } })
}

function subscribe(listener: () => void) {
  // Keeps two open tabs from overwriting each other's notes.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return
    state = parseCrm(event.newValue)
    listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useCrm(): CrmState {
  return useSyncExternalStore(subscribe, () => state)
}
