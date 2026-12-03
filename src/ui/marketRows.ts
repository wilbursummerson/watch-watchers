import { MIN_SAMPLE, medianHoursToSell, timedSales } from '../domain/market.ts'
import { REQUEST_WINDOW_DAYS } from '../domain/pairings.ts'
import { DAY, WEEK, ratio } from '../domain/stats.ts'
import type { Dataset, Pairing, RefStats } from '../domain/types.ts'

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
export function supplyAndDemand(data: Dataset, windowDays = SUPPLY_WINDOW_DAYS): SupplyRow[] {
  const since = data.asOf - windowDays * DAY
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

export const MOVING_WEEKS = 12

export interface MovingRef {
  stats: RefStats
  points: RefStats['weeklyMedians']
  /** Signed fraction from the first to the last weekly median in the window. */
  change: number
  asks: number
}

/**
 * Refs with a price trend worth watching: at least three weeks with asks in the window and
 * enough asks for a median. Most traded first, so one odd post cannot top the list.
 */
export function movingRefs(data: Dataset, weeks = MOVING_WEEKS): MovingRef[] {
  const since = data.asOf - weeks * WEEK
  const rows: MovingRef[] = []
  for (const stats of data.refs.values()) {
    const points = stats.weeklyMedians.filter((point) => point.week + WEEK > since)
    const first = points[0]
    const last = points[points.length - 1]
    if (!first || !last || points.length < 3 || stats.sampleSize < MIN_SAMPLE || first.median <= 0) continue
    const asks = stats.listings.filter((listing) => listing.lastPosted >= since && listing.price).length
    rows.push({ stats, points, change: last.median / first.median - 1, asks })
  }
  return rows.sort((a, b) => b.asks - a.asks || Math.abs(b.change) - Math.abs(a.change))
}

export interface GroupActivity {
  name: string
  /** Listings posted or reposted in the group within the window. */
  listings: number
  requests: number
}

export function groupActivity(data: Dataset, days = 7): GroupActivity[] {
  const since = data.asOf - days * DAY
  return data.groups
    .map(({ name }) => ({
      name,
      listings: data.listings.filter((l) => l.posts.some((post) => post.group === name && post.at >= since)).length,
      requests: data.requests.filter((r) => r.groups.includes(name) && r.at >= since).length,
    }))
    .sort((a, b) => b.listings - a.listings || b.requests - a.requests)
}

/** What the deals would make if each closed at budget: budgets only, never guesses from medians. */
export function budgetSpread(pairings: Pairing[]): { total: number; deals: number } {
  const priced = pairings.filter((p) => p.marginBasis === 'budget' && p.margin !== null && p.margin > 0)
  return { total: priced.reduce((sum, p) => sum + (p.margin ?? 0), 0), deals: priced.length }
}
