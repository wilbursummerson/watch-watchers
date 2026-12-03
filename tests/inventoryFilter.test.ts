import { describe, expect, it } from 'vitest'
import { NO_FILTERS, type InventoryFilters } from '../src/state/workspace.ts'
import { filterListings, modelOptions, otherRequestsForRef, priceHistory } from '../src/ui/inventoryFilter.ts'
import { dataset } from './helpers.ts'

const data = dataset({
  North: [
    { day: 1, from: 'Sam', text: '16610 2005 full set £6000' },
    { day: 2, from: 'Alex', text: 'Omega Seamaster watch only £900' },
    { day: 3, from: 'Kim', text: '126610LN unworn full set £10000' },
    { day: 3, from: 'Lee', text: '16570 £5000' },
    { day: 4, from: 'Lee', text: 'Sold' },
    { day: 5, from: 'Noor', text: '16233 watch only', photos: ['a.jpg'] },
  ],
  South: [{ day: 5, from: 'Pat', text: '16622 £5200' }],
})

const dealersFor = (change: Partial<InventoryFilters>) =>
  filterListings(data.listings, { ...NO_FILTERS, ...change }).map((l) => l.dealerKey)

describe('filterListings', () => {
  it('shows only open listings until closed ones are asked for', () => {
    expect(dealersFor({})).not.toContain('lee')
    expect(dealersFor({ includeClosed: true })).toContain('lee')
  })

  it.each<[Partial<InventoryFilters>, string[]]>([
    [{ brand: 'Omega' }, ['alex']],
    [{ model: 'Submariner' }, ['sam', 'kim']],
    [{ group: 'South' }, ['pat']],
    [{ dealer: 'sam' }, ['sam']],
    [{ set: 'watch' }, ['alex', 'noor']],
    [{ unworn: true }, ['kim']],
  ])('filters by %o', (change, expected) => {
    expect(dealersFor(change)).toEqual(expected)
  })

  it('keeps only asks under their ref median when asked', () => {
    const priced = dataset({
      North: [
        { day: 1, from: 'Sam', text: '126610LN full set £10,000' },
        { day: 2, from: 'Kim', text: '126610LN full set £11,000' },
        { day: 3, from: 'Lee', text: '126610LN full set £12,000' },
        { day: 4, from: 'Noor', text: '16233 watch only £5000' },
      ],
    })
    const shown = filterListings(priced.listings, { ...NO_FILTERS, belowMedian: true }).map((l) => l.dealerKey)
    expect(shown).toEqual(['sam'])
  })

  it('applies inclusive price limits and leaves out unpriced watches', () => {
    expect(dealersFor({ minPrice: '£5,200', maxPrice: '6000' })).toEqual(['sam', 'pat'])
    expect(dealersFor({ minPrice: '0' })).not.toContain('noor')
    expect(dealersFor({ minPrice: 'abc' })).toContain('noor')
  })
})

describe('modelOptions', () => {
  it('depends on the brand', () => {
    expect(modelOptions(data.listings, 'Omega')).toEqual(['Seamaster'])
    expect(modelOptions(data.listings, '')).toContain('Submariner')
  })
})

describe('priceHistory', () => {
  it('reports each change against the last known price', () => {
    const { listings } = dataset({
      North: [
        { day: 1, from: 'Sam', text: '16610 full set £6000' },
        { day: 2, from: 'Sam', text: '16610 full set' },
        { day: 3, from: 'Sam', text: '16610 full set £5500' },
      ],
    })
    expect(listings).toHaveLength(1)
    expect(priceHistory(listings[0]!).map((s) => [s.price, s.change])).toEqual([
      [6000, null],
      [null, null],
      [5500, -500],
    ])
  })
})

describe('otherRequestsForRef', () => {
  it("finds other dealers' requests for the same ref that are not shown yet", () => {
    const { listings, requests } = dataset({
      North: [
        { day: 1, from: 'Sam', text: '16610 £6000' },
        { day: 2, from: 'Sam', text: 'WTB 16610' },
        { day: 3, from: 'Alex', text: 'WTB 16610' },
        { day: 4, from: 'Kim', text: 'WTB 16570' },
      ],
    })
    const found = otherRequestsForRef(requests, listings[0]!, new Set())
    expect(found.map((r) => r.dealerKey)).toEqual(['alex'])
    expect(otherRequestsForRef(requests, listings[0]!, new Set([found[0]!.id]))).toEqual([])
  })
})
