import { describe, expect, it } from 'vitest'
import {
  NEW_OWNED,
  buyersFor,
  completeIdentity,
  daysHeld,
  examplePhotos,
  marketView,
  profit,
  summariseStock,
} from '../src/domain/owned.ts'
import type { OwnedWatch } from '../src/domain/owned.ts'
import { parseCsv, readStockCsv, writeStockCsv } from '../src/domain/ownedCsv.ts'
import { parseAmount } from '../src/parse/amount.ts'
import { demoStock } from '../src/state/demoStock.ts'
import { parseStock } from '../src/state/ownedStock.ts'
import { dataset } from './helpers.ts'

const own = (change: Partial<OwnedWatch> = {}): OwnedWatch => ({
  ...NEW_OWNED,
  id: 'w1',
  ref: '16610',
  brand: 'Rolex',
  model: 'Submariner',
  ...change,
})

let next = 0
const newId = () => `new-${(next += 1)}`

describe('parseAmount', () => {
  it.each([
    ['12500', 12500],
    ['£12,500', 12500],
    ['12.5k', 12500],
    ['', null],
    ['0', null],
    ['about 5k', null],
  ])('reads "%s"', (text, expected) => {
    expect(parseAmount(text)).toBe(expected)
  })
})

describe('owned watches', () => {
  it('fills in brand and model from the ref, and keeps what the user typed', () => {
    expect(completeIdentity('126710 blro', '', '')).toEqual({ ref: '126710BLRO', brand: 'Rolex', model: 'GMT-Master' })
    expect(completeIdentity('126710blro', 'Rolex', 'Pepsi').model).toBe('Pepsi')
    expect(completeIdentity('abc 1', 'Seiko', 'Diver')).toEqual({ ref: 'ABC1', brand: 'Seiko', model: 'Diver' })
  })

  it('counts days to today while held and to the sale once sold', () => {
    const bought = { acquiredOn: '2026-11-01' }
    expect(daysHeld(own(bought), '2026-11-11')).toBe(10)
    expect(daysHeld(own({ ...bought, status: 'Sold', soldOn: '2026-11-04' }), '2026-11-11')).toBe(3)
    expect(daysHeld(own(), '2026-11-11')).toBeNull()
  })

  it('separates expected from realised profit and leaves unpriced watches out', () => {
    const stock = [
      own({ cost: 5000, ask: 6000 }),
      own({ cost: 3000, status: 'Reserved' }),
      own({ cost: 4000, ask: 5000, status: 'Sold', soldPrice: 4800 }),
      own({ ask: 2700, status: 'Sold' }),
    ]
    expect(stock.map(profit)).toEqual([1000, null, 800, null])
    expect(summariseStock(stock)).toEqual({
      held: 2,
      reserved: 1,
      sold: 2,
      cost: 8000,
      asking: 6000,
      expectedProfit: 1000,
      unpriced: 1,
      realisedProfit: 800,
      profitSales: 1,
    })
  })

  it('compares with the ref median and finds buyers for that exact ref', () => {
    const data = dataset({
      A: [
        { day: 1, from: 'Ann', text: '16610 £6000' },
        { day: 2, from: 'Bea', text: '16610 £6500' },
        { day: 3, from: 'Cal', text: '16610 £5500' },
        { day: 4, from: 'Dee', text: 'WTB 16610' },
        { day: 5, from: 'Eve', text: 'WTB 16610 2008+' },
        { day: 6, from: 'Flo', text: 'WTB 16570' },
      ],
    })
    const watch = own({ ask: 6600, year: 2001 })
    const market = marketView(watch, data)
    expect(market).toMatchObject({ median: 6000, sampleSize: 3 })
    expect(market.askVsMedian).toBeCloseTo(0.1)
    expect(market.rivals.map((l) => l.price?.gbp)).toEqual([5500, 6000, 6500])
    expect(buyersFor(watch, data).map((r) => r.dealerKey)).toEqual(['dee'])
    expect(buyersFor({ ...watch, status: 'Sold' }, data)).toEqual([])
  })
})

describe('examplePhotos', () => {
  const data = dataset({
    A: [
      { day: 1, from: 'Ann', text: '16610 2005 £6000', photos: ['match.jpg'] },
      { day: 2, from: 'Bea', text: '16610 1999 £5500', photos: ['newer.jpg'] },
      { day: 3, from: 'Cal', text: '16570 2005 £5000', photos: ['other.jpg'] },
    ],
  })

  it('borrows the closest listing of the same ref for a demo watch', () => {
    expect(examplePhotos(own({ demo: true, year: 2005 }), data).map((p) => p.file)).toEqual(['match.jpg'])
  })

  it('never borrows for real stock, or once the watch has its own photo', () => {
    expect(examplePhotos(own({ year: 2005 }), data)).toEqual([])
    expect(examplePhotos(own({ demo: true, photoIds: ['p1'] }), data)).toEqual([])
  })
})

describe('stock CSV', () => {
  it('reads quoted cells with commas, quotes and line breaks', () => {
    expect(parseCsv('a,b\r\n"x, ""y""","one\ntwo"\n')).toEqual([
      ['a', 'b'],
      ['x, "y"', 'one\ntwo'],
    ])
  })

  it('returns every field after a round trip and updates by id', () => {
    const watch = own({ year: 2005, set: 'full', unworn: true, cost: 5000, ask: 6000, acquiredOn: '2026-10-01', notes: 'Clean, "sharp"', photoIds: ['p1'] })
    expect(readStockCsv(writeStockCsv([watch]), [watch], newId)).toEqual({ watches: [watch], errors: [] })
  })

  it('accepts a short file and UK dates', () => {
    const { watches, errors } = readStockCsv('Ref,Cost,Bought on\n126610ln,"£8,750",30/11/2026\n', [], newId)
    expect(errors).toEqual([])
    expect(watches[0]).toMatchObject({ ref: '126610LN', brand: 'Rolex', cost: 8750, acquiredOn: '2026-11-30', status: 'In stock' })
  })

  it('skips and explains bad rows, and rejects a file without headings', () => {
    const { watches, errors } = readStockCsv('ref,cost,bought on\n16610,lots,\n16570,5000,31/02/2026\n16622,5000,\n', [], newId)
    expect(watches.map((w) => w.ref)).toEqual(['16622'])
    expect(errors).toEqual(['Row 2 was skipped: cost “lots”.', 'Row 3 was skipped: bought on “31/02/2026”.'])
    expect(readStockCsv('16610,5000', [], newId).errors).toHaveLength(1)
  })
})

describe('saved stock', () => {
  it('shows the demo first, and respects an emptied list or bad data', () => {
    expect(parseStock(null, 0)).toEqual(demoStock(0))
    expect(demoStock(0).every((watch) => watch.demo)).toBe(true)
    expect(parseStock('[]', 0)).toEqual([])
    expect(parseStock('not json', 0)).toEqual([])
    expect(parseStock('[{"id":"a"}, null]', 0)).toEqual([{ ...NEW_OWNED, id: 'a' }])
  })
})
