import { describe, expect, it } from 'vitest'
import { extent, linearScale, nearestIndex, padTime, timeTicks, valueTicks } from '../src/ui/charts/scale.ts'

const at = (year: number, month: number, day: number) => new Date(year, month - 1, day).getTime()

describe('linearScale', () => {
  it('maps onto flipped pixel ranges', () => {
    const scale = linearScale([0, 100], [200, 0])
    expect([scale(0), scale(50), scale(100)]).toEqual([200, 100, 0])
  })

  it('centres values when the domain has no width', () => {
    expect(linearScale([5, 5], [0, 100])(5)).toBe(50)
  })
})

describe('extent', () => {
  it('handles none and one', () => {
    expect(extent([])).toBeNull()
    expect(extent([7])).toEqual([7, 7])
  })
})

describe('valueTicks', () => {
  it('encloses a wide range with round steps', () => {
    expect(valueTicks([4_700, 42_300])).toEqual([0, 10_000, 20_000, 30_000, 40_000, 50_000])
  })

  it('gives equal values room on both sides', () => {
    const ticks = valueTicks([9_500, 9_500])
    expect(ticks[0]).toBeLessThan(9_500)
    expect(ticks[ticks.length - 1]).toBeGreaterThan(9_500)
    expect(valueTicks([0, 0]).length).toBeGreaterThan(1)
  })

  it('keeps the tick count small at any size', () => {
    for (const high of [101, 950, 5_000, 123_456, 4_000_000]) {
      expect(valueTicks([100, high]).length).toBeLessThanOrEqual(7)
    }
  })
})

describe('timeTicks', () => {
  it('thins months over a long range', () => {
    const ticks = timeTicks([at(2024, 10, 14), at(2026, 12, 3)])
    expect(ticks.length).toBeLessThanOrEqual(5)
    expect(ticks.every((tick) => new Date(tick).getDate() === 1)).toBe(true)
  })

  it('uses days for a short range, including one padded point', () => {
    const range = padTime([at(2026, 11, 10), at(2026, 11, 10)])
    const ticks = timeTicks(range)
    expect(ticks).toContain(at(2026, 11, 10))
    expect(ticks.every((tick) => tick >= range[0] && tick <= range[1])).toBe(true)
  })
})

describe('nearestIndex', () => {
  it('finds the closest point', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ]
    expect(nearestIndex(points, 8, 9)).toBe(1)
    expect(nearestIndex([], 1, 1)).toBe(-1)
  })
})
