import type { SetKind } from '../domain/types.ts'
import { findPrices } from './prices.ts'

export type Intent = 'sell' | 'want' | 'sold' | 'hold' | 'unhold' | 'other'

const WANT =
  /\bwtb\b|\bntq\b|\blooking (?:for|to buy)\b|\bwant(?:ed)? to buy\b|^\W*wanted\b|\b(?:does )?any ?one (?:have|has|got|selling|with)\b|\bwould anyone have\b|\bwho has\b|^\W*need(?:ed)?\b/i

/** Requests for parts, contacts and favours are not requests for a watch. */
const NOT_A_WATCH =
  /\b(?:links?|screws?|balance|movement|clasp|parts?|deployment|contact|details|number for|xrf|reference|quick ref|ref on|vouch|supply|omega box|rolex box|box anyone|setter|polisher)\b|\bdial (?:please|only)\b|\bbracelet for\b|\bcrown for\b|\b(?:rolex|omega|tudor|patek|cartier|ap|breitling) box\b(?!\s*(?:and|&|\+|papers))/i

const SOLD = /^\W*(?:now |all |both |yes |this is |has been )?(?:sold|done|gone)\b(?!\s*\?)/i
const HOLD = /^\W*(?:now |is |currently )?(?:on )?(?:hold|held)\b/i
const UNHOLD = /^\W*(?:un-?hold|un-?held|off hold|available again|back available)\b/i
const MAX_MARKER_LENGTH = 60

const BUYING_GROUP = /\b(?:wtb|ntq|wanted)\b/i
/** Replies in a buying group that offer a watch rather than ask for one. */
const OFFER = /^\W*(?:i |we )?(?:have|got|can do|selling|maybe|if)\b|\bfor sale\b/i

/** In a group kept for requests, a post with no price is a request: "Any 16613 about please". */
export function classify(text: string, group = ''): Intent {
  if (text.length <= MAX_MARKER_LENGTH && !text.includes('£')) {
    if (UNHOLD.test(text)) return 'unhold'
    if (SOLD.test(text)) return 'sold'
    if (HOLD.test(text)) return 'hold'
  }
  const asksByDefault = BUYING_GROUP.test(group) && !OFFER.test(text) && findPrices(text).length === 0
  if (WANT.test(text) || asksByDefault) return NOT_A_WATCH.test(text) ? 'other' : 'want'
  return 'sell'
}

/** Model years run up to the year the message was sent. */
export function findYear(text: string, postedAt: number): number | null {
  const latest = new Date(postedAt).getFullYear()
  const years = [...text.matchAll(/(?<![\d.,£/-])(?:(?:0?[1-9]|1[0-2])\/)?((?:19[3-9]|20[0-3])\d)(?![\d*]|[.,]\d)/g)]
    .map((m) => Number(m[1]))
    .filter((year) => year <= latest)
  return years[0] ?? null
}

export function findSet(text: string): SetKind | null {
  if (/\b(?:watch|head) only\b|\bnaked\b|\bw\/o\b|\bno (?:box|papers)\b/i.test(text)) return 'watch'
  if (/\bfull set\b(?!\s*(?:minus|no |without|-))|\bcomplete set\b|\bF\/?S\b|\bbox (?:and|&|\+|n) (?:papers|card)\b|\bb ?(?:\+|&|and) ?p\b/i.test(text)) return 'full'
  if (/\b(?:watch|new|old|wood|warranty) (?:and |& |\+ )?(?:card|papers)\b|\bcard\b|\bpapers\b|\bW, ?C\b|\bfull set\b|\bbox\b/i.test(text)) return 'partial'
  return null
}

export function isUnworn(text: string): boolean {
  return /\bunworn\b|\bbrand new\b|\bBNIB\b|\bnew old stock\b|\bNOS\b|\b(?:fully |partially )?stickered\b|\bun-?used\b/i.test(text)
}
