import { phoneDigits } from '../parse/messages.ts'
import { medianHoursToSell, timedSales } from './market.ts'
import { WEEK, isPresent, mean, ratio, topKeys, unique } from './stats.ts'
import type { ChatMessage, Dealer, Listing, PricePosition, WantedRequest } from './types.ts'

/** Within this fraction of the median, a dealer counts as fairly priced. */
const FAIR_BAND = 0.03

export function pricePosition(avgVsMedian: number | null): PricePosition | null {
  if (avgVsMedian === null) return null
  if (avgVsMedian < -FAIR_BAND) return 'Cheap'
  return avgVsMedian > FAIR_BAND ? 'Premium' : 'Fair'
}

export function buildDealers(
  messages: ChatMessage[],
  listings: Listing[],
  requests: WantedRequest[],
  soldMarkers: Map<string, number>,
): Map<string, Dealer> {
  const listingsBy = Map.groupBy(listings, (l) => l.dealerKey)
  const requestsBy = Map.groupBy(requests, (r) => r.dealerKey)
  const dealers = new Map<string, Dealer>()

  for (const [key, own] of Map.groupBy(messages, (m) => m.dealerKey)) {
    const first = own[0]
    const last = own[own.length - 1]
    if (!first || !last) continue
    const stock = listingsBy.get(key) ?? []
    const wants = requestsBy.get(key) ?? []
    const soldCount = stock.filter((l) => l.status === 'sold').length
    const avgVsMedian = mean(stock.map((l) => l.vsMedian).filter(isPresent))
    dealers.set(key, {
      key,
      name: last.sender,
      phone: phoneDigits(last.sender),
      groups: unique(own.map((m) => m.group)),
      firstSeen: first.at,
      lastSeen: last.at,
      messageCount: own.length,
      postsPerWeek: own.length / Math.max(1, (last.at - first.at) / WEEK),
      listings: stock,
      requests: wants,
      soldCount,
      soldMarkers: soldMarkers.get(key) ?? 0,
      sellThrough: ratio(soldCount, stock.length),
      medianHoursToSell: medianHoursToSell(stock),
      timedSales: timedSales(stock).length,
      avgVsMedian,
      position: pricePosition(avgVsMedian),
      topBrands: topKeys(stock.map((l) => l.brand), 3),
      topRefs: topKeys(stock.map((l) => l.ref).filter(isPresent), 6),
      wantedRefs: topKeys(wants.flatMap((r) => r.targets.map((t) => t.ref ?? t.model)), 6),
    })
  }
  return dealers
}
