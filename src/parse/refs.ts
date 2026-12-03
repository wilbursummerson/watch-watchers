import type { WatchIdentity } from '../domain/types.ts'
import { NICKNAMES, PATEK_FAMILIES, PHRASES, ROLEX_FAMILIES, ROLEX_FOUR_DIGIT } from './catalog.ts'
import { maskPrices } from './prices.ts'

const ROLEX_SUFFIX = 'LN|LV|LB|BLRO|BLNR|VTNR|CHNR|GRNR|RBR|RBOW|TBR|SARU|SABR|SACO|SATS|DB|BR|TEM'
const ROLEX = new RegExp(String.raw`(?<![\d.,/*])(\d{5,6})(?:[\s-]?(${ROLEX_SUFFIX}))?(?![\d*/]|\.\d)`, 'gi')
/** "- 1803 - Watch only": a known ref opening a line needs no other Rolex wording. */
const LEADING_FOUR_DIGIT = /^[\s•*-]*(\d{4})(?=\s*(?:[-–|•]|$))/gm
const FOUR_DIGIT = /(?<![\d.,/*])(\d{4})(?![\d*/+]|\.\d)/g
const OMEGA_MODERN = /(?<!\d)(\d{3}\.\d{2}\.\d{2}\.\d{2}\.\d{2}\.\d{3})(?!\d)/g
const OMEGA_OLDER = /(?<![\d.])([1-9]\d{3}\.\d{2}(?:\.\d{2})?)(?![\d.])/g
const CARTIER_CODE = /\b(W[A-Z0-9]{2,4}\d[A-Z0-9]{2,4})\b/gi
const AP_REF = /\b((?:14|15|16|25|26|67|77)\d{3}(?:ST|OR|SR|BA|BC|TI|CE|IO|PT|CB|RO|NR|SK))\b/gi
const PATEK_REF = /\b([3-7]\d{3}(?:\/\d{1,4})?[AGRJPT](?:-\d{3})?)\b/g
/** Tudor refs that no other brand uses, for posts that never say "Tudor". */
const TUDOR_DISTINCT = /\bM?(79[02358]\d{2}[A-Z]{0,3}|79\d{3}[BNRG][A-Z]?|7941[A-Z0-9]{3,8}|28[356]\d{2}[A-Z]?|256\d{2}[A-Z]{0,2})\b/gi
const TUDOR_REF = /\bM?(7941[A-Z0-9]{3,8}|(?:79|25|70|28|21|41)\d{3}[A-Z]{0,4})\b/gi
const OTHER_REF = /\b(PAM ?\d{3,5}|IW\d{6}|[A-Z]{2,3}\d{4}(?:[-.][A-Z0-9]+)?|[AEIUR]B?\d{5,8}[A-Z0-9]*)\b/g

const ROLEX_CONTEXT = /rolex|oyster|date|air[- ]?king|submariner|daytona|gmt|explorer|president|jubilee|bubble/i

function watch(ref: string, brand: string, family: string | null, refInferred = false): WatchIdentity {
  return { ref, brand, family, model: family ? `${family}` : brand, refInferred }
}

function rolexFamily(digits: string): string | null {
  return ROLEX_FAMILIES.find(([pattern]) => pattern.test(digits))?.[1] ?? null
}

export function phraseIdentity(text: string): WatchIdentity | null {
  for (const [pattern, brand, family] of PHRASES) {
    if (pattern.test(text)) return { ref: null, refInferred: false, brand, family, model: family ?? brand }
  }
  return null
}

function collect(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)].map((m) => (m[1] ?? '').toUpperCase().replace(/\s/g, ''))
}

function rolexRefs(text: string): WatchIdentity[] {
  const found: WatchIdentity[] = []
  for (const match of text.matchAll(ROLEX)) {
    const digits = match[1] ?? ''
    const family = rolexFamily(digits)
    if (family) found.push(watch(digits + (match[2] ?? '').toUpperCase(), 'Rolex', family))
  }
  if (found.length === 0) {
    for (const digits of collect(text, ROLEX_CONTEXT.test(text) ? FOUR_DIGIT : LEADING_FOUR_DIGIT)) {
      if (ROLEX_FOUR_DIGIT.has(digits)) found.push(watch(digits, 'Rolex', rolexFamily(digits)))
    }
  }
  return found
}

function brandRefs(text: string, phrase: WatchIdentity | null): WatchIdentity[] {
  const brand = phrase?.brand
  const family = phrase?.family ?? null
  if (brand === 'Tudor') return collect(text, TUDOR_REF).map((ref) => watch(ref, 'Tudor', family))
  if (brand === 'Cartier') {
    const codes = collect(text, CARTIER_CODE)
    const numbers = collect(text, FOUR_DIGIT).filter((n) => Number(n) > 2030 && Number(n) < 4400)
    return (codes.length > 0 ? codes : numbers).slice(0, 1).map((ref) => watch(ref, 'Cartier', family))
  }
  if (!brand) {
    const cartier = collect(text, CARTIER_CODE).filter((code) => code.replace(/\D/g, '').length >= 3)
    if (cartier.length > 0) return cartier.slice(0, 1).map((ref) => watch(ref, 'Cartier', null))
    const tudor = collect(text, TUDOR_DISTINCT)
    if (tudor.length > 0) return tudor.map((ref) => watch(ref, 'Tudor', null))
  }
  const omega = collect(text, OMEGA_MODERN)
  if (omega.length === 0 && brand === 'Omega') omega.push(...collect(text, OMEGA_OLDER))
  if (omega.length > 0) return omega.map((ref) => watch(ref, 'Omega', brand === 'Omega' ? family : null))
  const ap = collect(text, AP_REF)
  if (ap.length > 0) return ap.map((ref) => watch(ref, 'Audemars Piguet', family ?? 'Royal Oak'))
  if (!brand || brand === 'Patek Philippe') {
    const patek = collect(text, PATEK_REF)
    const known = (ref: string) => PATEK_FAMILIES.find(([pattern]) => pattern.test(ref))?.[1] ?? null
    const kept = brand ? patek : patek.filter((ref) => known(ref))
    if (kept.length > 0) return kept.map((ref) => watch(ref, 'Patek Philippe', known(ref) ?? family))
  }
  if (brand && brand !== 'Rolex') return collect(text, OTHER_REF).map((ref) => watch(ref, brand, family))
  return []
}

/** Every watch named in the text, best evidence first: written refs, nicknames, then phrases. */
export function identifyWatches(rawText: string): WatchIdentity[] {
  const text = maskPrices(rawText)
  const phrase = phraseIdentity(text)
  const foreignBrand = phrase !== null && phrase.brand !== 'Rolex'
  const refs = foreignBrand
    ? [...brandRefs(text, phrase), ...(/rolex/i.test(text) ? rolexRefs(text) : [])]
    : [...rolexRefs(text), ...brandRefs(text, phrase)]
  if (refs.length > 0) return [...new Map(refs.map((found) => [found.ref, found])).values()]

  if (!foreignBrand) {
    const nicknames = NICKNAMES.filter(([pattern]) => pattern.test(text))
    if (nicknames.length > 0) {
      return nicknames.map(([, ref]) => watch(ref, 'Rolex', rolexFamily(ref.replace(/\D+$/, '')), true))
    }
  }
  return phrase ? [phrase] : []
}
