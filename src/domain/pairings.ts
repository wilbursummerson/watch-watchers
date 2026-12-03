import { DAY } from './stats.ts'
import type { Dataset, Listing, Pairing, WantedRequest, WatchIdentity } from './types.ts'

export const REQUEST_WINDOW_DAYS = 21
const MAX_PER_REQUEST = 8
/** Sellers move a little on price, so a slightly high ask is still worth a message. */
const BUDGET_STRETCH = 0.1

/** Naming only one of these brands says too little to suggest a particular watch. */
const BROAD_BRANDS = new Set(['Rolex', 'Omega', 'Cartier', 'Tudor'])

const WEIGHTS = { match: 40, budget: 20, median: 15, age: 10, groups: 15 }

const clamp = (value: number) => Math.min(1, Math.max(0, value))

export function pairingId(request: WantedRequest, listing: Listing): string {
  return `${request.id}=>${listing.id}`
}

function matchTarget(request: WantedRequest, listing: Listing): { kind: 'exact' | 'family'; target: WatchIdentity } | null {
  const exact = request.targets.find((t) => t.ref !== null && t.ref === listing.ref)
  if (exact) return { kind: 'exact', target: exact }
  const family = request.targets.find((t) => {
    if (t.brand !== listing.brand) return false
    // A request that names only a brand ("NTQ Blancpain") accepts any of its watches.
    return t.family === null ? t.ref === null && !BROAD_BRANDS.has(t.brand) : t.family === listing.family
  })
  return family ? { kind: 'family', target: family } : null
}

function estimateMargin(request: WantedRequest, listing: Listing, medianAsk: number | null) {
  if (!listing.price) return { margin: null, marginBasis: null }
  if (request.budget) return { margin: request.budget.gbp - listing.price.gbp, marginBasis: 'budget' as const }
  if (medianAsk !== null && listing.vsMedian !== null) {
    return { margin: medianAsk - listing.price.gbp, marginBasis: 'median' as const }
  }
  return { margin: null, marginBasis: null }
}

export function scorePairing(
  request: WantedRequest,
  listing: Listing,
  context: { asOf: number; medianAsk: number | null; crossGroup: boolean },
): Pairing | null {
  const matched = matchTarget(request, listing)
  if (!matched) return null
  const over = request.budget && listing.price ? listing.price.gbp / request.budget.gbp - 1 : null
  const ageDays = (context.asOf - listing.lastPosted) / DAY
  const shares = {
    match: matched.kind === 'exact' ? 1 : 0.4,
    budget: over === null ? 0.5 : clamp(1 - over / BUDGET_STRETCH),
    // 10% under the median earns full points and 10% over earns none.
    median: listing.vsMedian === null ? 0.5 : clamp(0.5 - listing.vsMedian * 5),
    age: clamp(1 - ageDays / 30),
    groups: context.crossGroup ? 1 : 0,
  }
  const labels: Record<keyof typeof shares, string> = {
    match: matched.kind === 'exact' ? 'Exact ref' : 'Same family',
    budget: request.budget ? 'Ask vs budget' : 'No budget given',
    median: listing.vsMedian === null ? 'No median yet' : 'Ask vs ref median',
    age: 'Listing freshness',
    groups: context.crossGroup ? 'Different groups' : 'Shared group',
  }
  const breakdown = (Object.keys(shares) as (keyof typeof shares)[]).map((key) => ({
    label: labels[key],
    points: Math.round(shares[key] * WEIGHTS[key]),
    max: WEIGHTS[key],
  }))
  return {
    id: pairingId(request, listing),
    request,
    listing,
    match: matched.kind,
    target: matched.target,
    crossGroup: context.crossGroup,
    ...estimateMargin(request, listing, context.medianAsk),
    score: breakdown.reduce((sum, part) => sum + part.points, 0),
    breakdown,
  }
}

export interface PairingOptions {
  windowDays?: number
  /** Pairings the user is working on. These stay even once a watch sells or a request ages out. */
  keep?: ReadonlySet<string>
}

export function buildPairings(data: Dataset, { windowDays = REQUEST_WINDOW_DAYS, keep }: PairingOptions = {}): Pairing[] {
  const groupsOf = (key: string) => data.dealers.get(key)?.groups ?? []
  const pairings: Pairing[] = []
  for (const request of data.requests) {
    const inWindow = data.asOf - request.at <= windowDays * DAY
    const suggested: Pairing[] = []
    for (const listing of data.listings) {
      if (listing.dealerKey === request.dealerKey) continue
      const kept = keep?.has(pairingId(request, listing)) ?? false
      const eligible =
        inWindow &&
        listing.status === 'open' &&
        !listing.priceSuspect &&
        !(request.yearFrom && listing.year && listing.year < request.yearFrom)
      if (!eligible && !kept) continue
      const buyerGroups = groupsOf(request.dealerKey)
      const pairing = scorePairing(request, listing, {
        asOf: data.asOf,
        medianAsk: listing.ref ? (data.refs.get(listing.ref)?.medianAsk ?? null) : null,
        crossGroup: !groupsOf(listing.dealerKey).some((group) => buyerGroups.includes(group)),
      })
      if (!pairing) continue
      if (kept) pairings.push(pairing)
      else suggested.push(pairing)
    }
    suggested.sort((a, b) => b.score - a.score)
    pairings.push(...suggested.slice(0, MAX_PER_REQUEST))
  }
  return pairings.sort((a, b) => b.score - a.score)
}
