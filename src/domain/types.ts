export interface ChatMessage {
  id: string
  at: number
  /** Display name with WhatsApp's "~" and invisible marks removed. */
  sender: string
  dealerKey: string
  group: string
  text: string
  attachments: string[]
}

export type Currency = 'GBP' | 'EUR' | 'USD'

export interface Price {
  /** Amount converted to GBP: every comparison in the app uses this. */
  gbp: number
  amount: number
  currency: Currency
}

export interface WatchIdentity {
  ref: string | null
  /** True when the ref came from a nickname ("Batgirl"), not a written number. */
  refInferred: boolean
  brand: string
  model: string
  /** Used for "same family" matching; null when only the brand is known. */
  family: string | null
}

export type SetKind = 'full' | 'partial' | 'watch'

export interface PhotoRef {
  group: string
  file: string
}

export interface ListingPost {
  at: number
  group: string
  text: string
  price: Price | null
}

export type ListingStatus = 'open' | 'sold' | 'stale'

/** "firm": the seller named the watch, or had one candidate posted at least 10 minutes before. "likely": best guess of several. */
export type SoldConfidence = 'firm' | 'likely'

export interface Listing extends WatchIdentity {
  id: string
  dealerKey: string
  groups: string[]
  price: Price | null
  year: number | null
  set: SetKind | null
  unworn: boolean
  firstPosted: number
  lastPosted: number
  posts: ListingPost[]
  photos: PhotoRef[]
  status: ListingStatus
  onHold: boolean
  soldAt: number | null
  soldConfidence: SoldConfidence | null
  priceDrops: number
  /** The ask is so far from the ref median that it was probably misread. */
  priceSuspect: boolean
  /** Signed fraction versus the ref median, when there is enough data. */
  vsMedian: number | null
}

export interface WantedRequest {
  id: string
  dealerKey: string
  groups: string[]
  targets: WatchIdentity[]
  budget: Price | null
  yearFrom: number | null
  at: number
  text: string
  photos: PhotoRef[]
}

export type PricePosition = 'Cheap' | 'Fair' | 'Premium'

export interface Dealer {
  key: string
  name: string
  /** Digits only, present when the sender shows as a phone number. */
  phone: string | null
  groups: string[]
  firstSeen: number
  lastSeen: number
  messageCount: number
  postsPerWeek: number
  listings: Listing[]
  requests: WantedRequest[]
  soldCount: number
  /** Sold, done and similar markers sent, whether or not a listing was matched. */
  soldMarkers: number
  sellThrough: number | null
  /** From firm sales only; `timedSales` is how many there were. */
  medianHoursToSell: number | null
  timedSales: number
  avgVsMedian: number | null
  position: PricePosition | null
  topBrands: string[]
  topRefs: string[]
  wantedRefs: string[]
}

export interface RefStats extends WatchIdentity {
  ref: string
  listings: Listing[]
  wantedCount: number
  /** Asks behind the median, min and max: recent when there are enough. */
  sampleSize: number
  medianAsk: number | null
  minAsk: number | null
  maxAsk: number | null
  medianSold: number | null
  soldCount: number
  openCount: number
  dropShare: number
  /** From firm sales only; `timedSales` is how many there were. */
  medianHoursToSell: number | null
  timedSales: number
  weeklyMedians: { week: number; median: number }[]
}

export interface GroupStats {
  name: string
  messages: number
  dealers: number
  listings: number
  open: number
  sold: number
  sellThrough: number | null
  medianAsk: number | null
  avgVsMedian: number | null
  wanted: number
  firstMessage: number
  lastMessage: number
}

export interface Dataset {
  /** Time of the newest message. "Now" for ages, so old exports still read well. */
  asOf: number
  messages: ChatMessage[]
  listings: Listing[]
  requests: WantedRequest[]
  dealers: Map<string, Dealer>
  refs: Map<string, RefStats>
  groups: GroupStats[]
  /** Sold markers that could not be tied to any listing. */
  unmatchedSold: number
}

export interface Pairing {
  id: string
  request: WantedRequest
  listing: Listing
  match: 'exact' | 'family'
  target: WatchIdentity
  crossGroup: boolean
  margin: number | null
  marginBasis: 'budget' | 'median' | null
  score: number
  breakdown: { label: string; points: number; max: number }[]
}
