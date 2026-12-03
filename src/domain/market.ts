import { DAY, HOUR, WEEK, isPresent, mean, median, ratio } from './stats.ts'
import type { ChatMessage, GroupStats, Listing, RefStats, WantedRequest } from './types.ts'

const RECENT_WINDOW = 180 * DAY
/** Below this many asks a median says little, so comparisons are left blank. */
export const MIN_SAMPLE = 3
const SUSPECT_LOW = 0.4
const SUSPECT_HIGH = 2.5

export function hoursToSell(listing: Listing): number | null {
  return listing.soldAt === null ? null : (listing.soldAt - listing.firstPosted) / HOUR
}

/**
 * Sales whose timing can be trusted. A "likely" match is the seller's latest post by
 * definition, which would make every watch look as if it sold within the hour.
 */
export function timedSales(listings: Listing[]): Listing[] {
  return listings.filter((l) => l.soldConfidence === 'firm')
}

export function medianHoursToSell(listings: Listing[]): number | null {
  return median(timedSales(listings).map(hoursToSell).filter(isPresent))
}

const asksOf = (listings: Listing[]) => listings.map((l) => l.price?.gbp).filter(isPresent)

/** Recent asks when there are enough of them, otherwise every ask. */
function priceSample(listings: Listing[], asOf: number): Listing[] {
  const usable = listings.filter((l) => l.price && !l.priceSuspect)
  const recent = usable.filter((l) => asOf - l.lastPosted <= RECENT_WINDOW)
  return recent.length >= MIN_SAMPLE ? recent : usable
}

function flagSuspects(listings: Listing[]) {
  const middle = median(asksOf(listings))
  if (middle === null || asksOf(listings).length < MIN_SAMPLE) return
  for (const listing of listings) {
    const share = listing.price ? listing.price.gbp / middle : 1
    listing.priceSuspect = share < SUSPECT_LOW || share > SUSPECT_HIGH
  }
}

function weeklyMedians(listings: Listing[]): RefStats['weeklyMedians'] {
  const weeks = new Map<number, number[]>()
  for (const listing of listings) {
    if (listing.priceSuspect) continue
    for (const post of listing.posts) {
      if (!post.price) continue
      const week = Math.floor(post.at / WEEK) * WEEK
      weeks.set(week, [...(weeks.get(week) ?? []), post.price.gbp])
    }
  }
  return [...weeks].sort((a, b) => a[0] - b[0]).map(([week, asks]) => ({ week, median: median(asks) ?? 0 }))
}

/** Also fills in `priceSuspect` and `vsMedian` on each listing. */
export function buildRefStats(listings: Listing[], requests: WantedRequest[], asOf: number): Map<string, RefStats> {
  const byRef = new Map<string, Listing[]>()
  for (const listing of listings) {
    if (listing.ref) byRef.set(listing.ref, [...(byRef.get(listing.ref) ?? []), listing])
  }
  const wanted = new Map<string, number>()
  for (const target of requests.flatMap((r) => r.targets)) {
    if (!target.ref) continue
    wanted.set(target.ref, (wanted.get(target.ref) ?? 0) + 1)
    if (!byRef.has(target.ref)) byRef.set(target.ref, [])
  }

  const stats = new Map<string, RefStats>()
  for (const [ref, own] of byRef) {
    const identity = own[0] ?? requests.flatMap((r) => r.targets).find((t) => t.ref === ref)
    if (!identity) continue
    flagSuspects(own)
    const asks = asksOf(priceSample(own, asOf))
    const medianAsk = median(asks)
    const sold = own.filter((l) => l.status === 'sold')
    for (const listing of own) {
      if (medianAsk && asks.length >= MIN_SAMPLE && listing.price && !listing.priceSuspect) {
        listing.vsMedian = listing.price.gbp / medianAsk - 1
      }
    }
    stats.set(ref, {
      ref,
      refInferred: false,
      brand: identity.brand,
      model: identity.model,
      family: identity.family,
      listings: own,
      wantedCount: wanted.get(ref) ?? 0,
      sampleSize: asks.length,
      medianAsk,
      minAsk: asks.length ? Math.min(...asks) : null,
      maxAsk: asks.length ? Math.max(...asks) : null,
      medianSold: median(asksOf(sold.filter((l) => !l.priceSuspect))),
      soldCount: sold.length,
      openCount: own.filter((l) => l.status === 'open').length,
      dropShare: ratio(own.filter((l) => l.priceDrops > 0).length, own.length) ?? 0,
      medianHoursToSell: medianHoursToSell(own),
      timedSales: timedSales(own).length,
      weeklyMedians: weeklyMedians(own),
    })
  }
  return stats
}

export function buildGroupStats(
  messages: ChatMessage[],
  listings: Listing[],
  requests: WantedRequest[],
): GroupStats[] {
  const byGroup = Map.groupBy(messages, (message) => message.group)
  return [...byGroup].map(([name, own]) => {
    const posted = listings.filter((l) => l.groups.includes(name))
    const sold = posted.filter((l) => l.status === 'sold').length
    const times = own.map((m) => m.at)
    return {
      name,
      messages: own.length,
      dealers: new Set(own.map((m) => m.dealerKey)).size,
      listings: posted.length,
      open: posted.filter((l) => l.status === 'open').length,
      sold,
      sellThrough: ratio(sold, posted.length),
      medianAsk: median(asksOf(posted.filter((l) => !l.priceSuspect))),
      avgVsMedian: mean(posted.map((l) => l.vsMedian).filter(isPresent)),
      wanted: requests.filter((r) => r.groups.includes(name)).length,
      firstMessage: times.reduce((a, b) => Math.min(a, b), Infinity),
      lastMessage: times.reduce((a, b) => Math.max(a, b), 0),
    }
  })
}
