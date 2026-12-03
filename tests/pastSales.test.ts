import { describe, expect, it } from 'vitest'
import { pastSalesOf } from '../src/domain/pastSales.ts'
import { findMatches, buildIndex } from '../src/ui/searchIndex.ts'
import { dataset } from './helpers.ts'

const data = dataset({
  A: [
    { day: 1, from: 'Wilbur', text: '16610 £6000' },
    { day: 2, from: 'Ann', text: '16610 £6500' },
  ],
})

describe('past sales', () => {
  it('reads every row of the file as a sold watch', () => {
    const sales = pastSalesOf('wilbur')?.watches ?? []
    expect(sales).toHaveLength(14)
    expect(sales.every((watch) => watch.status === 'Sold')).toBe(true)
    expect(new Set(sales.map((watch) => watch.id)).size).toBe(14)
    expect(pastSalesOf('ann')).toBeUndefined()
  })

  it.each(['wilbur', 'Wilbur Summerson', 'summerson', 'wjs', 'wjs.jewellers'])('finds the dealer by "%s"', (query) => {
    const [match] = findMatches(buildIndex(data), query)
    expect(match).toMatchObject({ target: { kind: 'dealer', id: 'wilbur' }, detail: '1 listing, 14 past sales' })
  })

  it('leaves market figures alone', () => {
    expect([...data.refs.keys()]).toEqual(['16610'])
  })
})
