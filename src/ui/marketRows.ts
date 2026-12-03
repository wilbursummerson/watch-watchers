import { medianHoursToSell, timedSales } from '../domain/market.ts'
import { REQUEST_WINDOW_DAYS } from '../domain/pairings.ts'
import { DAY, ratio } from '../domain/stats.ts'
import type { Dataset, RefStats } from '../domain/types.ts'

export const HOT_WITHIN_HOURS = 24
export const SITTING_AFTER_HOURS = 7 * 24
export const SUPPLY_WINDOW_DAYS = 90

export interface Kpis {
  messages: number
  groups: number
  dealers: number
  openListings: number
  openRequests: number
  sold: number
  listings: number
  sellThrough: number | null
  medianHoursToSell: number | null
  timedSales: number
}

export function buildKpis(data: Dataset): Kpis {
  const sold = data.listings.filter((l) => l.status === 'sold').length
  return {
    messages: data.messages.length,
    groups: data.groups.length,
    dealers: data.dealers.size,
    openListings: data.listings.filter((l) => l.status === 'open').length,
    openRequests: data.requests.filter((r) => data.asOf - r.at <= REQUEST_WINDOW_DAYS * DAY).length,
    sold,
    listings: data.listings.length,
    sellThrough: ratio(sold, data.listings.length),
    medianHoursToSell: medianHoursToSell(data.listings),
    timedSales: timedSales(data.listings).length,
  }
}

export type TimedRef = RefStats & { medianHoursToSell: number }

/** Refs with at least one firmly matched sale, fastest first. More sales break ties. */
export function refsBySpeed(refs: Iterable<RefStats>): TimedRef[] {
  return [...refs]
    .filter((ref): ref is TimedRef => ref.medianHoursToSell !== null)
    .sort((a, b) => a.medianHoursToSell - b.medianHoursToSell || b.timedSales - a.timedSales)
}

export type Pace = 'hot' | 'sitting'

export function paceOf(hours: number | null): Pace | null {
  if (hours === null) return null
  if (hours <= HOT_WITHIN_HOURS) return 'hot'
  return hours >= SITTING_AFTER_HOURS ? 'sitting' : null
}

export interface SupplyRow {
  stats: RefStats
  /** Watches of this ref offered in the window. */
  supply: number
  /** WTB requests naming this ref in the window. */
  demand: number
  undersupplied: boolean
}

/** Wanted refs first, most undersupplied at the top, then the rest by how many are offered. */
export function supplyAndDemand(data: Dataset): SupplyRow[] {
  const since = data.asOf - SUPPLY_WINDOW_DAYS * DAY
  const wanted = new Map<string, number>()
  for (const request of data.requests) {
    if (request.at < since) continue
    for (const ref of new Set(request.targets.map((target) => target.ref))) {
      if (ref) wanted.set(ref, (wanted.get(ref) ?? 0) + 1)
    }
  }
  return [...data.refs.values()]
    .map((stats): SupplyRow => {
      const supply = stats.listings.filter((l) => l.lastPosted >= since).length
      const demand = wanted.get(stats.ref) ?? 0
      return { stats, supply, demand, undersupplied: demand > supply }
    })
    .filter((row) => row.supply > 0 || row.demand > 0)
    .sort((a, b) => {
      if (a.demand === 0 && b.demand === 0) return b.supply - a.supply
      if (a.demand === 0 || b.demand === 0) return b.demand - a.demand
      return b.demand - b.supply - (a.demand - a.supply) || b.demand - a.demand
    })
}

export function searchRefs(refs: Iterable<RefStats>, query: string): RefStats[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return [...refs].filter((ref) => {
    const text = `${ref.ref} ${ref.brand} ${ref.model}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}
