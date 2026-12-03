import type { Currency, Price } from '../domain/types.ts'

/** Fixed, approximate rates. Almost every post is in GBP, so precision matters little. */
export const GBP_PER: Record<Currency, number> = { GBP: 1, EUR: 0.87, USD: 0.75 }

/** Dealers drop the thousands: "£8 wire" is £8,000 and "£56.5" is £56,500. */
const SHORTHAND_BELOW = 100

const NUMBER = String.raw`\d{1,3}(?:[,.'’ ]\d{3})+(?!\d)(?:\.\d{2}(?!\d))?|\d+(?:[.,]\d{1,2}(?!\d))?`
const PAY_WORD = String.raw`wire|bank|cash|card|ono|either|delivered|posted|all in|🔌|🍷|🪙|💷|🔴|💳`
const GOLD_AFTER = String.raw`(?!\s*(?:ct\b|yellow|white|rose|gold|solid|yg|wg|rg|pink))`

const PRICE = new RegExp(
  [
    // £8,500  €1.850  $12k
    String.raw`(?<sign>[£€$])\s*(?<a>${NUMBER})\s*(?<ak>k\b)?`,
    // 1450£  1850 euro  12k usd  (but not the year in "2023 £12,500")
    String.raw`(?<![\d.,])(?<b>${NUMBER})\s*(?<bk>k)?\s*(?<unit>[£€$](?!\s*\d)|gbp\b|euros?\b|eur\b|usd\b)`,
    // 12.5k  9k 🔌  (but not "18k gold")
    String.raw`(?<![\d.,/])(?<c>\d{1,3}(?:\.\d{1,2})?)k\b${GOLD_AFTER}`,
    // 13500 wire
    String.raw`(?<![\d.,/])(?<d>\d{1,3},\d{3}|\d{3,6})\s*(?=(?:${PAY_WORD}))`,
  ].join('|'),
  'giu',
)

const NOT_AN_ASK = /(?:rrp|retail(?:s| price)?|list price|worth|service cost|serviced for|paid)\s*(?:is|of|at|:|-)?\s*$/i

export interface FoundPrice extends Price {
  start: number
  end: number
}

function toCurrency(symbol: string | undefined): Currency {
  const unit = symbol?.toLowerCase() ?? '£'
  if (unit.startsWith('€') || unit.startsWith('eur')) return 'EUR'
  if (unit.startsWith('$') || unit === 'usd') return 'USD'
  return 'GBP'
}

function toNumber(raw: string): number {
  // "£6,9" and "£56.5" are decimals. A separator before three digits marks thousands.
  const cents = /[.,]\d{1,2}$/.exec(raw)?.[0] ?? ''
  const whole = cents ? raw.slice(0, -cents.length) : raw
  const grouped = whole.replace(/[,.'’ ](?=\d{3}(?:\D|$))/g, '')
  return Number(grouped + cents.replace(',', '.'))
}

const PAID_AFTER = new RegExp(String.raw`^\s*(?:${PAY_WORD})`, 'iu')

export function findPrices(text: string): FoundPrice[] {
  const found: FoundPrice[] = []
  for (const match of text.matchAll(PRICE)) {
    const groups = match.groups ?? {}
    const raw = groups.a ?? groups.b ?? groups.c ?? groups.d
    if (!raw || NOT_AN_ASK.test(text.slice(0, match.index))) continue
    let amount = toNumber(raw)
    const thousands = Boolean(groups.ak ?? groups.bk ?? groups.c)
    // "18k" with no other sign of money is far more often gold than a price.
    const bareKarat = groups.c !== undefined && /^(?:9|10|14|18|22)$/.test(groups.c)
    const paidAfter = PAID_AFTER.test(text.slice(match.index + match[0].length))
    if (bareKarat && !paidAfter) continue
    if ((thousands && amount < 1000) || amount < SHORTHAND_BELOW) amount *= 1000
    if (!(amount >= 50 && amount < 5_000_000)) continue
    const currency = toCurrency(groups.sign ?? groups.unit)
    found.push({
      amount: Math.round(amount),
      currency,
      gbp: Math.round(amount * GBP_PER[currency]),
      start: match.index,
      end: match.index + match[0].length,
    })
  }
  return found
}

/** The headline ask. Posts lead with the wire price, then list dearer card prices. */
export function firstPrice(text: string): Price | null {
  const first = findPrices(text)[0]
  return first ? { amount: first.amount, currency: first.currency, gbp: first.gbp } : null
}

/** Blank out prices so "£16500" is never read as a reference number. */
export function maskPrices(text: string): string {
  let masked = text
  for (const { start, end } of findPrices(text)) {
    masked = masked.slice(0, start) + ' '.repeat(end - start) + masked.slice(end)
  }
  return masked.replace(/[£€$]\s*[\d.,'’]+/g, (m) => ' '.repeat(m.length))
}
