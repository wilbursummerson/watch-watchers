import { describe, expect, it } from 'vitest'
import { buildKpis, paceOf, refsBySpeed, searchRefs, supplyAndDemand } from '../src/ui/marketRows.ts'
import { dataset } from './helpers.ts'

describe('buildKpis', () => {
  it('counts open stock, recent requests and sales', () => {
    const data = dataset({
      Trade: [
        { day: 1, from: 'Old Buyer', text: 'WTB 16570' },
        { day: 25, from: 'Sam', text: '16610 £6000' },
        { day: 26, from: 'Sam', text: 'Sold' },
        { day: 27, from: 'Alex', text: '16570 £5000' },
        { day: 28, from: 'Buyer', text: 'WTB 16610' },
      ],
    })
    expect(buildKpis(data)).toEqual({
      messages: 5,
      groups: 1,
      dealers: 4,
      openListings: 1,
      openRequests: 1,
      sold: 1,
      listings: 2,
      sellThrough: 0.5,
      medianHoursToSell: 24,
      timedSales: 1,
    })
  })
})

describe('refsBySpeed', () => {
  it('ranks only refs with a firm sale, fastest first', () => {
    const data = dataset({
      Trade: [
        { day: 1, from: 'Sam', text: '16610 £6000' },
        { day: 1, from: 'Alex', text: '16570 £5000' },
        { day: 1, from: 'Kit', text: '16622 £5000' },
        { day: 2, from: 'Alex', text: 'Sold' },
        { day: 10, from: 'Sam', text: 'Sold' },
      ],
    })
    expect(refsBySpeed(data.refs.values()).map((r) => [r.ref, paceOf(r.medianHoursToSell)])).toEqual([
      ['16570', 'hot'],
      ['16610', 'sitting'],
    ])
  })
})

describe('paceOf', () => {
  it('labels only the two ends', () => {
    expect([24, 25, 167, 168, null].map(paceOf)).toEqual(['hot', null, null, 'sitting', null])
  })
})

describe('supplyAndDemand', () => {
  it('puts undersupplied refs first and ignores activity over 90 days old', () => {
    const data = dataset({
      Trade: [
        { day: 1, from: 'Old Seller', text: '16622 £5000' },
        { day: 96, from: 'Sam', text: '16610 £6000' },
        { day: 97, from: 'Alex', text: '16610 £6100' },
        { day: 98, from: 'Buyer', text: 'WTB 16570' },
        { day: 99, from: 'Buyer', text: 'WTB 16610' },
      ],
    })
    const rows = supplyAndDemand(data).map((r) => [r.stats.ref, r.supply, r.demand, r.undersupplied])
    expect(rows).toEqual([
      ['16570', 0, 1, true],
      ['16610', 2, 1, false],
    ])
  })
})

describe('searchRefs', () => {
  it('matches every word across ref, brand and model', () => {
    const data = dataset({
      Trade: [
        { day: 1, from: 'Sam', text: '16610 £6000' },
        { day: 1, from: 'Alex', text: '16570 £5000' },
      ],
    })
    expect(searchRefs(data.refs.values(), 'rolex subm').map((r) => r.ref)).toEqual(['16610'])
    expect(searchRefs(data.refs.values(), '')).toHaveLength(2)
  })
})
