import { describe, expect, it } from 'vitest'
import { buildPairings, pairingId } from '../src/domain/pairings.ts'
import { dataset } from './helpers.ts'

describe('listing lifecycle', () => {
  it('folds reposts into one listing and records price drops', () => {
    const { listings } = dataset({
      A: [
        { day: 1, from: 'Sam', text: '126610LN 2022 full set £10,000' },
        { day: 3, from: 'Sam', text: '126610LN 2022 full set £9,500' },
        { day: 3, time: '12:00:00', from: 'Sam', text: 'Now £9,250' },
      ],
    })
    expect(listings).toHaveLength(1)
    expect(listings[0]).toMatchObject({ priceDrops: 2, status: 'open' })
    expect(listings[0]?.price?.gbp).toBe(9250)
  })

  it('keeps two watches from one batch apart', () => {
    const { listings } = dataset({
      A: [
        { day: 1, time: '10:00:00', from: 'Sam', text: '279171 2018 watch card £8,250' },
        { day: 1, time: '10:00:05', from: 'Sam', text: '279171 2021 white tag £8,500' },
      ],
    })
    expect(listings).toHaveLength(2)
  })

  it('splits a post that lists several priced watches', () => {
    const { listings } = dataset({ A: [{ day: 1, from: 'Sam', text: '16622 £5200\n16570 £4750\n16610 £5500' }] })
    expect(listings.map((l) => l.ref)).toEqual(['16622', '16570', '16610'])
  })

  it('marks a sale firm with one candidate and likely with several', () => {
    const one = dataset({
      A: [
        { day: 1, from: 'Sam', text: '16610 £6000' },
        { day: 2, from: 'Sam', text: 'Sold' },
      ],
    })
    expect(one.listings[0]).toMatchObject({ status: 'sold', soldConfidence: 'firm' })
    expect(one.refs.get('16610')?.medianHoursToSell).toBe(24)

    const two = dataset({
      A: [
        { day: 1, from: 'Sam', text: '16610 £6000' },
        { day: 2, from: 'Sam', text: '16570 £5000' },
        { day: 3, from: 'Sam', text: 'Sold' },
      ],
    })
    expect(two.listings.map((l) => l.soldConfidence)).toEqual([null, 'likely'])
    expect(two.refs.get('16570')?.medianHoursToSell).toBeNull()
  })

  it("leaves a sold marker unmatched when it is not the seller's", () => {
    const data = dataset({
      A: [
        { day: 1, from: 'Sam', text: '16610 £6000' },
        { day: 2, from: 'Alex', text: 'Sold' },
      ],
    })
    expect(data.listings[0]?.status).toBe('open')
    expect(data.unmatchedSold).toBe(1)
  })

  it('reopens a watch that is reposted unchanged after "sold"', () => {
    const { listings, unmatchedSold } = dataset({
      A: [
        { day: 1, from: 'Sam', text: '16610 £6000' },
        { day: 2, from: 'Sam', text: 'Sold' },
        { day: 4, from: 'Sam', text: '16610 £6000' },
      ],
    })
    expect(listings).toHaveLength(1)
    expect(listings[0]?.status).toBe('open')
    expect(unmatchedSold).toBe(1)
  })

  it('marks listings stale after 30 quiet days', () => {
    const data = dataset({
      A: [
        { day: 1, from: 'Sam', text: '16610 £6000' },
        { day: 32, from: 'Alex', text: '16570 £5000' },
      ],
    })
    expect(data.listings.map((l) => l.status)).toEqual(['stale', 'open'])
  })

  it('attaches albums sent before or after the text', () => {
    const { listings } = dataset({
      A: [
        { day: 1, time: '10:00:00', from: 'Sam', text: '', photos: ['a.jpg'] },
        { day: 1, time: '10:00:02', from: 'Sam', text: '16610 £6000' },
        { day: 2, time: '10:00:00', from: 'Alex', text: '16570 £5000', photos: ['b.jpg'] },
        { day: 2, time: '10:00:02', from: 'Alex', text: '', photos: ['c.jpg'] },
      ],
    })
    expect(listings.map((l) => l.photos.map((p) => p.file))).toEqual([['a.jpg'], ['b.jpg', 'c.jpg']])
  })
})

describe('market and dealers', () => {
  it('compares asks with the ref median and leaves out far-off prices', () => {
    const data = dataset({
      A: [
        { day: 1, from: 'Ann', text: '16610 £6000' },
        { day: 2, from: 'Bea', text: '16610 £6500' },
        { day: 3, from: 'Cal', text: '16610 £5200' },
        { day: 4, from: 'Dee', text: '16610 £600' },
      ],
    })
    expect(data.refs.get('16610')).toMatchObject({ medianAsk: 6000, minAsk: 5200, maxAsk: 6500, sampleSize: 3 })
    expect(data.listings.find((l) => l.dealerKey === 'dee')).toMatchObject({ priceSuspect: true, vsMedian: null })
    expect(data.dealers.get('cal')?.position).toBe('Cheap')
    expect(data.dealers.get('bea')?.position).toBe('Premium')
  })

  it('merges one dealer and one cross-posted watch across groups', () => {
    const data = dataset({
      A: [{ day: 1, from: '~ Sam', text: '16610 £6000' }],
      B: [{ day: 1, time: '10:01:00', from: 'Sam', text: '16610 £6000' }],
    })
    expect(data.dealers.size).toBe(1)
    expect(data.listings).toHaveLength(1)
    expect(data.listings[0]?.groups).toEqual(['A', 'B'])
  })
})

describe('buildPairings', () => {
  const stock = [
    { day: 18, from: 'Seller', text: '16610 2005 £6000' },
    { day: 18, from: 'Buyer', text: '16610 £5000' },
  ]

  it('scores exact, in-budget, cross-group matches and estimates the margin', () => {
    const data = dataset({ A: stock, B: [{ day: 20, from: 'Far Buyer', text: 'WTB 16610 budget £6500' }] })
    const pairing = buildPairings(data).find((p) => p.listing.dealerKey === 'seller')
    expect(pairing).toMatchObject({ match: 'exact', crossGroup: true, margin: 500, marginBasis: 'budget' })
    expect(pairing?.score).toBe(pairing?.breakdown.reduce((sum, part) => sum + part.points, 0))
  })

  it('never pairs a dealer with their own stock', () => {
    const data = dataset({ A: [...stock, { day: 20, from: 'Buyer', text: 'WTB 16610' }] })
    expect(buildPairings(data).map((p) => p.listing.dealerKey)).toEqual(['seller'])
  })

  it('ranks an exact ref above the same family and marks down asks over budget', () => {
    const data = dataset({
      A: [
        { day: 18, from: 'S1', text: '16610 £6000' },
        { day: 18, from: 'S2', text: '126610LN £6000' },
        { day: 18, from: 'S3', text: '16610 £9000' },
        { day: 19, from: 'Buyer', text: 'WTB 16610 £6000' },
      ],
    })
    expect(buildPairings(data).map((p) => p.listing.dealerKey)).toEqual(['s1', 's3', 's2'])
  })

  it('drops old requests unless the pairing is being worked on', () => {
    const data = dataset({
      A: [
        { day: 1, from: 'Buyer', text: 'WTB 16610' },
        { day: 28, from: 'Seller', text: '16610 £6000' },
      ],
    })
    expect(buildPairings(data)).toHaveLength(0)
    const keep = new Set([pairingId(data.requests[0]!, data.listings[0]!)])
    expect(buildPairings(data, { keep })).toHaveLength(1)
  })

  it('reads unpriced posts in a buying group as requests, and takes the top of a budget range', () => {
    const data = dataset({
      'WTB / NTQ': [
        { day: 1, from: 'Ann', text: 'Any 16613 about please' },
        { day: 1, from: 'Bea', text: 'Have a 16613 if any good' },
        { day: 2, from: 'Cal', text: 'NTQ 16610 budget £3-4k' },
      ],
    })
    expect(data.requests.map((r) => r.dealerKey)).toEqual(['ann', 'cal'])
    expect(data.requests[1]?.budget?.gbp).toBe(4000)
  })

  it('does not match every Rolex to a request that names only the brand', () => {
    const data = dataset({
      A: [
        { day: 18, from: 'Seller', text: '16610 £6000' },
        { day: 19, from: 'Buyer', text: 'WTB any vintage Rolex' },
      ],
    })
    expect(buildPairings(data)).toHaveLength(0)
  })
})
