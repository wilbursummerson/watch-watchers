import { NONE, money } from '../format.ts'
import { extent, linearScale } from './scale.ts'

const WIDTH = 96
const HEIGHT = 28
const INSET = 5

/** A table-cell trend. The label and range are read out and shown on hover. */
export function Sparkline({ points, label }: { points: { week: number; median: number }[]; label: string }) {
  const first = points[0]
  const last = points[points.length - 1]
  const weeks = extent(points.map((point) => point.week))
  const values = extent(points.map((point) => point.median))
  if (!first || !last || !weeks || !values) return <span className="muted">{NONE}</span>

  const x = linearScale(weeks, [INSET, WIDTH - INSET])
  const y = linearScale(values, [HEIGHT - INSET, INSET])
  const path = points.map((point) => `${x(point.week).toFixed(1)},${y(point.median).toFixed(1)}`).join(' ')
  const summary =
    points.length === 1
      ? `${label}: ${money(first.median)}, one week of data`
      : `${label}: ${money(first.median)} to ${money(last.median)} over ${points.length} weeks with posts`
  return (
    <svg width={WIDTH} height={HEIGHT} role="img" aria-label={summary} style={{ display: 'block' }}>
      <title>{summary}</title>
      {points.length > 1 && (
        <polyline
          points={path}
          fill="none"
          stroke="var(--series-1)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      <circle
        cx={x(last.week)}
        cy={y(last.median)}
        r={4}
        fill="var(--series-1)"
        stroke="var(--surface)"
        strokeWidth={2}
      />
    </svg>
  )
}
