import { pastSalesOf } from '../domain/pastSales.ts'
import type { Dataset } from '../domain/types.ts'
import type { RecordLink } from '../state/workspace.ts'
import { plural } from './format.ts'

const MAX_PER_TYPE = 5
export const TYPES = ['Refs', 'Models', 'Dealers', 'Groups'] as const

export interface Entry {
  type: (typeof TYPES)[number]
  key: string
  label: string
  detail: string
  /** Lower-case text to search. The first item is the main name. */
  terms: string[]
  /** Breaks ties, so the busiest match comes first. */
  weight: number
  target: RecordLink | { brand: string; model: string }
}

export function buildIndex(data: Dataset): Entry[] {
  const refs = [...data.refs.values()].map((stats): Entry => ({
    type: 'Refs',
    key: `ref:${stats.ref}`,
    label: stats.ref,
    detail: stats.model === stats.brand ? stats.brand : `${stats.brand} ${stats.model}`,
    terms: [stats.ref.toLowerCase()],
    weight: stats.listings.length,
    target: { kind: 'ref', id: stats.ref },
  }))

  const models = new Map<string, Entry>()
  for (const { brand, model } of data.listings) {
    const key = `model:${brand}|${model}`
    const known = models.get(key)
    if (known) {
      known.weight += 1
      continue
    }
    const label = model === brand ? brand : `${brand} ${model}`
    const terms = [model.toLowerCase(), label.toLowerCase()]
    models.set(key, { type: 'Models', key, label, detail: '', terms, weight: 1, target: { brand, model } })
  }
  for (const entry of models.values()) entry.detail = plural(entry.weight, 'listing')

  const dealers = [...data.dealers.values()].map((dealer): Entry => {
    const past = pastSalesOf(dealer.key)
    const listings = plural(dealer.listings.length, 'listing')
    return {
      type: 'Dealers',
      key: `dealer:${dealer.key}`,
      label: dealer.name,
      detail: past ? `${listings}, ${plural(past.watches.length, 'past sale')}` : listings,
      terms: [dealer.name, dealer.phone ?? '', ...(past?.aliases ?? [])].map((term) => term.toLowerCase()),
      weight: dealer.listings.length + (past?.watches.length ?? 0),
      target: { kind: 'dealer', id: dealer.key },
    }
  })

  const groups = data.groups.map((group): Entry => ({
    type: 'Groups',
    key: `group:${group.name}`,
    label: group.name,
    detail: plural(group.dealers, 'dealer'),
    terms: [group.name.toLowerCase()],
    weight: group.messages,
    target: { kind: 'group', id: group.name },
  }))
  return [...refs, ...models.values(), ...dealers, ...groups]
}

/** 0 starts with the query, 1 has a word that does, 2 contains it, null is no match. */
function rank(entry: Entry, query: string): number | null {
  let best: number | null = null
  for (const term of entry.terms) {
    const score = term.startsWith(query) ? 0 : term.includes(` ${query}`) ? 1 : term.includes(query) ? 2 : null
    if (score !== null && (best === null || score < best)) best = score
  }
  return best
}

export function findMatches(index: Entry[], query: string): Entry[] {
  const wanted = query.trim().toLowerCase()
  if (!wanted) return []
  const ranked = index.flatMap((entry) => {
    const score = rank(entry, wanted)
    return score === null ? [] : [{ entry, score }]
  })
  ranked.sort((a, b) => a.score - b.score || b.entry.weight - a.entry.weight)
  return TYPES.flatMap((type) =>
    ranked
      .filter(({ entry }) => entry.type === type)
      .slice(0, MAX_PER_TYPE)
      .map(({ entry }) => entry),
  )
}
