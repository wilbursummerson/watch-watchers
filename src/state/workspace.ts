import { createContext, useContext } from 'react'
import type { Dataset, Dealer, Pairing } from '../domain/types.ts'
import { NEW_PAIRING, type CrmState, type PairingRecord } from './crm.ts'

export const VIEWS = ['overview', 'mine', 'inventory', 'pairings', 'market', 'people'] as const
export type View = (typeof VIEWS)[number]

export type RecordLink = { kind: 'listing' | 'dealer' | 'ref' | 'group' | 'pairing' | 'request' | 'owned'; id: string }

export interface InventoryFilters {
  brand: string
  model: string
  minPrice: string
  maxPrice: string
  group: string
  dealer: string
  set: string
  unworn: boolean
  /** Only asks under their ref median. */
  belowMedian: boolean
  includeClosed: boolean
}

export const NO_FILTERS: InventoryFilters = {
  brand: '',
  model: '',
  minPrice: '',
  maxPrice: '',
  group: '',
  dealer: '',
  set: '',
  unworn: false,
  belowMedian: false,
  includeClosed: false,
}

export interface Workspace {
  data: Dataset
  pairings: Pairing[]
  crm: CrmState
  filters: InventoryFilters
  setFilters: (filters: InventoryFilters) => void
  go: (view: View) => void
  open: (record: RecordLink) => void
}

export const WorkspaceContext = createContext<Workspace | null>(null)

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext)
  if (!workspace) throw new Error('useWorkspace needs a WorkspaceContext provider')
  return workspace
}

export function pairingRecord(crm: CrmState, id: string): PairingRecord {
  return crm.pairings[id] ?? NEW_PAIRING
}

export function dealerOf(data: Dataset, key: string): Dealer {
  const dealer = data.dealers.get(key)
  if (!dealer) throw new Error(`Unknown dealer ${key}`)
  return dealer
}
