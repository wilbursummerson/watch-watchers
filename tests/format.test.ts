import { describe, expect, it } from 'vitest'
import { buildPairings } from '../src/domain/pairings.ts'
import { DAY, HOUR } from '../src/domain/stats.ts'
import { ago, buyerMessage, duration, sellerMessage, signedMoney, signedPercent, whatsAppLink } from '../src/ui/format.ts'
import { dataset } from './helpers.ts'

describe('times', () => {
  it('measures ages from the given moment', () => {
    const asOf = 1_000 * DAY
    expect(ago(asOf, asOf)).toBe('1 min ago')
    expect(ago(asOf - 5 * HOUR, asOf)).toBe('5 h ago')
    expect(ago(asOf - 3 * DAY, asOf)).toBe('3 d ago')
    expect(ago(asOf - 91 * DAY, asOf)).toBe('3 mo ago')
  })

  it.each([
    [null, '–'],
    [0.5, '30 min'],
    [5.24, '5.2 h'],
    [30, '30 h'],
    [72, '3 days'],
  ])('shows %s hours as %s', (hours, text) => {
    expect(duration(hours)).toBe(text)
  })
})

describe('signed values', () => {
  it('shows direction, and none for zero', () => {
    expect(signedMoney(-500)).toBe('−£500')
    expect(signedPercent(0.051)).toBe('+5%')
    expect(signedPercent(-0.001)).toBe('0%')
  })
})

describe('WhatsApp messages', () => {
  const pairing = buildPairings(
    dataset({
      A: [
        { day: 18, from: 'Seller', text: '16610 2005 full set £6123' },
        { day: 20, from: 'Buyer', text: 'WTB 16610' },
      ],
    }),
  )[0]!

  it('links only to phone numbers and encodes the text', () => {
    expect(whatsAppLink(null, 'hi')).toBeNull()
    expect(whatsAppLink('447700900123', 'a & b?')).toBe('https://wa.me/447700900123?text=a%20%26%20b%3F')
  })

  it('quotes the ask to the seller but never to the buyer', () => {
    expect(sellerMessage(pairing.listing)).toContain('£6,123')
    expect(buyerMessage(pairing)).toContain('16610')
    expect(buyerMessage(pairing)).not.toMatch(/£|6,?123/)
  })
})
