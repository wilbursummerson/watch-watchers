const DAY = 86_400_000

export type Domain = [number, number]

/** Maps a domain onto pixels. A domain with no width lands in the middle. */
export function linearScale([from, to]: Domain, [start, end]: Domain): (value: number) => number {
  if (from === to) return () => (start + end) / 2
  return (value) => start + ((value - from) / (to - from)) * (end - start)
}

/** Smallest and largest value, or null when there are none. Safe for long arrays. */
export function extent(values: number[]): Domain | null {
  const first = values[0]
  if (first === undefined) return null
  return values.reduce<Domain>(([low, high], value) => [Math.min(low, value), Math.max(high, value)], [first, first])
}

function cleanStep(rough: number): number {
  const power = 10 ** Math.floor(Math.log10(rough))
  const share = rough / power
  return (share <= 1 ? 1 : share <= 2 ? 2 : share <= 5 ? 5 : 10) * power
}

/**
 * Round ticks that enclose the data. The first and last tick are the axis domain.
 * Equal values get some room on both sides, so a single point sits mid-chart.
 */
export function valueTicks([low, high]: Domain, target = 4): number[] {
  const room = low === high ? Math.abs(low) * 0.1 || 1 : 0
  const step = cleanStep((high - low + room * 2) / target)
  const first = Math.floor((low - room) / step)
  const last = Math.ceil((high + room) / step)
  return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step)
}

/** Widens a time range so that points never sit on the edge. */
export function padTime([from, to]: Domain): Domain {
  const room = Math.max(DAY, (to - from) * 0.03)
  return [from - room, to + room]
}

/** Month starts, thinned to at most `most`. Short ranges use evenly spaced days. */
export function timeTicks([from, to]: Domain, most = 5): number[] {
  const months: number[] = []
  const cursor = new Date(from)
  cursor.setDate(1)
  cursor.setHours(0, 0, 0, 0)
  while (cursor.getTime() <= to) {
    if (cursor.getTime() >= from) months.push(cursor.getTime())
    cursor.setMonth(cursor.getMonth() + 1)
  }
  if (months.length >= 3) {
    const every = Math.ceil(months.length / most)
    return months.filter((_, index) => index % every === 0)
  }
  const days = Math.max(1, Math.ceil((to - from) / DAY / most))
  const ticks: number[] = []
  const date = new Date(from)
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + 1)
  while (date.getTime() <= to) {
    ticks.push(date.getTime())
    date.setDate(date.getDate() + days)
  }
  return ticks
}

/** Index of the point closest to a position, or -1 when there are none. */
export function nearestIndex(points: { x: number; y: number }[], x: number, y: number): number {
  let best = -1
  let shortest = Infinity
  for (const [index, point] of points.entries()) {
    const distance = (point.x - x) ** 2 + (point.y - y) ** 2
    if (distance < shortest) {
      shortest = distance
      best = index
    }
  }
  return best
}
