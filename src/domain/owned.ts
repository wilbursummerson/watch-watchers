import { identifyWatches } from '../parse/refs.ts'
import { MIN_SAMPLE } from './market.ts'
import { DAY, isPresent } from './stats.ts'
import type { Dataset, Listing, PhotoRef, SetKind, WantedRequest } from './types.ts'

export const OWNED_STATUSES = ['In stock', 'Reserved', 'Sold'] as const
export type OwnedStatus = (typeof OWNED_STATUSES)[number]

/** A watch the user owns, as opposed to a `Listing` read from a chat. Money is in GBP. */
export interface OwnedWatch {
  id: string
  ref: string | null
  brand: string
  model: string
  year: number | null
  set: SetKind | null
  unworn: boolean
  cost: number | null
  ask: number | null
  /** Calendar dates as YYYY-MM-DD, so they never shift with the time zone. */
  acquiredOn: string | null
  boughtFrom: string
  status: OwnedStatus
  soldPrice: number | null
  soldOn: string | null
  notes: string
  photoIds: string[]
  demo: boolean
}

export const NEW_OWNED: Omit<OwnedWatch, 'id'> = {
  ref: null,
  brand: '',
  model: '',
  year: null,
  set: null,
  unworn: false,
  cost: null,
  ask: null,
  acquiredOn: null,
  boughtFrom: '',
  status: 'In stock',
  soldPrice: null,
  soldOn: null,
  notes: '',
  photoIds: [],
  demo: false,
}

/** Requests older than this are unlikely to still be live. */
export const BUYER_WINDOW_DAYS = 90

/** Writes the ref the way the chats do and fills in a brand or model left blank. */
export function completeIdentity(ref: string, brand: string, model: string): Pick<OwnedWatch, 'ref' | 'brand' | 'model'> {
  const typed = ref.trim()
  const known = identifyWatches([brand, model, typed].join(' ')).find((watch) => watch.ref !== null && !watch.refInferred)
  return {
    ref: typed === '' ? null : (known?.ref ?? typed.toUpperCase().replace(/\s+/g, '')),
    brand: brand.trim() || (typed && known?.brand) || '',
    model: model.trim() || (typed && known?.model) || '',
  }
}

export function isoDate(at: number): string {
  const date = new Date(at)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

/** Days from buying to selling, or to today while the watch is still held. */
export function daysHeld(watch: OwnedWatch, today: string): number | null {
  if (!watch.acquiredOn) return null
  const end = watch.status === 'Sold' ? watch.soldOn : today
  if (!end) return null
  return Math.max(0, Math.round((Date.parse(end) - Date.parse(watch.acquiredOn)) / DAY))
}

/** Realised once sold, otherwise what the current ask would make. */
export function profit(watch: OwnedWatch): number | null {
  const price = watch.status === 'Sold' ? watch.soldPrice : watch.ask
  return price === null || watch.cost === null ? null : price - watch.cost
}

export interface MarketView {
  median: number | null
  sampleSize: number
  /** Signed fraction of the user's ask versus the ref median. */
  askVsMedian: number | null
  /** Open listings of the same ref, cheapest first. */
  rivals: Listing[]
}

export function marketView(watch: OwnedWatch, data: Dataset): MarketView {
  const stats = watch.ref ? data.refs.get(watch.ref) : undefined
  const sampleSize = stats?.sampleSize ?? 0
  const median = sampleSize >= MIN_SAMPLE ? (stats?.medianAsk ?? null) : null
  return {
    median,
    sampleSize,
    askVsMedian: median !== null && watch.ask !== null ? watch.ask / median - 1 : null,
    rivals: (stats?.listings ?? [])
      .filter((l) => l.status === 'open' && l.price !== null && !l.priceSuspect)
      .sort((a, b) => (a.price?.gbp ?? 0) - (b.price?.gbp ?? 0)),
  }
}

/** Recent requests that name this exact ref, newest first. Sold watches have no buyers to find. */
export function buyersFor(watch: OwnedWatch, data: Dataset): WantedRequest[] {
  if (!watch.ref || watch.status === 'Sold') return []
  return data.requests
    .filter((request) => data.asOf - request.at <= BUYER_WINDOW_DAYS * DAY)
    .filter((request) => request.targets.some((target) => target.ref === watch.ref))
    .filter((request) => !(request.yearFrom && watch.year && watch.year < request.yearFrom))
    .sort((a, b) => b.at - a.at)
}

const MAX_EXAMPLE_PHOTOS = 4

/**
 * Photos for a demo watch, borrowed from the loaded chats so none are stored in the project.
 * Real stock never borrows: a photo there must be of the user's own watch.
 */
export function examplePhotos(watch: OwnedWatch, data: Dataset): PhotoRef[] {
  if (!watch.demo || watch.photoIds.length > 0 || !watch.ref) return []
  const closeness = (l: Listing) => (l.year === watch.year ? 2 : 0) + (l.set === watch.set ? 1 : 0)
  const closest = (data.refs.get(watch.ref)?.listings ?? [])
    .filter((l) => l.photos.length > 0 && !l.priceSuspect)
    .sort((a, b) => closeness(b) - closeness(a) || b.lastPosted - a.lastPosted)[0]
  return closest?.photos.slice(0, MAX_EXAMPLE_PHOTOS) ?? []
}

export interface StockSummary {
  held: number
  reserved: number
  sold: number
  cost: number
  asking: number
  /** Only watches with both a cost and an ask. `unpriced` counts the rest. */
  expectedProfit: number
  unpriced: number
  /** Only sales with both a cost and a sold price, counted by `profitSales`. */
  realisedProfit: number
  profitSales: number
}

const total = (values: (number | null)[]) => values.filter(isPresent).reduce((sum, value) => sum + value, 0)

export function summariseStock(watches: OwnedWatch[]): StockSummary {
  const held = watches.filter((watch) => watch.status !== 'Sold')
  const sold = watches.filter((watch) => watch.status === 'Sold')
  return {
    held: held.length,
    reserved: held.filter((watch) => watch.status === 'Reserved').length,
    sold: sold.length,
    cost: total(held.map((watch) => watch.cost)),
    asking: total(held.map((watch) => watch.ask)),
    expectedProfit: total(held.map(profit)),
    unpriced: held.filter((watch) => profit(watch) === null).length,
    realisedProfit: total(sold.map(profit)),
    profitSales: sold.filter((watch) => profit(watch) !== null).length,
  }
}
