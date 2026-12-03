import { isPresent, unique } from '../domain/stats.ts'
import type { Listing, WantedRequest } from '../domain/types.ts'
import type { InventoryFilters } from '../state/workspace.ts'

/** Accepts "8500", "8,500" and "£8,500". Anything unreadable means no limit. */
function priceLimit(raw: string): number | null {
  const cleaned = raw.replace(/[£,\s]/g, '')
  const value = Number(cleaned)
  return cleaned !== '' && Number.isFinite(value) ? value : null
}

export function filterListings(listings: Listing[], filters: InventoryFilters): Listing[] {
  const min = priceLimit(filters.minPrice)
  const max = priceLimit(filters.maxPrice)
  return listings.filter((listing) => {
    if (!filters.includeClosed && listing.status !== 'open') return false
    if (filters.brand && listing.brand !== filters.brand) return false
    if (filters.model && listing.model !== filters.model) return false
    if (filters.group && !listing.groups.includes(filters.group)) return false
    if (filters.dealer && listing.dealerKey !== filters.dealer) return false
    if (filters.set && listing.set !== filters.set) return false
    if (filters.unworn && !listing.unworn) return false
    if (filters.belowMedian && !(listing.vsMedian !== null && listing.vsMedian < 0 && !listing.priceSuspect)) return false
    if (min === null && max === null) return true
    const price = listing.price?.gbp
    return price !== undefined && price >= (min ?? 0) && price <= (max ?? Infinity)
  })
}

const sortedUnique = (values: string[]) => unique(values).sort((a, b) => a.localeCompare(b))

export const brandOptions = (listings: Listing[]) => sortedUnique(listings.map((l) => l.brand))

/** Models of the chosen brand, or of every brand when none is chosen. */
export const modelOptions = (listings: Listing[], brand: string) =>
  sortedUnique(listings.filter((l) => !brand || l.brand === brand).map((l) => l.model))

export interface PriceStep {
  at: number
  group: string
  price: number | null
  /** Versus the previous post that had a price. */
  change: number | null
}

export function priceHistory(listing: Listing): PriceStep[] {
  let previous: number | null = null
  return listing.posts.map(({ at, group, price }) => {
    const current = price?.gbp ?? null
    const change = current !== null && previous !== null ? current - previous : null
    previous = current ?? previous
    return { at, group, price: current, change }
  })
}

/** Requests from other dealers that name this exact ref, newest first, minus those already shown. */
export function otherRequestsForRef(
  requests: WantedRequest[],
  listing: Listing,
  shown: ReadonlySet<string>,
): WantedRequest[] {
  if (!listing.ref) return []
  return requests
    .filter((r) => r.dealerKey !== listing.dealerKey && !shown.has(r.id))
    .filter((r) => r.targets.map((t) => t.ref).filter(isPresent).includes(listing.ref ?? ''))
    .sort((a, b) => b.at - a.at)
}
