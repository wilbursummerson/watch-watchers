import { classify, findSet, findYear, isUnworn } from '../parse/classify.ts'
import { assignPhotos } from '../parse/photos.ts'
import { findPrices, firstPrice } from '../parse/prices.ts'
import { identifyWatches } from '../parse/refs.ts'
import { DAY, HOUR } from './stats.ts'
import type { ChatMessage, Listing, PhotoRef, Price, WantedRequest, WatchIdentity } from './types.ts'

export const STALE_AFTER_DAYS = 30
/** A repost within this gap continues the same listing. */
const REPOST_WINDOW = 45 * DAY
/** "Sold" must follow the seller's last post of the watch within this time. */
const SOLD_WINDOW = 30 * DAY
/** "Sold" within minutes of a post is usually about another watch, so it is never firm. */
const QUICKEST_FIRM_SALE = 10 * 60 * 1000
/** The same post reappearing this soon after "sold" means the sale was matched wrongly. */
const REOPEN_WINDOW = 14 * DAY
/** Two posts closer than this, worded differently, are two watches from one batch. */
const BATCH_GAP = HOUR
const FOLLOW_UP_WINDOW = 2 * DAY
const REPOST_PRICE_TOLERANCE = 0.25

export interface Extracted {
  listings: Listing[]
  requests: WantedRequest[]
  soldMarkers: Map<string, number>
  unmatchedSold: number
}

interface Offer {
  text: string
  identity: WatchIdentity
  price: Price | null
}

const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const fingerprints = new Map<string, string>()

/** Wording without prices, so a reposted watch matches itself after a reduction. */
export function fingerprint(text: string): string {
  const known = fingerprints.get(text)
  if (known !== undefined) return known
  let bare = text
  for (const { start, end } of findPrices(text).reverse()) bare = bare.slice(0, start) + bare.slice(end)
  const result = squash(bare)
  fingerprints.set(text, result)
  return result
}

/** A post is one watch, unless several lines each name a watch and a price. */
export function readOffers(text: string, hasPhotos: boolean): Offer[] {
  const lines = text.split('\n').flatMap((line): Offer[] => {
    const identity = identifyWatches(line)[0]
    const price = firstPrice(line)
    return identity && price ? [{ text: line.trim(), identity, price }] : []
  })
  if (lines.length > 1) return lines

  const identity = identifyWatches(text)[0]
  if (!identity) return []
  const price = firstPrice(text)
  const described = identity.ref !== null && (hasPhotos || findSet(text) !== null)
  return price || described ? [{ text, identity, price }] : []
}

function sameWatch(listing: Listing, offer: Offer, message: ChatMessage): boolean {
  if (message.at - listing.lastPosted > REPOST_WINDOW) return false
  if (listing.posts.some((post) => fingerprint(post.text) === fingerprint(offer.text))) return true
  if (!offer.identity.ref || listing.ref !== offer.identity.ref) return false
  if (message.at - listing.lastPosted < BATCH_GAP && listing.groups.includes(message.group)) return false
  const year = findYear(offer.text, message.at)
  if (year !== null && listing.year !== null && year !== listing.year) return false
  if (offer.price && listing.price) {
    return Math.abs(offer.price.gbp / listing.price.gbp - 1) <= REPOST_PRICE_TOLERANCE
  }
  return true
}

function addPost(listing: Listing, message: ChatMessage, text: string, price: Price | null, photos: PhotoRef[]) {
  if (price && listing.price && price.gbp < listing.price.gbp) listing.priceDrops += 1
  if (price) listing.price = price
  listing.lastPosted = message.at
  listing.posts.push({ at: message.at, group: message.group, text, price })
  if (!listing.groups.includes(message.group)) listing.groups.push(message.group)
  listing.year ??= findYear(text, message.at)
  listing.set ??= findSet(text)
  listing.unworn ||= isUnworn(text)
  const known = new Set(listing.photos.map((photo) => `${photo.group}/${photo.file}`))
  listing.photos.push(...photos.filter((photo) => !known.has(`${photo.group}/${photo.file}`)))
}

function createListing(message: ChatMessage, offer: Offer, index: number): Listing {
  return {
    ...offer.identity,
    // Built from the post itself, so saved notes survive loading a newer export.
    id: `${message.dealerKey}|${message.at}|${offer.identity.ref ?? squash(offer.text).slice(0, 24)}|${index}`,
    dealerKey: message.dealerKey,
    groups: [],
    price: null,
    year: null,
    set: null,
    unworn: false,
    firstPosted: message.at,
    lastPosted: message.at,
    posts: [],
    photos: [],
    status: 'open',
    onHold: false,
    soldAt: null,
    soldConfidence: null,
    priceDrops: 0,
    priceSuspect: false,
    vsMedian: null,
  }
}

/** The top of a range: "£3-4k" means up to £4,000. */
function findBudget(text: string): Price | null {
  const highest = findPrices(text).sort((a, b) => b.gbp - a.gbp)[0]
  return highest ? { amount: highest.amount, currency: highest.currency, gbp: highest.gbp } : null
}

function createRequest(message: ChatMessage, targets: WatchIdentity[], photos: PhotoRef[]): WantedRequest {
  const yearFrom = /\b((?:19|20)\d{2})\s*(?:\+|onwards|or newer|and up|up\b)/i.exec(message.text)?.[1]
  return {
    id: `want|${message.dealerKey}|${message.at}`,
    dealerKey: message.dealerKey,
    groups: [message.group],
    targets,
    budget: findBudget(message.text),
    yearFrom: yearFrom ? Number(yearFrom) : null,
    at: message.at,
    text: message.text,
    photos,
  }
}

class ListingLedger {
  readonly listings: Listing[] = []
  readonly requests: WantedRequest[] = []
  readonly soldMarkers = new Map<string, number>()
  unmatchedSold = 0
  private readonly byDealer = new Map<string, Listing[]>()

  private dealerListings(key: string): Listing[] {
    let own = this.byDealer.get(key)
    if (!own) this.byDealer.set(key, (own = []))
    return own
  }

  /** The seller's live watches, latest post first. */
  private candidates(message: ChatMessage, window: number): Listing[] {
    return this.dealerListings(message.dealerKey)
      .filter((l) => l.status === 'open' && l.groups.includes(message.group) && message.at - l.lastPosted <= window)
      .sort((a, b) => b.lastPosted - a.lastPosted)
  }

  sell(message: ChatMessage, photos: PhotoRef[]) {
    const offers = readOffers(message.text, photos.length > 0)
    if (offers.length === 0) return this.followUpPrice(message)
    const own = this.dealerListings(message.dealerKey)
    for (const [index, offer] of offers.entries()) {
      const matches = own.filter((listing) => sameWatch(listing, offer, message))
      let listing = matches.findLast((l) => l.status === 'open')
      if (!listing) {
        const misread = matches.findLast((l) => {
          const identical = l.posts.some((post) => fingerprint(post.text) === fingerprint(offer.text))
          return identical && l.soldAt !== null && message.at - l.soldAt <= REOPEN_WINDOW
        })
        if (misread) {
          Object.assign(misread, { status: 'open', soldAt: null, soldConfidence: null })
          this.unmatchedSold += 1
          listing = misread
        }
      }
      if (!listing) {
        listing = createListing(message, offer, index)
        own.push(listing)
        this.listings.push(listing)
      }
      listing.onHold = false
      addPost(listing, message, offer.text, offer.price, offers.length === 1 ? photos : [])
    }
  }

  /** "£12,250 now" straight after a post is a reduction of that watch. */
  private followUpPrice(message: ChatMessage) {
    const price = firstPrice(message.text)
    const target = this.candidates(message, FOLLOW_UP_WINDOW)[0]
    if (!price || !target?.price || message.text.length > 40 || message.text.includes('?')) return
    const change = price.gbp / target.price.gbp
    if (change < 1 && change >= 0.6) addPost(target, message, message.text, price, [])
  }

  want(message: ChatMessage, photos: PhotoRef[]) {
    const targets = identifyWatches(message.text)
    if (targets.length === 0) return
    const repeat = this.requests.find(
      (r) =>
        r.dealerKey === message.dealerKey &&
        message.at - r.at <= REPOST_WINDOW &&
        squash(r.text) === squash(message.text),
    )
    if (!repeat) {
      this.requests.push(createRequest(message, targets, photos))
      return
    }
    repeat.at = message.at
    if (!repeat.groups.includes(message.group)) repeat.groups.push(message.group)
  }

  sold(message: ChatMessage) {
    this.soldMarkers.set(message.dealerKey, (this.soldMarkers.get(message.dealerKey) ?? 0) + 1)
    const candidates = this.candidates(message, SOLD_WINDOW)
    const named = identifyWatches(message.text)[0]
    const namedListing = named && candidates.find((l) => (named.ref ? l.ref === named.ref : l.family === named.family))
    const target = namedListing ?? candidates[0]
    if (!target) {
      this.unmatchedSold += 1
      return
    }
    target.status = 'sold'
    target.soldAt = message.at
    target.onHold = false
    const plausible = candidates.length === 1 && message.at - target.lastPosted >= QUICKEST_FIRM_SALE
    target.soldConfidence = namedListing || plausible ? 'firm' : 'likely'
  }

  hold(message: ChatMessage, onHold: boolean) {
    const target = this.candidates(message, SOLD_WINDOW).find((l) => l.onHold !== onHold)
    if (target) target.onHold = onHold
  }
}

/** Replays the chat in order. `messages` must be sorted by time. */
export function extractListings(messages: ChatMessage[], asOf: number): Extracted {
  const photos = assignPhotos(messages)
  const ledger = new ListingLedger()
  for (const message of messages) {
    if (!message.text) continue
    const own = photos.get(message.id) ?? []
    const intent = classify(message.text, message.group)
    if (intent === 'sell') ledger.sell(message, own)
    else if (intent === 'want') ledger.want(message, own)
    else if (intent === 'sold') ledger.sold(message)
    else if (intent === 'hold' || intent === 'unhold') ledger.hold(message, intent === 'hold')
  }
  for (const listing of ledger.listings) {
    if (listing.status === 'open' && asOf - listing.lastPosted > STALE_AFTER_DAYS * DAY) listing.status = 'stale'
  }
  return ledger
}
