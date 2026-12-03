import { DAY, HOUR } from '../domain/stats.ts'
import type { Listing, Pairing, Price, SetKind, WatchIdentity } from '../domain/types.ts'

const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 })
const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export const NONE = '–'

export const count = (value: number) => whole.format(value)
export const money = (value: number | null | undefined) => (value == null ? NONE : pounds.format(value))
export const signedMoney = (value: number | null) =>
  value === null ? NONE : `${value > 0 ? '+' : value < 0 ? '−' : ''}${pounds.format(Math.abs(value))}`
export const percent = (value: number | null) => (value === null ? NONE : `${Math.round(value * 100)}%`)
export const day = (at: number) => dayFormat.format(at)
export const dateTime = (at: number) => timeFormat.format(at)

export function signedPercent(value: number | null): string {
  if (value === null) return NONE
  const rounded = Math.round(value * 100)
  return rounded === 0 ? '0%' : `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}%`
}

/** The original figure when a post was not in pounds. */
export function askText(price: Price | null): string {
  if (!price) return 'No price'
  if (price.currency === 'GBP') return money(price.gbp)
  return `${money(price.gbp)} (${price.currency} ${count(price.amount)})`
}

export function duration(hours: number | null): string {
  if (hours === null) return NONE
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  if (hours < 48) return `${hours < 10 ? Number(hours.toFixed(1)) : Math.round(hours)} h`
  return `${Math.round(hours / 24)} days`
}

/** Measured from the newest message, not today, so an old export still reads sensibly. */
export function ago(at: number, asOf: number): string {
  const gap = asOf - at
  if (gap < HOUR) return `${Math.max(1, Math.round(gap / 60_000))} min ago`
  if (gap < DAY) return `${Math.round(gap / HOUR)} h ago`
  const days = Math.round(gap / DAY)
  if (days < 60) return `${days} d ago`
  return `${Math.round(days / 30.4)} mo ago`
}

export const plural = (value: number, one: string, many = `${one}s`) => `${count(value)} ${value === 1 ? one : many}`

export const setLabel = (set: SetKind | null) =>
  set === 'full' ? 'Full set' : set === 'partial' ? 'Card or box' : set === 'watch' ? 'Watch only' : NONE

export function watchName(watch: WatchIdentity): string {
  const model = watch.model === watch.brand ? watch.brand : `${watch.brand} ${watch.model}`
  return watch.ref ? `${watch.ref} ${model}` : model
}

export const shortWatch = (watch: WatchIdentity) =>
  watch.ref ?? (watch.family ? `${watch.brand} ${watch.model}` : watch.brand)

export const wantedText = (targets: WatchIdentity[]) => targets.map(shortWatch).join(', ')

/** Null unless the sender shows as a phone number, which WhatsApp needs to open a chat. */
export function whatsAppLink(phone: string | null, message: string): string | null {
  return phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : null
}

export function sellerMessage(listing: Listing): string {
  const year = listing.year ? ` (${listing.year})` : ''
  const ask = listing.price ? ` at ${askText(listing.price)}` : ''
  return `Hi, is your ${watchName(listing)}${year}${ask} still available?`
}

/** Leaves out the seller's ask, which is your cost. */
export function buyerMessage({ listing, target }: Pairing): string {
  const details = [listing.year, listing.set ? setLabel(listing.set).toLowerCase() : null].filter(Boolean).join(', ')
  const offer = `${watchName(listing)}${details ? ` (${details})` : ''}`
  return `Hi, I saw you were looking for a ${shortWatch(target)}. I may have a ${offer}. Still interested?`
}
