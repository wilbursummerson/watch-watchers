import { parseChat } from '../parse/messages.ts'
import { buildDealers } from './dealers.ts'
import { extractListings } from './listings.ts'
import { buildGroupStats, buildRefStats } from './market.ts'
import type { ChatMessage, Dataset } from './types.ts'

export interface ChatSource {
  group: string
  text: string
}

/** Two exports of one group overlap, so only the one that runs latest is used. */
function latestPerGroup(sources: ChatSource[]): ChatMessage[] {
  const lastAt = (messages: ChatMessage[]) => messages[messages.length - 1]?.at ?? 0
  const byGroup = new Map<string, ChatMessage[]>()
  for (const { group, text } of sources) {
    const messages = parseChat(text, group)
    const existing = byGroup.get(group)
    if (!existing || lastAt(messages) > lastAt(existing)) byGroup.set(group, messages)
  }
  return [...byGroup.values()].flat().sort((a, b) => a.at - b.at)
}

export function buildDataset(sources: ChatSource[]): Dataset {
  const messages = latestPerGroup(sources)
  const asOf = messages[messages.length - 1]?.at ?? 0
  const { listings, requests, soldMarkers, unmatchedSold } = extractListings(messages, asOf)
  const refs = buildRefStats(listings, requests, asOf)
  return {
    asOf,
    messages,
    listings,
    requests,
    refs,
    dealers: buildDealers(messages, listings, requests, soldMarkers),
    groups: buildGroupStats(messages, listings, requests),
    unmatchedSold,
  }
}
